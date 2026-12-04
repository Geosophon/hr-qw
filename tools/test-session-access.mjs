import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { reactive } from 'vue'
import { createPinia, defineStore, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

const source = fs.readFileSync(new URL('../src/service/session-access.ts', import.meta.url), 'utf8')
  .replace(/import \{[^\n]+\} from '@skzz\/libs-base'/, `
    const useSessionStore = () => globalThis.hrAccessTest.session
    const useMenuStore = () => globalThis.hrAccessTest.menus
    const usePageParamStore = () => globalThis.hrAccessTest.pageParams
    const usePlatformStore = () => globalThis.hrAccessTest.platform
    const useTagsViewStore = () => globalThis.hrAccessTest.tags
  `)
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText.replace("from 'vue'", `from '${import.meta.resolve('vue')}'`)
const { installSessionAccessReset } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)
const view = { render() {} }

function fixture() {
  const storage = new Map()
  // Match the SDK's state-first, browser-cache-second action ordering and getters.
  let cachedSession = {}
  setActivePinia(createPinia())
  const useSession = defineStore('session', {
    state: () => ({ session: undefined }),
    getters: {
      getSession: state => state.session || cachedSession,
      getSessionId: state => state.session?.sessionId || cachedSession.sessionId,
      getUser: state => state.session?.user || cachedSession.user,
      getRoleIds: state => state.session?.roleIds || cachedSession.roleIds,
    },
    actions: {
      addSession(value) { this.session = value; cachedSession = value },
      clearSession() { this.session = undefined; cachedSession = {} },
      setTenant(value) { this.session.tenant = value; cachedSession.tenant = value },
      setApplication(value) { this.session.application = value; cachedSession.application = value },
      setRoleIds(value) { this.session.roleIds = value; cachedSession.roleIds = value },
    },
  })
  globalThis.localStorage = new Proxy({ removeItem: key => storage.delete(key) }, {
    ownKeys: () => [...storage.keys()],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  })
  const state = reactive({
    session: useSession(),
    menus: {
      menuTree: [], buttons: {}, routes: [], menuMap: {}, routerMap: {},
      getMenuMap() { return this.menuMap },
      clear() { this.menuTree = []; this.buttons = {}; this.routes = []; this.menuMap = {}; this.routerMap = {} },
    },
    pageParams: { pageParamMap: {}, $reset() { this.pageParamMap = {} } },
    tags: { visitedViews: [], cachedViews: [], $reset() { this.visitedViews = []; this.cachedViews = [] } },
    platform: {
      applications: [], application: {}, tenant: {}, managedApplicationId: '', projectAppId: 'hr',
      $patch(value) { Object.assign(this, value) },
    },
  })
  globalThis.hrAccessTest = state
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: view, redirect: '/dashboard', children: [
      { path: 'dashboard', name: 'Dashboard', component: view, meta: { menuId: 'dashboard' } },
      { path: 'help', component: view },
    ] },
    { path: '/login', component: view },
    { path: '/switch', component: view },
    { path: '/:pathMatch(.*)*', component: view },
  ] })
  // The platform registers this public route before the application starts.
  router.addRoute({ path: '/initial-password', name: 'InitialPassword', component: view })
  const stop = installSessionAccessReset(router)
  const loadAccess = (menuId, path) => {
    state.menus.menuTree = [{ menuId }]
    state.menus.buttons = { [menuId]: [{ buttonId: 'search' }] }
    state.menus.menuMap = { [menuId]: { menuId } }
    state.menus.routerMap = { [menuId]: { path } }
    router.addRoute({ path, name: menuId, component: view, meta: { menuId } })
    state.menus.routes = [{ name: menuId, path }]
    state.pageParams.pageParamMap = { [menuId]: { userData: 'previous user' } }
    state.tags.visitedViews = [{ path }]
    state.tags.cachedViews = [menuId]
    state.platform.$patch({ applications: [{ applicationId: 'hr' }], tenant: { tenantId: 'zz' } })
    storage.set(`pageParam_${menuId}`, 'previous user')
    storage.set(menuId, 'edit')
    storage.set('hr-qw:menu-groups', 'display preference')
  }
  return { state, router, storage, loadAccess, stop }
}

test('logout then another login reloads access and removes previous menus, buttons, routes and page data', async () => {
  const f = fixture()
  try {
    f.state.session.addSession({ sessionId: 'admin-session' })
    f.loadAccess('admin', '/admin')
    await f.router.push('/admin')
    f.state.session.clearSession()
    assert.equal(f.state.session.getSessionId, undefined)
    assert.deepEqual(f.state.menus.menuTree, [])
    assert.deepEqual(f.state.menus.buttons, {})
    assert.deepEqual(f.state.menus.routerMap, {})
    assert.deepEqual(f.state.pageParams.pageParamMap, {})
    assert.deepEqual(f.state.tags.visitedViews, [])
    assert.deepEqual(f.state.tags.cachedViews, [])
    assert.deepEqual(f.state.platform.applications, [])
    assert.equal(f.state.platform.projectAppId, 'hr')
    assert.equal(f.storage.has('pageParam_admin'), false)
    assert.equal(f.storage.has('admin'), false)
    assert.equal(f.storage.has('hr-qw:menu-groups'), true)
    await f.router.replace('/login')
    f.state.session.addSession({ sessionId: 'interviewer-session' })
    f.loadAccess('tasks', '/tasks')
    await f.router.push('/tasks')
    assert.deepEqual(f.state.menus.menuTree, [{ menuId: 'tasks' }])
    assert.equal(f.router.hasRoute('admin'), false)
    assert.equal(f.router.hasRoute('tasks'), true)
    assert.equal(f.router.resolve('/admin').meta.menuId, undefined)
    for (const path of ['/dashboard', '/help']) assert.equal(f.router.resolve(path).matched.length, 2)
    assert.equal(f.router.getRoutes().filter(route => route.path === '/help').length, 1)
    assert.equal(f.router.hasRoute('InitialPassword'), true)
  } finally { f.stop() }
})

test('direct session replacement, tenant, application and role changes all invalidate access synchronously', () => {
  const f = fixture()
  try {
    f.state.session.addSession({ sessionId: 'user-a' })
    const mutations = [
      () => f.state.session.addSession({ sessionId: 'user-b' }),
      () => f.state.session.addSession({ sessionId: 'user-b', user: { id: 'another-user' } }),
      () => f.state.session.setTenant({ tenantId: 'another-tenant' }),
      () => f.state.session.setApplication({ applicationId: 'another-app' }),
      () => f.state.session.setRoleIds(['interviewer']),
    ]
    for (const mutate of mutations) {
      f.loadAccess('admin', '/admin')
      mutate()
      assert.deepEqual(f.state.menus.menuTree, [])
      assert.equal(f.router.hasRoute('admin'), false)
    }
  } finally { f.stop() }
})

test('reset removes unnamed dynamic routes, restores overwritten static routes and works without storage', () => {
  const f = fixture()
  try {
    f.loadAccess('admin', '/admin')
    f.router.addRoute({ path: '/old-hidden', component: view })
    f.router.addRoute({ path: '/old-dashboard', name: 'Dashboard', component: view })
    globalThis.localStorage = new Proxy({}, { ownKeys() { throw new Error('storage blocked') } })
    f.state.session.addSession({ sessionId: 'new-session' })
    assert.equal(f.router.getRoutes().some(route => route.path === '/old-hidden'), false)
    assert.equal(f.router.resolve({ name: 'Dashboard' }).path, '/dashboard')
    assert.equal(f.router.resolve('/dashboard').matched.length, 2)
    assert.deepEqual(f.state.menus.buttons, {})
  } finally { f.stop() }
})

test('refreshing the same session keeps its loaded menus and page parameters', () => {
  const f = fixture()
  try {
    const session = { sessionId: 'same-session', tenant: { tenantId: 'zz' }, roleIds: ['hr'] }
    f.state.session.addSession(session)
    f.loadAccess('jobs', '/jobs')
    f.state.session.addSession(structuredClone(session))
    assert.deepEqual(f.state.menus.menuTree, [{ menuId: 'jobs' }])
    assert.equal(f.router.hasRoute('jobs'), true)
    assert.equal(f.storage.has('pageParam_jobs'), true)
  } finally { f.stop() }
})

import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import axios, { AxiosError } from 'axios'
import { createRouter, createMemoryHistory } from 'vue-router'

const compile = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText
const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(compile(source)).toString('base64')}`
const policy = moduleUrl(fs.readFileSync(new URL('../src/service/login-policy.ts', import.meta.url), 'utf8'))
class LoginError extends Error { constructor(message, code) { super(message); this.code = code } }
const runtime = { axios, LoginError }
globalThis.hrExpiryTest = runtime
const source = fs.readFileSync(new URL('../src/service/session-expiry.ts', import.meta.url), 'utf8')
  .replace(/import axios[^\n]+from 'axios'/, 'const axios = globalThis.hrExpiryTest.axios')
  .replace(/import \{ useSessionStore \} from '@skzz\/libs-base'/, 'const useSessionStore = () => globalThis.hrExpiryTest.store')
  .replace(/import \{ ElMessage, ElMessageBox \} from 'element-plus'/, `
    const ElMessage = { error: value => globalThis.hrExpiryTest.errors.push(value) }
    const ElMessageBox = { alert: (...args) => globalThis.hrExpiryTest.alert(...args) }
  `)
  .replace("from './login-policy'", `from '${policy}'`)
  .replace(/import \{ clearLoginSession, currentLoginMode, LoginError \} from '.\/wecom-login'/, `
    const LoginError = globalThis.hrExpiryTest.LoginError
    const clearLoginSession = () => globalThis.hrExpiryTest.clear()
    const currentLoginMode = () => globalThis.hrExpiryTest.mode
  `)
const { installSessionExpiryTransport, installSessionExpiryHandling, recoverExpiredSession, SessionExpiredError } = await import(moduleUrl(source))
const originalAdapter = axios.defaults.adapter
const tick = () => new Promise(resolve => setImmediate(resolve))

beforeEach(() => {
  runtime.store = { getSessionId: 'old-session' }
  runtime.mode = 'password'
  runtime.alerts = []
  runtime.errors = []
  runtime.cleared = 0
  runtime.clear = () => { runtime.cleared++; runtime.store.getSessionId = '' }
  runtime.alert = (...args) => {
    runtime.alerts.push(args)
    return new Promise(resolve => { runtime.confirm = resolve })
  }
  runtime.navigations = []
  runtime.router = {
    currentRoute: { value: { path: '/recruitment/offers', fullPath: '/recruitment/offers?offerId=9007199254740993#details', matched: [{}] } },
    async replace(target) {
      runtime.navigations.push(target)
      this.currentRoute.value = { path: target.path, fullPath: target.path, matched: [{}] }
    },
  }
  globalThis.window = { apiClient: axios.create() }
  globalThis.location = { hash: '#/interviewers/tasks?taskId=123' }
  installSessionExpiryHandling(runtime.router)
})
afterEach(() => { axios.defaults.adapter = originalAdapter })

test('ordinary browser waits for confirmation and coalesces concurrent failures before clearing and redirecting', async () => {
  const first = recoverExpiredSession('old-session')
  const second = recoverExpiredSession('old-session')
  assert.equal(first, second)
  await tick()
  assert.equal(runtime.alerts.length, 1)
  assert.equal(runtime.navigations.length, 0)
  assert.equal(runtime.cleared, 0)
  assert.deepEqual(runtime.alerts[0][2], {
    type: 'warning', confirmButtonText: '确认', showClose: false,
    closeOnClickModal: false, closeOnPressEscape: false,
  })
  runtime.confirm()
  await first
  assert.equal(runtime.cleared, 1)
  assert.deepEqual(runtime.navigations, [{ path: '/login', query: { redirect: '/recruitment/offers?offerId=9007199254740993#details' } }])
})

test('WeCom automatically enters the existing OAuth login with the original return target', async () => {
  runtime.mode = 'wecom'
  await Promise.all([recoverExpiredSession('old-session'), recoverExpiredSession('old-session')])
  assert.equal(runtime.alerts.length, 0)
  assert.equal(runtime.cleared, 1)
  assert.equal(runtime.navigations.length, 1)
  assert.equal(runtime.navigations[0].query.redirect, '/recruitment/offers?offerId=9007199254740993#details')
})

test('first navigation uses the browser hash and explicit route-guard targets are preserved', async () => {
  runtime.mode = 'wecom'
  runtime.router.currentRoute.value = { path: '/', fullPath: '/', matched: [] }
  await recoverExpiredSession('old-session')
  assert.equal(runtime.navigations[0].query.redirect, '/interviewers/tasks?taskId=123')
  runtime.store.getSessionId = 'next-session'
  runtime.router.currentRoute.value.path = '/'
  await recoverExpiredSession('next-session', '/jobs?status=active')
  assert.equal(runtime.navigations[1].query.redirect, '/jobs?status=active')
})

test('late responses and a session replaced during confirmation never clear the new login', async () => {
  await recoverExpiredSession('obsolete-session')
  assert.equal(runtime.alerts.length, 0)
  const pending = recoverExpiredSession('old-session')
  await tick()
  runtime.store.getSessionId = 'new-session'
  runtime.confirm()
  await pending
  assert.equal(runtime.store.getSessionId, 'new-session')
  assert.equal(runtime.cleared, 0)
  assert.equal(runtime.navigations.length, 0)
})

test('login, OAuth callback and initial-password pages do not trigger another login flow', async () => {
  for (const path of ['/login', '/login/wecom', '/login/initial-password']) {
    runtime.router.currentRoute.value.path = path
    await recoverExpiredSession('old-session')
  }
  assert.equal(runtime.alerts.length, 0)
  assert.equal(runtime.navigations.length, 0)
})

test('HTTP, Dataset and binary JSON 401 bypass the SDK automatic redirect and use one recovery callback', async () => {
  for (const kind of ['http', 'dataset', 'raw-json', 'string-code', 'blob']) {
    const calls = []
    const client = axios.create({ adapter: async config => {
      const response = { status: kind === 'http' ? 401 : 200, statusText: '', headers: {}, config,
        data: kind === 'blob' ? new Blob(['{"code":401}'], { type: 'application/json' })
          : kind === 'raw-json' ? '{"code":401}' : { code: kind === 'string-code' ? '401' : 401 } }
      if (kind === 'http') throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, response)
      return response
    } })
    installSessionExpiryTransport(client, sessionId => calls.push(sessionId))
    let sdkRedirects = 0
    client.interceptors.response.use(response => { if (Number(response.data?.code) === 401) sdkRedirects++; return response },
      cause => { if (cause.response?.status === 401) sdkRedirects++; throw cause })
    await assert.rejects(client.post('/hr/qw/jobList/search', {}, { headers: { sessionId: 'old-session' } }),
      cause => cause instanceof SessionExpiredError && cause.code === 401)
    assert.deepEqual(calls, ['old-session'])
    assert.equal(sdkRedirects, 0)
  }
})

test('403, validation errors, network failures and successful binary downloads keep their original behavior', async () => {
  const calls = []
  const outcomes = [{ code: 200, data: { ok: true } }, { code: 403 }, { code: 422 }, new Blob(['file']), new Blob(['invalid'], { type: 'application/json' })]
  let result
  const client = axios.create({ adapter: async config => {
    if (result instanceof Error) throw result
    return { status: 200, statusText: '', config, headers: {}, data: result }
  } })
  installSessionExpiryTransport(client, id => calls.push(id))
  for (const value of outcomes) {
    result = value
    assert.deepEqual((await client.get('/business', { headers: { sessionId: 'old-session' } })).data, value)
  }
  result = new AxiosError('Network Error', 'ERR_NETWORK')
  await assert.rejects(client.get('/business'), cause => cause === result)
  assert.deepEqual(calls, [])
})

test('unauthenticated login and file ticket errors do not start session recovery', async () => {
  const calls = []
  const client = axios.create({ adapter: async config => ({ status: 200, config, headers: {}, data: { code: 401 } }) })
  installSessionExpiryTransport(client, id => calls.push(id))
  for (const headers of [{}, { 'X-HR-Asset-Ticket': 'expired' }, { sessionId: 'old-session', noSession: 'true' }]) {
    assert.deepEqual((await client.post('/business', {}, { headers })).data, { code: 401 })
  }
  assert.deepEqual(calls, [])
})

test('the shared SDK client and authenticated direct axios requests both trigger recovery', async () => {
  runtime.mode = 'wecom'
  // Inject the same transport response before installing the production wrappers.
  const unauthorized = async config => ({ status: 200, config, headers: {}, data: { code: 401 } })
  window.apiClient.defaults.adapter = unauthorized
  axios.defaults.adapter = unauthorized
  installSessionExpiryHandling(runtime.router)
  await Promise.allSettled([
    window.apiClient.get('/hr/qw/jobList/search', { headers: { sessionId: 'old-session' } }),
    axios.get('/mail-file/download', { headers: { sessionId: 'old-session' } }),
  ])
  await tick()
  assert.equal(runtime.cleared, 1)
  assert.equal(runtime.navigations.length, 1)
  assert.deepEqual(runtime.errors, [])
})

test('an expired mail ticket keeps its own 401 error while an expired employee session triggers recovery', async () => {
  for (const httpError of [false, true]) {
    const calls = []
    let msg = '文件授权已过期'
    const client = axios.create({ adapter: async config => {
      const response = { status: httpError ? 401 : 200, config, headers: {},
        data: new Blob([JSON.stringify({ code: 401, msg })], { type: 'application/json' }) }
      if (httpError) throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, response)
      return response
    } })
    installSessionExpiryTransport(client, id => calls.push(id))
    const request = () => client.get('/mail-file/download', { headers: { sessionId: 'old-session', 'X-HR-Mail-Ticket': 'ticket' } })
    if (httpError) await assert.rejects(request(), cause => axios.isAxiosError(cause) && cause.response.status === 401)
    else assert.equal((await request()).data.type, 'application/json')
    assert.deepEqual(calls, [])
    msg = '员工会话已过期'
    await assert.rejects(request(), SessionExpiredError)
    assert.deepEqual(calls, ['old-session'])
  }
})

test('an expired session on the first guarded navigation reaches login without a navigation loop', async () => {
  for (const mode of ['password', 'wecom']) {
    runtime.store.getSessionId = 'old-session'
    runtime.mode = mode
    const view = { render() {} }
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/login', component: view }, { path: '/interviewers/tasks', component: view },
    ] })
    installSessionExpiryHandling(router)
    router.beforeEach(async to => {
      if (to.path === '/login') return true
      await recoverExpiredSession('old-session', to.fullPath)
      return false
    })
    const navigation = router.push('/interviewers/tasks?taskId=123')
    await tick()
    if (mode === 'password') runtime.confirm()
    await navigation
    assert.equal(router.currentRoute.value.path, '/login')
    assert.equal(router.currentRoute.value.query.redirect, '/interviewers/tasks?taskId=123')
  }
})

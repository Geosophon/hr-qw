const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')
const Module = require('node:module')
const path = require('node:path')
const source = path.resolve(__dirname, '../src/navigation.ts')
const output = ts.transpileModule(fs.readFileSync(source, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
const implementation = new Module(source, module)
implementation._compile(output, source)
const { normalizeMenus, menuTrail, visibleMenus } = implementation.exports
const tree = normalizeMenus([
  { menuId: 'dashboard', menuName: '工作台', routerPath: '/dashboard' },
  { menuId: 'recruitment', menuName: '招聘管理', routerPath: '/recruitment', children: [
    { menuId: 'jobList', menuName: '职位管理', routerPath: '/recruitment/jobs' },
    { menuId: 'mailCaptureList', menuName: '邮箱采集记录', routerPath: '/recruitment/mail-capture' },
  ] },
  { menuId: 'interviewCenter', menuName: '面试管理', routerPath: '/interview-center', children: [
    { menuId: 'appointmentList', menuName: '二面安排', routerPath: '/recruitment/appointments' },
    { menuId: 'appointmentEditor', isHidden: 1, routerPath: '/recruitment/appointments/edit' },
  ] },
  { menuId: 'operations', menuName: '运营管理', routerPath: '/operations', children: [
    { menuId: 'notificationList', routerPath: '/recruitment/notifications' },
  ] },
  { menuId: 'settings', menuName: '基础设置', children: [
    { menuId: 'mailConnectionList', menuName: '邮箱采集配置', routerPath: '/settings/mail-connections' },
  ] },
  { menuId: 'emptyGroup', children: [{ menuId: 'disabled', isHidden: 1 }] },
])
// Legacy paths retain their routes while belonging to the correct new parent.
assert.equal(menuTrail(tree, '', '/recruitment/appointments')[0].id, 'interviewCenter')
assert.equal(menuTrail(tree, 'notificationList', '/recruitment/notifications')[0].id, 'operations')
assert.equal(menuTrail(tree, 'appointmentEditor', '/recruitment/appointments/edit')[0].id, 'interviewCenter')
assert.equal(menuTrail(tree, '', '/recruitment/jobs/123')[0].id, 'recruitment')
assert.deepEqual(menuTrail(tree, '', '/unknown'), [])
assert.deepEqual(menuTrail(tree, 'mailCaptureList', '/recruitment/mail-capture').map(i => i.title), ['招聘管理', '邮箱采集记录'])
assert.deepEqual(menuTrail(tree, '', '/settings/mail-connections').map(i => i.title), ['基础设置', '邮箱采集配置'])
assert.deepEqual(menuTrail(tree, '', '/dashboard').map(i => i.title), ['工作台'])
assert.equal(visibleMenus(tree).some(i => i.id === 'emptyGroup'), false)
assert.equal(visibleMenus(tree).find(i => i.id === 'interviewCenter').children.length, 1)
console.log('Navigation contract: legacy routes, hidden editors, parent ownership and empty groups passed.')

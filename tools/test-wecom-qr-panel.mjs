import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const dataUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const policyUrl = dataUrl(compile(fs.readFileSync(new URL('../src/service/login-policy.ts', import.meta.url), 'utf8')))
const script = fs.readFileSync(new URL('../src/components/WecomQrLogin.vue', import.meta.url), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
let sequence = 0
async function panel(prepare) {
  const runtime = { mounted: [], unmounted: [], forgotten: [], emitted: [], messages: [], timers: new Map(), prepare }
  const key = `qrPanel${sequence++}`
  globalThis[key] = runtime
  let source = script
    .replace(/import \{[^\n]+\} from 'vue'/, `const runtime = globalThis.${key}; const ref = value => ({value}); const onMounted = fn => runtime.mounted.push(fn); const onBeforeUnmount = fn => runtime.unmounted.push(fn)`)
    .replace(/import \{ Refresh \}[^\n]+/, '')
    .replace(/import \{[^\n]+\} from '@\/service\/wecom-login'/, `const callbackUrl = () => 'https://example.com/hr/#/login/wecom'; const forgetAttempt = state => runtime.forgotten.push(state); const prepareWecomQrLogin = target => runtime.prepare(target)`)
    .replace("from '@/service/login-policy'", `from '${policyUrl}'`)
    .replace("const props = defineProps<{ target: string }>()", "const props = {target: '/interviewers/tasks'}")
    .replace(/const emit = defineEmits<[^\n]+/, 'const emit = (...args) => runtime.emitted.push(args)')
  source = `const setTimeout = (fn, ms) => { const token = {}; globalThis.${key}.timers.set(token, {fn, ms}); return token }; const clearTimeout = token => globalThis.${key}.timers.delete(token); const window = { addEventListener: (type,fn) => globalThis.${key}.listener = fn, removeEventListener: () => globalThis.${key}.removed = true };\n${source}\nexport { frame, prepared, expired, error, refresh, frameLoaded, authorized };`
  const component = await import(dataUrl(compile(source)))
  runtime.mounted.forEach(fn => fn())
  await new Promise(resolve => setImmediate(resolve))
  const contentWindow = { postMessage: (...args) => runtime.messages.push(args) }
  component.frame.value = { contentWindow }
  const dispose = () => { runtime.unmounted.forEach(fn => fn()); delete globalThis[key] }
  return { component, runtime, contentWindow, dispose }
}
const prepared = (state='s1') => ({ state, callback: 'https://example.com/hr/#/login/wecom', frameUrl: 'https://open.work.weixin.qq.com/wwopen/sso/qrConnect', expiresAt: Date.now()+300000 })
const callback = state => `https://example.com/hr/#/login/wecom?state=${state}&code=once`

test('QR accepts only a live, loaded official frame message and hands off once', async()=>{
  const p = await panel(async()=>prepared())
  const message = {origin:'https://open.work.weixin.qq.com', source:p.contentWindow, data:callback('s1')}
  p.component.authorized(message)
  assert.equal(p.runtime.emitted.length,0)
  p.component.frameLoaded()
  assert.deepEqual(p.runtime.messages,[['ask_usePostMessage','https://open.work.weixin.qq.com']])
  for (const invalid of [{...message,origin:'https://open.work.weixin.qq.com.evil.com'}, {...message,source:{}}, {...message,data:callback('stale')}, {...message,data:callback('s1').replace('example.com','evil.com')}]) p.component.authorized(invalid)
  assert.equal(p.runtime.emitted.length,0)
  p.component.authorized(message);p.component.authorized(message)
  assert.deepEqual(p.runtime.emitted,[['authorized',{state:'s1',code:'once',error:''}]])
  assert.equal(p.runtime.timers.size,0)
  p.dispose()
  assert.deepEqual(p.runtime.forgotten,[])
  assert.equal(p.runtime.removed,true)
})
test('refresh removes the old proof and unmount removes the new proof and timers', async()=>{
  let count=0
  const p = await panel(async()=>prepared(`s${++count}`))
  await p.component.refresh()
  assert.deepEqual(p.runtime.forgotten,['s1'])
  p.dispose()
  assert.deepEqual(p.runtime.forgotten,['s1','s2'])
  assert.equal(p.runtime.timers.size,0)
})
test('expired QR cannot submit an authorization and clears its proof', async()=>{
  const p = await panel(async()=>prepared())
  p.component.frameLoaded()
  const expiry = [...p.runtime.timers.values()][0]
  expiry.fn()
  assert.equal(p.component.expired.value,true)
  p.component.authorized({origin:'https://open.work.weixin.qq.com',source:p.contentWindow,data:callback('s1')})
  assert.equal(p.runtime.emitted.length,0)
  assert.deepEqual(p.runtime.forgotten,['s1'])
  p.dispose()
})
test('a prepare response arriving after unmount cannot leave an active attempt', async()=>{
  let resolvePrepare
  const p=await panel(()=>new Promise(resolve=>{resolvePrepare=resolve}))
  p.dispose()
  // Keep the runtime object bound in the module; the pending request must clean up its state.
  resolvePrepare(prepared('late'))
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(p.runtime.forgotten,['late'])
  assert.equal(p.component.prepared.value,undefined)
  assert.equal(p.runtime.timers.size,0)
})

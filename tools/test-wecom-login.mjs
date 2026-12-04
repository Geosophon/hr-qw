import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const compile = (text) => ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const dataUrl = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`
const policyUrl = dataUrl(compile(fs.readFileSync(new URL('../src/service/login-policy.ts', import.meta.url), 'utf8')))
const contextUrl = dataUrl(compile(fs.readFileSync(new URL('../src/service/hr-context.ts', import.meta.url), 'utf8')))
const storage = new Map()
globalThis.sessionStorage = { getItem:k=>storage.get(k) ?? null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k), key:i=>[...storage.keys()][i], get length(){return storage.size} }
globalThis.location = { origin:'https://test.example.com', pathname:'/hr/hr-qw-test/', assign:url=>{ globalThis.redirected=url } }
const store = { getSessionId:'', clearSession(){this.getSessionId=''; storage.clear()}, addSession(s){this.getSessionId=s.sessionId} }
const requests = []
let reply
let switched = false
let applications
let switchedTarget
const environment = { VITE_APP_CONTEXT_PATH:'/hr/hr-qw-test', VITE_APP_ENV:'test' }
const axios = { post:async(url,body,config)=>{requests.push({url,body,config}); return {data:reply}}, isAxiosError:()=>false }
globalThis.hrTestRuntime = { environment, axios, store, listApplicationsWithTenants:async()=>applications, switchContext:async(...target)=>{switched=true;switchedTarget=target} }
let source = fs.readFileSync(new URL('../src/service/wecom-login.ts', import.meta.url), 'utf8')
source=source.replace("import axios from 'axios'", 'const axios = globalThis.hrTestRuntime.axios')
source=source.replace(/import \{[^\n]+\} from '@skzz\/libs-base'/, 'const useSessionStore = () => globalThis.hrTestRuntime.store; const useSsoService = () => globalThis.hrTestRuntime')
source=source.replace("import { getBusinessBaseUrl } from './index'", "const getBusinessBaseUrl = () => 'https://api.example.com/hr/hr-server-test'")
source=source.replace("from './login-policy'", `from '${policyUrl}'`)
source=source.replace("from './hr-context'", `from '${contextUrl}'`)
source=source.replaceAll('import.meta.env', 'globalThis.hrTestRuntime.environment')
const auth = await import(dataUrl(compile(source)))
beforeEach(()=>{location.pathname='/hr/hr-qw-test/';environment.VITE_APP_WECOM_REDIRECT_PATH='';environment.VITE_APP_ENV='test';storage.clear(); requests.length=0; reply={code:200,data:{}};store.getSessionId='';switched=false;switchedTarget=undefined;applications=[{applicationId:'hr',tenants:[{tenantId:'other'},{tenantId:'zz'}]}];globalThis.redirected=undefined})
const prepare = () => {
  const authUrl = new URL('https://open.weixin.qq.com/connect/oauth2/authorize')
  authUrl.searchParams.set('state','state1')
  authUrl.searchParams.set('appid','ww-platform-corp')
  authUrl.searchParams.set('agentid','1000049')
  authUrl.searchParams.set('redirect_uri',auth.callbackUrl())
  reply={code:200,data:{'auth.extLoginPrepare':{state:'state1',requestProof:'proof1',expiresIn:300,authUrl:authUrl.href}}}
  return authUrl
}
test('transport uses Dataset envelope and existing opaque session header',async()=>{
  store.getSessionId='opaque'
  reply={code:200,data:{'auth.checkSession':{valid:true}}}
  assert.deepEqual(await auth.ssoDataset('checkSession','auth.checkSession',{tenantId:'zz',applicationId:'hr'}),{valid:true})
  assert.equal(requests[0].config.headers.sessionId,'opaque')
  assert.deepEqual(requests[0].body,{'auth.checkSession':{tenantId:'zz',applicationId:'hr'}})
})
test('401, 403 and 503 remain distinct and do not erase debug code or proof',async()=>{
  storage.set('code','002005008');storage.set('hr.wecom.attempt.s','proof')
  for(const code of [401,403,503]) {reply={code,msg:'denied'};await assert.rejects(auth.ssoDataset('checkSession','auth.checkSession'),e=>e.code===code)}
  assert.equal(storage.get('code'),'002005008');assert.equal(storage.get('hr.wecom.attempt.s'),'proof')
})
test('prepare saves proof before redirect and returns only to the same application',async()=>{
  prepare();await auth.beginWecomLogin('/recruitment/applications')
  assert.equal(auth.loginAttempt('state1').proof,'proof1')
  assert.equal(auth.loginAttempt('state1').target,'/recruitment/applications')
  assert.equal(new URL(globalThis.redirected).searchParams.has('requestProof'),false)
})
test('misconfigured callback refuses navigation without storing an attempt',async()=>{
  prepare();reply.data['auth.extLoginPrepare'].authUrl=reply.data['auth.extLoginPrepare'].authUrl.replace(encodeURIComponent(auth.callbackUrl()),encodeURIComponent('https://wrong.example.com/sso'))
  await assert.rejects(auth.beginWecomLogin('/dashboard'),/回调地址/)
  assert.equal(storage.size,0);assert.equal(globalThis.redirected,undefined)
})
test('embedded QR reuses platform application, state and callback without redirecting or exposing proof', async()=>{
  prepare()
  const result=await auth.prepareWecomQrLogin('/interviewers/tasks')
  const frame=new URL(result.frameUrl)
  assert.equal(frame.origin,'https://open.work.weixin.qq.com')
  assert.equal(frame.pathname,'/wwopen/sso/qrConnect')
  assert.equal(frame.searchParams.get('appid'),'ww-platform-corp')
  assert.equal(frame.searchParams.get('agentid'),'1000049')
  assert.equal(frame.searchParams.get('redirect_uri'),auth.callbackUrl())
  assert.equal(frame.searchParams.get('state'),'state1')
  assert.equal(frame.searchParams.get('login_type'),'jssdk')
  assert.equal(frame.searchParams.has('version'),false)
  assert.equal(frame.searchParams.has('requestProof'),false)
  assert.equal(auth.loginAttempt('state1').target,'/interviewers/tasks')
  assert.equal(globalThis.redirected,undefined)
})
test('QR prepare accepts an already configured official QR flow',async()=>{
  const url=prepare()
  url.hostname='open.work.weixin.qq.com';url.pathname='/wwopen/sso/qrConnect'
  reply.data['auth.extLoginPrepare'].authUrl=url.href
  assert.ok((await auth.prepareWecomQrLogin('/dashboard')).frameUrl)
})
test('the same platform QR configuration supports automatic WeCom login and ordinary browser QR login',async()=>{
  const source=prepare()
  source.hostname='open.work.weixin.qq.com';source.pathname='/wwopen/sso/qrConnect'
  source.searchParams.set('login_type','jssdk')
  reply.data['auth.extLoginPrepare'].authUrl=source.href
  await auth.beginWecomLogin('/interviewers/tasks')
  const oauth=new URL(globalThis.redirected)
  assert.equal(oauth.origin,'https://open.weixin.qq.com')
  assert.equal(oauth.pathname,'/connect/oauth2/authorize')
  for(const key of ['appid','agentid','redirect_uri','state']) assert.equal(oauth.searchParams.get(key),source.searchParams.get(key))
  assert.equal(oauth.searchParams.get('scope'),'snsapi_base')
  assert.equal(oauth.searchParams.get('response_type'),'code')
  assert.equal(oauth.hash,'#wechat_redirect')
  assert.equal(oauth.searchParams.has('login_type'),false)
  assert.equal(oauth.searchParams.has('requestProof'),false)
  assert.equal(auth.loginAttempt('state1').proof,'proof1')
  assert.equal(auth.loginAttempt('state1').target,'/interviewers/tasks')
  assert.deepEqual(requests[0].body,{'auth.extLoginPrepare':{realmCode:'redacted-example',methodCode:'app_100000000000000001'}})
  globalThis.redirected=undefined
  const qr=await auth.prepareWecomQrLogin('/interviewers/tasks')
  const frame=new URL(qr.frameUrl)
  assert.equal(frame.origin,source.origin)
  assert.equal(frame.pathname,source.pathname)
  for(const key of ['appid','agentid','redirect_uri','state']) assert.equal(frame.searchParams.get(key),source.searchParams.get(key))
  assert.equal(frame.searchParams.get('login_type'),'jssdk')
  assert.equal(globalThis.redirected,undefined)
  reply={code:200,data:{'auth.extLoginCallback':{status:'SUCCESS',session:{sessionId:'verified-session'}}}}
  await auth.finishWecomLogin('state1','single-use-code')
  assert.equal(requests.at(-1).body['auth.extLoginCallback'].requestProof,'proof1')
  assert.equal(store.getSessionId,'verified-session')
})
test('automatic WeCom login rejects invalid QR parameters before saving proof or navigating',async()=>{
  for(const mutate of [
    u=>{u.hostname='open.work.weixin.qq.com.evil.com'},
    u=>{u.username='unexpected'},
    u=>{u.searchParams.set('state','wrong-state')},
    u=>{u.searchParams.set('redirect_uri','https://wrong.example.com/hr/#/login/wecom')},
    ...['appid','agentid','redirect_uri','state'].map(key=>u=>{u.searchParams.delete(key)}),
  ]) {
    const url=prepare()
    url.hostname='open.work.weixin.qq.com';url.pathname='/wwopen/sso/qrConnect'
    mutate(url)
    reply.data['auth.extLoginPrepare'].authUrl=url.href
    await assert.rejects(auth.beginWecomLogin('/dashboard'))
    assert.equal(storage.size,0)
    assert.equal(globalThis.redirected,undefined)
  }
})
test('existing OAuth scope and additional authorization stay unchanged',async()=>{
  const url=prepare()
  url.searchParams.set('scope','snsapi_privateinfo')
  url.searchParams.set('response_type','code')
  url.hash='wechat_redirect'
  reply.data['auth.extLoginPrepare'].authUrl=url.href
  await auth.beginWecomLogin('/dashboard')
  assert.equal(globalThis.redirected,url.href)
  reply={code:200,data:{'auth.extLoginCallback':{status:'NEED_AUTH',authUrl:url.href}}}
  await auth.finishWecomLogin('state1','one-use-code')
  assert.equal(globalThis.redirected,url.href)
  assert.equal(auth.loginAttempt('state1').proof,'proof1')
})
test('development embed keeps the configured HTTPS callback while production and redirect flows require current origin',async()=>{
  const configured='https://configured.example.com/hr/hr-qw-test/#/login/wecom'
  try {
    const url=prepare();url.searchParams.set('redirect_uri',configured)
    reply.data['auth.extLoginPrepare'].authUrl=url.href
    environment.VITE_APP_ENV='development'
    const result=await auth.prepareWecomQrLogin('/dashboard')
    assert.equal(result.callback,configured)
    assert.equal(new URL(result.frameUrl).searchParams.get('redirect_uri'),configured)
    storage.clear()
    await assert.rejects(auth.beginWecomLogin('/dashboard'),/回调地址/)
    environment.VITE_APP_ENV='production'
    await assert.rejects(auth.prepareWecomQrLogin('/dashboard'),/回调地址/)
    environment.VITE_APP_ENV='development'
    for(const invalid of [configured.replace('https:','http:'),configured.replace('/hr/hr-qw-test/','/other/'),configured.replace('/login/wecom','/dashboard')]) {
      url.searchParams.set('redirect_uri',invalid)
      reply.data['auth.extLoginPrepare'].authUrl=url.href
      await assert.rejects(auth.prepareWecomQrLogin('/dashboard'),/回调地址/)
    }
    assert.equal(storage.size,0)
  } finally { environment.VITE_APP_ENV='test' }
})
test('QR preparation rejects untrusted endpoints, wrong state, missing application parameters and invalid lifetime',async()=>{
  for (const mutate of [
    r=>{r.authUrl=r.authUrl.replace('open.weixin.qq.com','evil.com')},
    r=>{r.authUrl=r.authUrl.replace('state1','wrong-state')},
    r=>{const u=new URL(r.authUrl);u.searchParams.delete('agentid');r.authUrl=u.href},
    r=>{r.expiresIn=-1}, r=>{r.expiresIn=Infinity}, r=>{r.expiresIn=1801},
  ]) {
    prepare();mutate(reply.data['auth.extLoginPrepare'])
    await assert.rejects(auth.prepareWecomQrLogin('/dashboard'))
    assert.equal(storage.size,0)
  }
})
test('clearing password session preserves explicit debug code and verified bind proof',()=>{
  storage.set('code','002005008');storage.set('hr.wecom.attempt.state1','proof');storage.set('session','old')
  auth.clearLoginSession()
  assert.equal(storage.get('code'),'002005008');assert.equal(storage.get('hr.wecom.attempt.state1'),'proof');assert.equal(storage.has('session'),false)
})
test('callback and bind transmit proof and install only the returned platform session',async()=>{
  prepare();await auth.beginWecomLogin('/dashboard')
  reply={code:200,data:{'auth.extLoginCallback':{status:'NEED_BIND',account:{id:'123'}}}}
  const callback=await auth.finishWecomLogin('state1','one-use-code')
  assert.equal(callback.status,'NEED_BIND');assert.equal(requests.at(-1).body['auth.extLoginCallback'].requestProof,'proof1');assert.equal(store.getSessionId,'')
  reply={code:200,data:{'auth.extBind':{status:'SUCCESS',session:{sessionId:'restricted-session'}}}}
  await auth.bindWecomLogin('123','state1')
  assert.equal(requests.at(-1).body['auth.extBind'].requestProof,'proof1');assert.equal(store.getSessionId,'restricted-session')
})
test('missing or expired proof fails before any callback HTTP request',async()=>{
  await assert.rejects(auth.finishWecomLogin('missing','unused-code'),/过期/)
  assert.equal(requests.length,0)
})
test('valid cached session switches context only when requested by platform',async()=>{
  reply={code:200,data:{'auth.checkSession':{valid:true,needSwitchContext:false}}};await auth.enterHrContext();assert.equal(switched,false)
  reply.data['auth.checkSession'].needSwitchContext=true;await auth.enterHrContext();assert.equal(switched,true)
  assert.deepEqual(switchedTarget,['zz','hr'])
})
test('multiple applications and tenants always resolve HR zz regardless of list order',async()=>{
  const {resolveHrContext}=await import(contextUrl)
  applications.unshift({applicationId:'default',tenants:[{tenantId:'platform'}]})
  reply={code:200,data:{'auth.checkSession':{valid:true,needSwitchContext:true}}}
  assert.equal(resolveHrContext(applications).tenant.tenantId,'zz')
  await auth.enterHrContext()
  assert.deepEqual(switchedTarget,['zz','hr'])
})
test('missing HR or zz membership never falls back to another application or tenant',async()=>{
  reply={code:200,data:{'auth.checkSession':{valid:true,needSwitchContext:true}}}
  for(const available of [[],[{applicationId:'default',tenants:[{tenantId:'zz'}]}],[{applicationId:'hr',tenants:[{tenantId:'other'}]}]]) {
    applications=available
    await assert.rejects(auth.enterHrContext(),/访问权限/)
    assert.equal(switched,false)
  }
})
test('initial-password restriction precedes context switch',async()=>{
  reply={code:200,data:{'auth.checkSession':{valid:true,needSwitchContext:true,user:{requirePasswordChange:true}}}}
  assert.equal(await auth.enterHrContext(),'/login/initial-password');assert.equal(switched,false)
})

test('callback defaults to the current deployment path regardless of build context',()=>{
  environment.VITE_APP_ENV='production'
  for (const [pathname,expected] of [
    ['/hr/hr-qw','https://test.example.com/hr/hr-qw/#/login/wecom'],
    ['/hr/hr-qw/','https://test.example.com/hr/hr-qw/#/login/wecom'],
    ['/hr/hr-qw-test/','https://test.example.com/hr/hr-qw-test/#/login/wecom'],
    ['/','https://test.example.com/#/login/wecom'],
  ]) {
    location.pathname=pathname
    assert.equal(auth.callbackUrl(),expected)
  }
})
test('environment redirect path overrides only the deployment prefix and rejects malformed paths',()=>{
  location.pathname='/alias/'
  environment.VITE_APP_WECOM_REDIRECT_PATH='/hr/hr-qw/'
  assert.equal(auth.callbackUrl(),'https://test.example.com/hr/hr-qw/#/login/wecom')
  for (const path of ['https://evil.example.com','//evil.example.com','/hr?redirect=evil','/hr#evil','/hr\\evil','/hr hr']) {
    environment.VITE_APP_WECOM_REDIRECT_PATH=path
    assert.throws(()=>auth.callbackUrl(),/回调路径/)
  }
})
test('production QR and OAuth require the callback of the open site and retain proof and target',async()=>{
  environment.VITE_APP_ENV='production'
  location.pathname='/hr/hr-qw/'
  const url=prepare()
  const result=await auth.prepareWecomQrLogin('/interviewers/tasks')
  assert.equal(result.callback,'https://test.example.com/hr/hr-qw/#/login/wecom')
  assert.equal(new URL(result.frameUrl).searchParams.get('redirect_uri'),result.callback)
  await auth.beginWecomLogin('/interviewers/tasks')
  assert.equal(new URL(globalThis.redirected).searchParams.get('redirect_uri'),result.callback)
  assert.equal(auth.loginAttempt('state1').target,'/interviewers/tasks')
  assert.equal(auth.loginAttempt('state1').proof,'proof1')
  for (const platformCallback of [
    'https://test.example.com/hr/hr-qw-test/#/login/wecom',
    'https://test.example.com/sso/sso-pc/#/login/7GQQ9U',
  ]) {
    storage.clear();globalThis.redirected=undefined
    url.searchParams.set('redirect_uri',platformCallback)
    reply.data['auth.extLoginPrepare'].authUrl=url.href
    await assert.rejects(auth.prepareWecomQrLogin('/dashboard'),/回调地址/)
    await assert.rejects(auth.beginWecomLogin('/dashboard'),/回调地址/)
    assert.equal(storage.size,0);assert.equal(globalThis.redirected,undefined)
  }
})
test('additional authorization retains the same deployment callback and existing proof',async()=>{
  environment.VITE_APP_ENV='production'
  location.pathname='/hr/hr-qw/'
  prepare();await auth.beginWecomLogin('/dashboard')
  const url=prepare()
  reply={code:200,data:{'auth.extLoginCallback':{status:'NEED_AUTH',authUrl:url.href}}}
  await auth.finishWecomLogin('state1','one-use-code')
  assert.equal(new URL(globalThis.redirected).searchParams.get('redirect_uri'),'https://test.example.com/hr/hr-qw/#/login/wecom')
  assert.equal(requests.at(-1).body['auth.extLoginCallback'].requestProof,'proof1')
})

test('Offer message target keeps its string id through authorization, callback and context check',async()=>{
  const target='/recruitment/offers?offerId=9007199254740993'
  prepare();await auth.beginWecomLogin(target)
  assert.equal(auth.loginAttempt('state1').target,target)
  reply={code:200,data:{'auth.extLoginCallback':{status:'SUCCESS',session:{sessionId:'offer-session'}}}}
  await auth.finishWecomLogin('state1','single-use-code')
  reply={code:200,data:{'auth.checkSession':{valid:true,needSwitchContext:false}}}
  assert.equal(await auth.enterHrContext(),'')
  assert.equal(auth.loginAttempt('state1').target,target)
  assert.equal(store.getSessionId,'offer-session')
})

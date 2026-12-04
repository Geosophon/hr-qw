import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {createRenderer,defineComponent,h,nextTick,reactive} from 'vue'
import {compileScript,parse} from 'vue/compiler-sfc'
import {createRouter,createMemoryHistory} from 'vue-router'
import ts from 'typescript'
const require=createRequire(import.meta.url),root=fileURLToPath(new URL('../',import.meta.url))
const node=(type,text='')=>({type,text,props:{},children:[],parent:null})
const renderer=createRenderer({createElement:node,createText:text=>node('text',text),createComment:text=>node('comment',text),setText:(el,text)=>el.text=text,setElementText:(el,text)=>{el.text=text;el.children=[]},patchProp:(el,key,prev,value)=>el.props[key]=value,parentNode:el=>el.parent,nextSibling:el=>el.parent?.children[el.parent.children.indexOf(el)+1],insert(el,parent,anchor){if(el.parent){const i=el.parent.children.indexOf(el);if(i>=0)el.parent.children.splice(i,1)}el.parent=parent;const i=anchor?parent.children.indexOf(anchor):-1;if(i<0)parent.children.push(el);else parent.children.splice(i,0,el)},remove(el){const i=el.parent?.children.indexOf(el);if(i>=0)el.parent.children.splice(i,1)}})
function shim(name){return defineComponent({inheritAttrs:false,setup(props,{attrs,slots}){return()=>h(name,attrs,slots.default?.())}})}
function component(file,mocks={},expose=''){
 let source=fs.readFileSync(file,'utf8');if(expose)source=source.replace('</script>',`\ndefineExpose({${expose}})\n</script>`)
 const code=ts.transpileModule(compileScript(parse(source,{filename:file}).descriptor,{id:file,inlineTemplate:true}).content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}}
 new Function('require','exports','module',code)(name=>mocks[name]??(name.endsWith('.vue')?{default:shim(path.basename(name,'.vue'))}:require(name)),mod.exports,mod)
 return mod.exports.default
}
function mount(Component,props){const tree=node('root'),app=renderer.createApp(Component,props);for(const name of ['el-alert','el-button','el-select','el-option','van-button','van-loading'])app.component(name,shim(name));app.directive('loading',{});const vm=app.mount(tree);return{tree,app,vm}}
const all=tree=>[tree,...tree.children.flatMap(all)]
const text=tree=>[tree.text,...tree.children.map(text)].join(' ')
const flush=async()=>{for(let i=0;i<8;i++){await Promise.resolve();await nextTick()}}
const transport=handler=>({dataset:(result,key)=>result[key],useDataService:menu=>({button:button=>({query:input=>handler(menu,button,input),exec:input=>handler(menu,button,input)})})})
for(const mobile of [false,true]){
 const file=path.resolve(root,mobile?'../hr-mobile/src/native/features/EvaluationCopyPanel.vue':'src/views/recruitment/EvaluationCopyPanel.vue')
 test(`${mobile?'mobile':'desktop'} copy panel selects optional recipients and appends without resubmitting evaluation`,async()=>{
  const calls=[],sent=[{id:'1',recipientId:'21',recipientName:'合成接收人甲',notificationState:'accepted',readAt:'2026-10-26T01:00:00Z'}]
  const api=transport(async(menu,button,input)=>{calls.push({menu,button,input});if(input['evaluationCopy.recipients'])return{'evaluationCopy.recipients':{data:[{value:'21',label:'甲'},{value:'22',label:'乙'}]}};if(input['evaluationCopy.sent'])return{'evaluationCopy.sent':{data:[...sent]}};if(input['evaluationCopy.append']){sent.push({id:'2',recipientId:'22',recipientName:'合成接收人乙',notificationState:'pending'});return{'evaluationCopy.append':{data:sent}}}throw Error('unexpected request')})
  const mocks={'@skzz/libs-base':api,'../services/client':api}
  const Panel=component(file,mocks),result=mount(Panel,{menu:'interviewTaskList',evaluationId:'9007199254740993',submitted:true})
  await flush()
  assert.match(text(result.tree),/合成接收人甲.*企微已受理.*已查看/)
  assert.ok(calls.every(call=>call.button==='detail'))
  const select=all(result.tree).find(el=>el.type===(mobile?'Selector':'el-select'))
  if(mobile)assert.deepEqual(select.props.options.map(item=>item.value),['22'])
  else assert.deepEqual(all(select).filter(el=>el.type==='el-option').map(el=>el.props.value),['22'])
  select.props['onUpdate:modelValue'](['22']);await flush()
  const append=all(result.tree).find(el=>el.type===(mobile?'van-button':'el-button')&&text(el).includes('追加抄送并通知'))
  await append.props.onClick();await flush()
  const mutation=calls.find(call=>call.button==='submit')
  assert.deepEqual(mutation.input,{'evaluationCopy.append':{evaluationId:'9007199254740993',ccEmployeeIds:['22']}})
  assert.match(text(result.tree),/合成接收人乙.*待发送/)
  assert.deepEqual(select.props.modelValue,[])
  assert.ok(calls.every(call=>call.menu==='interviewTaskList'))
  result.app.unmount()
 })
 test(`${mobile?'mobile':'desktop'} draft selection does not send notifications and reports empty active membership`,async()=>{
  const calls=[],updates=[]
  const api=transport(async(menu,button,input)=>{calls.push({menu,button,input});return{'evaluationCopy.recipients':{data:[]}}})
  const Panel=component(file,{'@skzz/libs-base':api,'../services/client':api})
  const result=mount(Panel,{menu:'evaluationList',modelValue:[],'onUpdate:modelValue':value=>updates.push(value)})
  await flush();assert.equal(calls.length,1);assert.equal(calls[0].button,'detail')
  assert.match(text(result.tree),/正式提交.*企微通知/);assert.match(text(result.tree),/当前租户 HR 应用内暂无可选的有效员工/)
  const select=all(result.tree).find(el=>el.type===(mobile?'Selector':'el-select'));select.props['onUpdate:modelValue'](['22'])
  assert.deepEqual(updates,[['22']]);assert.equal(calls.length,1);result.app.unmount()
 })
 test(`${mobile?'mobile':'desktop'} notification detail clears previous resume while navigating and fails closed`,async()=>{
  const route=reactive({params:{copyId:'9007199254740993'}}),calls=[]
  const api=transport(async(menu,button,input)=>{calls.push({menu,button,input});if(input['evaluationCopy.detail'].id==='2')throw Error('此面试评价未抄送给您');return{'evaluationCopy.detail':{data:{id:'9007199254740993',roundNo:2,snapshot:{profile:{name:'合成应聘人'},job:{title:'合成岗位'},resumeText:'合成简历'},evaluation:{score:85,content:'合成正式评价',state:'submitted'}}}}})
  const Detail=component(path.resolve(root,mobile?'../hr-mobile/src/native/pages/EvaluationCopyDetail.vue':'src/views/recruitment/EvaluationCopyDetail.vue'),{'@skzz/libs-base':api,'../services/client':api,'vue-router':{useRoute:()=>route},'@/domain/resumeData':{normalizeResumeData:value=>value}})
  const result=mount(Detail);await flush()
  const preview=all(result.tree).find(el=>el.type===(mobile?'Resume':'ResumeWorkspace'))
  assert.deepEqual(preview.props.task,{kind:'evaluationCopy',id:'9007199254740993'})
  assert.equal(preview.props.menu,'evaluationCopyView')
  const report=all(result.tree).find(el=>el.type===(mobile?'EvaluationCopyReport':'InterviewEvaluationReport'))
  assert.equal((report.props.modelValue||report.props['model-value']).score,8.5)
  route.params.copyId='2';await flush()
  assert.match(mobile?text(result.tree):String(all(result.tree).find(el=>el.type==='el-alert')?.props.title),/此面试评价未抄送给您/)
  assert.ok(!all(result.tree).some(el=>['Resume','ResumeWorkspace'].includes(el.type)))
  assert.ok(calls.every(call=>call.menu==='evaluationCopyView'&&call.button==='detail'))
  result.app.unmount()
 })
}
test('copy resume preview always requests a copy-specific ticket on both clients',async()=>{
 const requests=[],api=transport(async(menu,button,input)=>{requests.push({menu,button,input});return{'evaluationCopy.download':{data:{path:'/candidate-assets/content',ticket:'synthetic-ticket',fileName:'synthetic.pdf'}}}})
 const axios={default:{get:async(url,options)=>{assert.equal(options.headers['X-HR-Asset-Ticket'],'synthetic-ticket');return{data:'synthetic-blob'}}}}
 const props={files:[],menu:'evaluationCopyView',task:{kind:'evaluationCopy',id:'9007199254740993'}}
 const Desktop=component(path.resolve(root,'src/components/resume/ResumeFilePreview.vue'),{'@skzz/libs-base':api,axios,'@/service':{getBusinessBaseUrl:()=>'/api'}},'loadFile')
 const mounted=mount(Desktop,props);await mounted.vm.loadFile({assetId:'77'},new AbortController().signal);mounted.app.unmount()
 const file=path.resolve(root,'../hr-mobile/src/native/logic/components/resume/ResumeFilePreview.state.js')
 const source=fs.readFileSync(file,'utf8').replace(/^import .*$/gm,'').replace('export function','function')
 const mobile=new Function('mobileDefaults','dataset','useDataService','axios','getBusinessBaseUrl',source+';return useBusinessState')( (value,defaults)=>({...defaults,...value}),api.dataset,api.useDataService,axios.default,()=>'/api')
 await mobile(props).loadFile({assetId:'77'},new AbortController().signal)
 assert.equal(requests.length,2)
 for(const request of requests)assert.deepEqual(request,{menu:'evaluationCopyView',button:'download',input:{'evaluationCopy.download':{id:'9007199254740993',assetId:'77'}}})
})
test('mobile copy report renders readable evaluation content without editable controls',()=>{
 const templateFile=path.resolve(root,'../hr-mobile/src/native/logic/views/recruitment/evaluationTemplate.ts')
 const code=ts.transpileModule(fs.readFileSync(templateFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const helper={exports:{}};new Function('require','exports','module',code)(require,helper.exports,helper)
 const Report=component(path.resolve(root,'../hr-mobile/src/native/features/EvaluationCopyReport.vue'),{'../logic/views/recruitment/evaluationTemplate':helper.exports})
 const result=mount(Report,{modelValue:{score:8.5,recommendation:'hire',content:'合成正式评价',evaluationDetails:{version:1,candidateName:'合成候选人',communication:'表达清晰',suggestedLevel:'T3',suggestedSalaryAmount:15000,suggestedSalaryPeriod:'monthly'}}})
 for(const value of ['8.5','建议录用','合成正式评价','表达清晰','15000元/月','T3'])assert.ok(text(result.tree).includes(value),value)
 assert.ok(!all(result.tree).some(el=>['input','textarea','select','button'].includes(el.type)))
 result.app.unmount()
})

for(const mobile of [false,true])test(`${mobile?'mobile':'desktop'} copy route requires login and HR context without menu initialization`,async()=>{
 const file=path.resolve(root,mobile?'../hr-mobile/src/native/router.ts':'src/router/index.ts')
 const guards=[],state={sessionId:'',menuInit:0,defaultGuard:0,context:0,contextError:false}
 const router=createRouter({history:createMemoryHistory(),routes:[]})
 router.beforeEach=guard=>{guards.push(guard);return()=>{}}
 const libs={pages:{},layoutPages:{},configRouter:routes=>routes,
  useSessionStore:()=>({getSessionId:state.sessionId}),
  useMenuStore:()=>({getMenuTree:[],getMenuMap:()=>({}),buttons:{}}),
  usePlatformStore:()=>({setApplications(){},setApplication(){},setTenant(){}}),
  useSsoService:()=>({listApplicationsWithTenants:async()=>[]}),
  useAuthService:()=>({init:async()=>{state.menuInit++}}),setOp(){},
  defaultBefore:adapter=>{
   // Match SDK startup and dynamic menu registration using a real route matcher.
   if(!adapter.hasRoute('InitialPassword'))adapter.addRoute({name:'InitialPassword',path:'/initial-password',component:{render(){}}})
   adapter.beforeEach((to,from,next)=>{
    state.defaultGuard++
    adapter.addRoute({name:'PlatformMenu',path:'/platform-menu',component:{render(){}}})
    next('/401')
   })
  }}
 class LoginError extends Error{}
 const login={enterHrContext:async()=>{state.context++;if(state.contextError)throw new LoginError('员工会话已过期');return ''},LoginError}
 const mocks={'@skzz/libs-base':libs,'@skzz/components-base':{},
  'vue-router':{createRouter:options=>{router.options=options;for(const route of options.routes||options)router.addRoute(route);return router},createWebHashHistory:()=>({})}}
 let source=fs.readFileSync(file,'utf8').replace(/import\.meta\.glob\([^)]*\)/g,'({})').replace(/import\.meta\.env/g,"({BASE_URL:'/',VITE_APP_TITLE:'HR'})")
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}}
 new Function('require','exports','module','location','document',code)(name=>{
  if(mocks[name])return mocks[name]
  if(name.endsWith('wecom-login'))return login
  if(name.endsWith('login-policy'))return{oauthParameters:()=>({}),safeLoginTarget:value=>value}
  if(name.endsWith('session-expiry'))return{recoverExpiredSession:async()=>{}}
  if(name.endsWith('hr-context'))return{resolveHrContext:()=>({application:{},tenant:{}})}
  if(name.endsWith('route-catalog'))return{mobileRoutes:[]}
  return{}
 },mod.exports,mod,{href:'https://hr.example/#/evaluation-copies/1'},{title:''})
 const route=router.options.routes?router.options.routes.find(item=>item.name==='EvaluationCopyDetail'):router.options.find(item=>item.name==='EvaluationCopyDetail')
 assert.equal(route.path,'/evaluation-copies/:copyId')
 if(!mobile)assert.equal(router.resolve({name:'InitialPassword'}).path,'/initial-password')
 const target={name:'EvaluationCopyDetail',path:'/evaluation-copies/1',fullPath:'/evaluation-copies/1',meta:route.meta,query:{}}
 const navigate=async to=>{for(const guard of guards){let called=false,nextValue;const result=await guard(to,{},value=>{called=true;nextValue=value});const decision=called?nextValue:result;if(decision!==undefined&&decision!==true)return decision}return true}
 const guest=await navigate(target);assert.equal(guest.path,'/login');assert.equal(guest.query.redirect,target.fullPath)
 state.sessionId='roleless-session';assert.equal(await navigate(target),true)
 assert.equal(state.menuInit,0);assert.equal(state.defaultGuard,0);assert.equal(state.context,1)
 const ordinary=await navigate({name:'Dashboard',path:'/dashboard',fullPath:'/dashboard',meta:{menuId:'dashboard'},query:{}})
 assert.equal(ordinary,'/401')
 if(!mobile){assert.equal(router.resolve({name:'PlatformMenu'}).path,'/platform-menu');assert.equal(state.defaultGuard,1)}
 state.sessionId='expired-session';state.contextError=true
 assert.equal((await navigate(target)).path,'/login')
})

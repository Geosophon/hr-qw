import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createRenderer,nextTick} from 'vue'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
function evaluate(source,resolve=require){
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,mod={exports:{}}
 new Function('require','exports','module',js)(resolve,mod.exports,mod)
 return mod.exports
}
const filename=new URL('../src/views/recruitment/applications/OfflineHistoryList.vue',import.meta.url)
const {descriptor}=parse(fs.readFileSync(filename,'utf8'))
const compiled=compileScript(descriptor,{id:'offline-withdraw-delete-test'})
const intake=evaluate(fs.readFileSync(new URL('../src/views/recruitment/applications/offlineIntakeState.ts',import.meta.url),'utf8'))
function mount({cancel=false,pending,cleanupPending=0}={}){
 const requests=[],events=[],messages=[];let vm
 const component=evaluate(compiled.content,id=>{
  if(id==='@skzz/libs-base')return {dataset:(res,key)=>res[key],useDataService:()=>({button:button=>({query:async payload=>{
   requests.push({button,payload});const key=Object.keys(payload)[0]
   if(button==='offlineDelete'&&pending)await pending
   return {[key]:key==='offline.list'?{data:[],pageInfo:{count:0}}:key==='offline.delete'?{data:{ok:true,fileCleanupPending:cleanupPending}}:{ok:true}}
  }})})}
  if(id==='element-plus')return {ElMessage:{success:text=>messages.push(['success',text]),warning:text=>messages.push(['warning',text]),error:()=>{},info:()=>{}},ElMessageBox:{confirm:async()=>{if(cancel)throw Error('cancel')}}}
  if(id.endsWith('offlineIntakeState'))return intake
  if(id.endsWith('.vue'))return {}
  return require(id)
 }).default
 const renderer=createRenderer({createComment:()=>({}),insert:()=>{},remove:()=>{},parentNode:()=>null,nextSibling:()=>null})
 const app=renderer.createApp({props:component.props,emits:component.emits,setup(props,context){vm=component.setup(props,{...context,emit:(...args)=>events.push(args),expose:()=>{}});return ()=>null}},{refresh:0})
 app.mount({});vm.autoRefresh.value=false
 return {get vm(){return vm},requests,events,messages,close:()=>app.unmount()}
}
const withdrawn={id:'9007199254740993',revision:4,state:'awaiting_review',applicationRecordId:'9007199254740995',applicationRevision:9,withdrawnForReview:true,applicationState:'resume_manual',applicationArchived:true,interviewArranged:false,actions:['detail','review','delete']}
test('withdrawn delete sends both source revisions and blocks duplicate submission',async()=>{
 let finish;const h=mount({pending:new Promise(resolve=>{finish=resolve})})
 try{
  await nextTick();const saving=h.vm.remove(withdrawn);await nextTick();await h.vm.remove(withdrawn)
  assert.deepEqual(h.requests.filter(r=>r.button==='offlineDelete').map(r=>r.payload),[{'offline.delete':{id:withdrawn.id,expectedRevision:4,expectedApplicationRevision:9}}])
  finish();await saving;assert.ok(h.events.some(([event])=>event==='changed'))
 }finally{h.close()}
})
test('cancel leaves the record untouched and unsubmitted deletion keeps its original contract',async()=>{
 const h=mount({cancel:true})
 try{await nextTick();await h.vm.remove(withdrawn);assert.equal(h.requests.some(r=>r.button==='offlineDelete'),false)}finally{h.close()}
 const ordinary=mount()
 try{
  await nextTick();await ordinary.vm.remove({id:'42',revision:2,state:'awaiting_review'})
  assert.deepEqual(ordinary.requests.find(r=>r.button==='offlineDelete').payload,{'offline.delete':{id:'42',expectedRevision:2}})
 }finally{ordinary.close()}
})

test('file type combines with other filters, resets pagination and clears for latest intake',async()=>{
 const h=mount()
 try{
  await nextTick();h.vm.fileType.value='image';h.vm.keyword.value='收录';h.vm.state.value='blocked';h.vm.page.value=3
  await h.vm.load(true)
  assert.deepEqual(h.requests.filter(r=>r.button==='offlineList').at(-1).payload,{'offline.list':{page:1,pageSize:20,keyword:'收录',processingState:'blocked',fileType:'image'}})
  h.vm.showLatest();await nextTick()
  assert.equal(h.vm.fileType.value,'');assert.equal(h.requests.filter(r=>r.button==='offlineList').at(-1).payload['offline.list'].fileType,undefined)
 }finally{h.close()}
})

test('partial file cleanup reports a warning while preserving successful record deletion',async()=>{
 const h=mount({cleanupPending:1})
 try{
  await nextTick();await h.vm.remove({id:'42',revision:2,state:'awaiting_review'})
  assert.ok(h.messages.some(([kind,text])=>kind==='warning'&&text.includes('部分文件待清理')))
  assert.equal(h.messages.some(([kind])=>kind==='success'),false)
  assert.ok(h.events.some(([event])=>event==='changed'))
 }finally{h.close()}
})

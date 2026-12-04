import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createRenderer,nextTick} from 'vue'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'

const require=createRequire(import.meta.url)
const filename=new URL('../src/views/recruitment/applications/OfflinePanel.vue',import.meta.url)
const {descriptor}=parse(fs.readFileSync(filename,'utf8'))
const compiled=compileScript(descriptor,{id:'offline-review-test'})
function evaluate(source,resolve=require){
 const js=ts.transpileModule(source.replaceAll('import.meta.env.VITE_APP_BUSI_HOST',"''"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}}
 new Function('require','exports','module',js)(resolve,mod.exports,mod)
 return mod.exports
}
const resume=evaluate(fs.readFileSync(new URL('../src/domain/resumeData.ts',import.meta.url),'utf8'))
const intake=evaluate(fs.readFileSync(new URL('../src/views/recruitment/applications/offlineIntakeState.ts',import.meta.url),'utf8'))
function mount(record,{application={id:'app',state:'screening_pending',revision:1},confirmError,screenError,detailError,screenPending}={}){
 const requests=[],messages=[]
 let current=record,vm,exposed,nextDetail
 const Component=evaluate(compiled.content,id=>{
  if(id==='@skzz/libs-base')return {dataset:(response,key)=>response[key],useDataService:()=>({button:button=>({query:async payload=>{
   requests.push({button,payload})
   const key=Object.keys(payload)[0]
   if(key==='offline.confirm'&&confirmError)throw confirmError
   if(key==='recruitment.detail'){if(detailError)throw detailError;return {[key]:{data:structuredClone(application)}}}
   if(key==='offline.detail'&&nextDetail){const pending=nextDetail;nextDetail=undefined;return {[key]:await pending}}
   return {[key]:key==='offline.detail'?structuredClone(current):key==='offline.parse'?structuredClone(current):{id:'app'}}
  },exec:async payload=>{requests.push({button,payload});if(screenPending)await screenPending;if(screenError)throw screenError;return {ok:true}}})})}
  if(id==='element-plus')return {ElMessage:Object.fromEntries(['info','success','error','warning'].map(key=>[key,value=>messages.push(value)])),ElMessageBox:{confirm:async()=>{}}}
  if(id.endsWith('resumeData'))return resume
  if(id.endsWith('offlineIntakeState'))return intake
  if(id.endsWith('offlineImageGroups'))return {OFFLINE_UPLOAD_MAX_BYTES:20*1024*1024}
  if(id.endsWith('.vue')||id.endsWith('imageUpload'))return {}
  return require(id)
 }).default
 const renderer=createRenderer({createComment:()=>({}),insert:()=>{},remove:()=>{},parentNode:()=>null,nextSibling:()=>null})
 const app=renderer.createApp({props:Component.props,emits:Component.emits,setup(props,context){
  vm=Component.setup(props,{...context,expose:value=>{exposed=value}})
  return ()=>null
 }},{jobs:[{value:'9007199254740993',label:'原岗位',status:'published'},{value:'9007199254740995',label:'新岗位',status:'published'},{value:'3',label:'草稿',status:'draft'}],open:false})
 app.mount({})
 return {get vm(){return vm},get exposed(){return exposed},requests,messages,setRecord:value=>{current=value},deferDetail:pending=>{nextDetail=pending},close:()=>app.unmount()}
}
const record=(extra={})=>({id:'intake',jobId:'9007199254740993',jobTitle:'原岗位',source:'原来源',state:'awaiting_review',revision:2,assetId:'asset',parse:{id:'parse',revision:3,state:'needs_review'},name:'合成候选人',phone:'19900000001',...extra})

test('opens with original job/source, submits edited values, and resets on the next record',async()=>{
 const harness=mount(record())
 try{
  await harness.exposed.openDetail({id:'intake'})
  const vm=harness.vm
  assert.equal(vm.reviewJobId.value,'9007199254740993')
  assert.equal(vm.reviewSource.value,'原来源')
  assert.equal(vm.autoScreen.value,true)
  assert.deepEqual(vm.reviewJobs.value.map(job=>job.value),['9007199254740993','9007199254740995'])
  vm.reviewJobId.value='9007199254740995';vm.reviewSource.value='  内推  ';vm.confirmed.value=true
  await vm.confirm()
  const sent=harness.requests.find(request=>request.button==='offlineConfirm').payload['offline.confirm']
  assert.equal(sent.jobId,'9007199254740995');assert.equal(sent.source,'内推');assert.equal(sent.expectedRevision,2);assert.equal(sent.parseRevision,3)
  assert.deepEqual(harness.requests.find(request=>request.button==='screen').payload,{'recruitment.runScreen':{id:'app',expectedRevision:1}})
  vm.autoScreen.value=false
  harness.setRecord(record({id:'next',source:'下一份来源'}))
  await harness.exposed.openDetail({id:'next'})
  assert.equal(vm.reviewJobId.value,'9007199254740993');assert.equal(vm.reviewSource.value,'下一份来源');assert.equal(vm.confirmed.value,false)
  assert.equal(vm.autoScreen.value,true)
 }finally{harness.close()}
})
test('unchecking automatic screening only confirms the intake',async()=>{
 const h=mount(record())
 try{
  await h.exposed.openDetail({id:'intake'});h.vm.confirmed.value=true;h.vm.autoScreen.value=false
  await h.vm.confirm()
  assert.equal(h.requests.filter(request=>request.button==='offlineConfirm').length,1)
  assert.equal(h.requests.some(request=>request.button==='detail'||request.button==='screen'),false)
  assert.ok(h.messages.includes('收录已进入待初筛队列'))
 }finally{h.close()}
})
test('reconfirmation screens the returned application with its current revision',async()=>{
 const h=mount(record({withdrawnForReview:true,reviewApplication:{id:'app',revision:9}}),{application:{id:'app',state:'screening_pending',revision:10}})
 try{
  await h.exposed.openDetail({id:'intake'});h.vm.confirmed.value=true;await h.vm.confirm()
  assert.equal(h.requests.find(request=>request.button==='offlineConfirm').payload['offline.confirm'].expectedApplicationRevision,9)
  assert.deepEqual(h.requests.find(request=>request.button==='screen').payload,{'recruitment.runScreen':{id:'app',expectedRevision:10}})
  assert.ok(h.requests.findIndex(request=>request.button==='offlineConfirm')<h.requests.findIndex(request=>request.button==='screen'))
 }finally{h.close()}
})
test('failed confirmation never submits screening',async()=>{
 const h=mount(record(),{confirmError:new Error('资料版本已变化')})
 try{
  await h.exposed.openDetail({id:'intake'});h.vm.confirmed.value=true;await h.vm.confirm()
  assert.equal(h.requests.some(request=>request.button==='detail'||request.button==='screen'),false)
  assert.equal(h.vm.editor.value,true);assert.ok(h.messages.includes('资料版本已变化'))
 }finally{h.close()}
})
test('screening or detail failures preserve successful confirmation and explain manual recovery',async()=>{
 for(const options of [{screenError:new Error('初筛配置未完成')},{detailError:new Error('读取投递失败')}]){
  const h=mount(record(),options)
  try{
   await h.exposed.openDetail({id:'intake'});h.vm.confirmed.value=true;await h.vm.confirm()
   assert.equal(h.requests.filter(request=>request.button==='offlineConfirm').length,1)
   assert.equal(h.vm.editor.value,false);assert.equal(h.vm.busy.value,false)
   assert.ok(h.messages.some(message=>message.startsWith('收录已确认，自动初筛未能提交，请到投递记录查看并手动发起初筛：')))
   assert.equal(h.messages.includes('收录已确认，初筛任务已提交'),false)
  }finally{h.close()}
 }
})
test('merged applications in later stages retain their process without screening again',async()=>{
 const h=mount(record({mergePrimaryApplication:{id:'app',revision:8}}),{application:{id:'app',state:'waiting_interview',revision:9}})
 try{
  await h.exposed.openDetail({id:'intake'});h.vm.confirmed.value=true;await h.vm.confirm()
  assert.equal(h.requests.some(request=>request.button==='screen'),false)
  assert.ok(h.messages.includes('收录已确认，投递已进入后续流程，无需再次初筛'))
 }finally{h.close()}
})
test('confirmation remains busy while screening is submitted and prevents repeated clicks',async()=>{
 let finish;const h=mount(record(),{screenPending:new Promise(resolve=>{finish=resolve})})
 try{
  await h.exposed.openDetail({id:'intake'});h.vm.confirmed.value=true
  const pending=h.vm.confirm();await nextTick();await nextTick();await nextTick()
  assert.equal(h.vm.busy.value,true)
  await h.vm.confirm()
  assert.equal(h.requests.filter(request=>request.button==='offlineConfirm').length,1)
  finish();await pending;assert.equal(h.vm.busy.value,false)
 }finally{h.close()}
})
test('reparse and poll update resume data without replacing edited job/source',async()=>{
 const harness=mount(record())
 try{
  await harness.exposed.openDetail({id:'intake'})
  const vm=harness.vm
  vm.reviewJobId.value='9007199254740995';vm.reviewSource.value='人工核实来源'
  await vm.reparse()
  await vm.poll('intake',vm.generation)
  assert.equal(vm.reviewJobId.value,'9007199254740995');assert.equal(vm.reviewSource.value,'人工核实来源')
  assert.equal(harness.requests.filter(request=>request.button==='offlineDetail').length,2)
 }finally{harness.close()}
})
test('image-only PDF parsing defaults off and applies to the selected retry only',async()=>{
 const h=mount(record({fileName:'resume.PDF'}))
 try{
  await h.exposed.openDetail({id:'intake'})
  assert.equal(h.vm.showPdfImageOption.value,true)
  assert.equal(h.vm.forcePdfImages.value,false)
  await h.vm.reparse()
  assert.equal('forcePdfImages' in h.requests.at(-1).payload['offline.parse'],false)
  h.vm.forcePdfImages.value=true
  await h.vm.reparse()
  assert.equal(h.requests.at(-1).payload['offline.parse'].forcePdfImages,true)

  h.setRecord(record({fileName:'cover.png',pages:[{fileName:'resume.pdf'}],parse:{id:'parse',revision:4,state:'unknown'}}))
  await h.exposed.openDetail({id:'intake'})
  assert.equal(h.vm.forcePdfImages.value,false)
  assert.equal(h.vm.showPdfImageOption.value,true)
  h.vm.forcePdfImages.value=true
  await h.vm.resolveUnknown('retry')
  assert.equal(h.requests.at(-1).payload['offline.parse'].forcePdfImages,true)
  await h.vm.resolveUnknown('manual')
  assert.equal('forcePdfImages' in h.requests.at(-1).payload['offline.parse'],false)
  h.setRecord(record({fileName:'resume.docx'}))
  await h.exposed.openDetail({id:'intake'})
  assert.equal(h.vm.showPdfImageOption.value,false)
 }finally{h.close()}
})
test('missing source blocks submit and confirmed records remain read only',async()=>{
 const harness=mount(record({jobId:'other',jobTitle:'已停招原岗位'}))
 try{
  await harness.exposed.openDetail({id:'intake'})
  const vm=harness.vm
  assert.deepEqual(vm.reviewJobs.value[0],{value:'other',label:'已停招原岗位',disabled:true})
  vm.reviewSource.value='   ';await vm.confirm()
  assert.ok(harness.messages.includes('请选择应聘岗位并填写简历来源'))
  assert.equal(harness.requests.some(request=>request.button==='offlineConfirm'),false)
  harness.setRecord(record({state:'ready'}));await harness.exposed.openDetail({id:'intake'});await nextTick()
  assert.equal(vm.canReview.value,false)
  await vm.confirm()
  assert.equal(harness.requests.some(request=>request.button==='offlineConfirm'),false)
 }finally{harness.close()}
})
test('withdraw submits both revisions and reconfirmation uses the pending application revision',async()=>{
 const h=mount(record({state:'ready',applicationRevision:8,revision:5,actions:['detail','withdraw']}))
 try{
  await h.exposed.openDetail({id:'intake'})
  h.setRecord(record({revision:6,withdrawnForReview:true,reviewApplication:{id:'app',revision:9}}))
  await h.vm.withdraw()
  const sent=h.requests.find(request=>request.button==='offlinePrepare').payload['offline.prepare']
  assert.equal(sent.action,'withdraw');assert.equal(sent.expectedRevision,5);assert.equal(sent.expectedApplicationRevision,8);assert.equal(sent.confirmed,true)
  h.vm.confirmed.value=true;await h.vm.confirm()
  assert.equal(h.requests.find(request=>request.button==='offlineConfirm').payload['offline.confirm'].expectedApplicationRevision,9)
 }finally{h.close()}
})
test('saving image order refreshes metadata without losing unsaved review edits',async()=>{
 const h=mount(record())
 try{
  await h.exposed.openDetail({id:'intake'});h.vm.reviewSource.value='未保存来源';h.vm.resumeData.value.skills=['未保存技能']
  h.setRecord(record({revision:3,assetId:'new-order'}));await h.vm.pagesChanged()
  assert.equal(h.vm.selected.value.assetId,'new-order');assert.equal(h.vm.reviewSource.value,'未保存来源');assert.deepEqual(h.vm.resumeData.value.skills,['未保存技能'])
 }finally{h.close()}
})
test('a delayed page-order refresh cannot replace another candidate opened meanwhile',async()=>{
 const h=mount(record())
 try{
  await h.exposed.openDetail({id:'intake'})
  let finish
  h.deferDetail(new Promise(resolve=>{finish=resolve}))
  const pending=h.vm.pagesChanged()
  h.setRecord(record({id:'next',assetId:'next-file'}));await h.exposed.openDetail({id:'next'})
  finish(record({assetId:'old-candidate-new-order'}));await pending
  assert.equal(h.vm.selected.value.id,'next');assert.equal(h.vm.selected.value.assetId,'next-file')
 }finally{h.close()}
})
test('splitting reloads the first result and discards mixed identity and unsaved review content',async()=>{
 const h=mount(record())
 try{
  await h.exposed.openDetail({id:'intake'});h.vm.resumeData.value.skills=['混合资料'];h.vm.confirmed.value=true
  h.setRecord(record({revision:3,assetId:'split-root',name:'待核对线下简历',phone:null,resumeData:null,parse:{id:'split-parse',revision:1,state:'needs_manual',result:{}}}))
  await h.vm.splitChanged()
  assert.equal(h.vm.selected.value.assetId,'split-root');assert.equal(h.vm.confirmed.value,false);assert.deepEqual(h.vm.resumeData.value.skills,[])
  assert.notEqual(h.vm.resumeData.value.baseInfo.name,'合成候选人');assert.notEqual(h.vm.resumeData.value.baseInfo.phone,'19900000001')
 }finally{h.close()}
})

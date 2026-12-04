import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import {parse} from 'vue/compiler-sfc'
import {computed,ref,watch,effectScope} from 'vue'

function transpile(source){return ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText}
async function moduleAt(path){return import(`data:text/javascript;base64,${Buffer.from(transpile(fs.readFileSync(new URL(path,import.meta.url),'utf8'))).toString('base64')}`)}
const {canRecommendJobs,canAutomaticallySelectJob}=await moduleAt('../src/views/recruitment/applications/jobRecommendationState.ts')
const {requireAppliedJobSelection}=await moduleAt('../src/views/recruitment/applications/jobSelectionResult.ts')
const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve()}
for(const mobile of [false,true]){
 function harness(state='waiting_interview',canSelect=true,cancel=false){
  const current={id:'10',revision:4,state,latestConclusion:state==='decision_pending'?'reserve':undefined,jobId:'11',snapshot:{job:{title:'原岗位'}},recommendation:{canRecommend:true,canSelect,canAutoSelect:['screening_manual','closed'].includes(state)}}
  const props={open:true,application:{id:'10'},jobs:[{value:'22',label:'新岗位',status:'published'},{value:'23',label:'草稿岗位',status:'draft'}]},calls=[],confirmations=[],events=[]
  const service={button:()=>({query:async()=>current,exec:async input=>{calls.push(input);return {ok:true,selection:{state:'applied',jobId:'22',screenExecutionId:'33',applicationRevision:5}}}})}
  const feedback={success:()=>{}},dialogs={confirm:async(...args)=>{confirmations.push(args);if(cancel)throw 'cancel'}}
  const path=mobile?'../../hr-mobile/src/native/logic/views/recruitment/applications/JobRecommendationPanel.state.js':'../src/views/recruitment/applications/JobRecommendationPanel.vue'
  const file=fs.readFileSync(new URL(path,import.meta.url),'utf8')
  const source=(mobile?file:parse(file).descriptor.scriptSetup.content).replace(/^import .*$/gm,'')
  const body=transpile(source).replace('export function useBusinessState','function useBusinessState')
  const vars={computed,ref,watch,onBeforeUnmount:()=>{},defineProps:()=>props,defineEmits:()=>(...args)=>events.push(args),useDataService:()=>service,dataset:value=>value,ElMessage:feedback,ElMessageBox:dialogs,canRecommendJobs,canAutomaticallySelectJob,requireAppliedJobSelection,setTimeout,clearTimeout}
  const scope=effectScope()
  const vm=scope.run(()=>new Function(...Object.keys(vars),body+(mobile?';return useBusinessState(defineProps(),defineEmits())':';return {record,selected,directJobId,selectionMode,error,reviewable,selectable,automaticAllowed,submit,selectJob,saveDirectJob}'))(...Object.values(vars)))
  return {vm,current,props,calls,confirmations,events,close:()=>scope.stop()}
 }
 test(`${mobile?'mobile':'PC'} expanded comparisons default to manual and reject a fourth job before sending`,async()=>{
  const h=harness();try{
   await flush();assert.equal(h.vm.selectionMode.value,'manual');assert.equal(h.vm.automaticAllowed.value,false)
   h.vm.selected.value=['1','2','3','4'];await h.vm.submit();assert.equal(h.calls.length,0);assert.match(h.vm.error.value,/1到3/)
   h.vm.selected.value=['1','2','3'];await h.vm.submit();assert.deepEqual(h.calls[0]['recruitment.recommendJobs'],{id:'10',expectedRevision:4,jobIds:['1','2','3'],selectionMode:'manual'})
  }finally{h.close()}
 })
 test(`${mobile?'mobile':'PC'} original stages also open with manual selection by default`,async()=>{
  for(const state of ['screening_manual','closed']){
   const h=harness(state);try{await flush();assert.equal(h.vm.selectionMode.value,'manual');assert.equal(h.vm.automaticAllowed.value,true)}finally{h.close()}
  }
 })
 test(`${mobile?'mobile':'PC'} unfinished interviews can compare but cannot adopt a result`,async()=>{
  const h=harness('interview_active',false);try{
   await flush();assert.equal(h.vm.reviewable.value,true);assert.equal(h.vm.selectable.value,false)
   await h.vm.selectJob({id:'44'},{jobId:'22',jobTitle:'新岗位'});assert.equal(h.calls.length,0);assert.equal(h.confirmations.length,0)
  }finally{h.close()}
 })
 test(`${mobile?'mobile':'PC'} adoption confirms old and new jobs and keeps the reviewed revision`,async()=>{
  const h=harness();try{
   await flush();await h.vm.selectJob({id:'44'},{jobId:'22',jobTitle:'新岗位'})
   assert.match(h.confirmations[0][0],/原岗位.*新岗位.*重新初筛/)
   assert.deepEqual(h.calls[0]['recruitment.selectRecommendedJob'],{id:'10',expectedRevision:4,executionId:'44',jobId:'22'})
  }finally{h.close()}
 })
 test(`${mobile?'mobile':'PC'} cancelling transfer leaves the application untouched`,async()=>{
  const h=harness('waiting_interview',true,true);try{
   await flush();await h.vm.selectJob({id:'44'},{jobId:'22',jobTitle:'新岗位'});assert.equal(h.calls.length,0);assert.equal(h.vm.error.value,'')
  }finally{h.close()}
 })
 test(`${mobile?'mobile':'PC'} reserve can save a job directly without any recommendation execution`,async()=>{
  const h=harness('decision_pending');try{
   await flush();assert.equal(h.vm.reviewable.value,true);assert.equal(h.vm.selectable.value,true)
   h.vm.directJobId.value='22';await h.vm.saveDirectJob()
   assert.deepEqual(h.calls,[{'recruitment.selectRecommendedJob':{id:'10',expectedRevision:4,jobId:'22'}}])
   assert.match(h.confirmations[0][0],/原岗位.*新岗位/)
  }finally{h.close()}
 })
 test(`${mobile?'mobile':'PC'} direct saving does not wait for a recommendation but respects transfer guards`,async()=>{
  for(const canSelect of [true,false]){
   const h=harness('waiting_interview',canSelect);try{
    h.current.ai=[{kind:'recommend',state:'unknown',sourceRevision:4}]
    await flush();h.vm.directJobId.value='22';await h.vm.saveDirectJob()
    assert.equal(h.calls.length,canSelect?1:0)
   }finally{h.close()}
  }
 })
 test(`${mobile?'mobile':'PC'} empty or unpublished direct choices and cancellation never save`,async()=>{
  const h=harness('decision_pending',true,true);try{
   await flush();await h.vm.saveDirectJob();h.vm.directJobId.value='23';await h.vm.saveDirectJob()
   assert.equal(h.confirmations.length,0);assert.equal(h.calls.length,0)
   h.vm.directJobId.value='22';await h.vm.saveDirectJob();assert.equal(h.calls.length,0)
  }finally{h.close()}
 })
}

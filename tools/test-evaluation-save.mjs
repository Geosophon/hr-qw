import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {reactive,ref} from 'vue'
const require=createRequire(import.meta.url)
function moduleSource(file,resolve=require){
 const code=ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const exports={};new Function('require','exports',code)(resolve,exports);return exports
}
function taskState(client,template){
 const calls=[],errors=[];let revision=1
 const service={button:button=>({exec:async input=>{calls.push({button,input:JSON.parse(JSON.stringify(input))});const key=Object.keys(input)[0];return {[key]:{data:{id:'9007199254740999',revision:++revision}}}},query:async()=>({'schedule.tasks':{rows:[],total:0}})})}
 const vue={...require('vue'),onMounted:()=>{},onActivated:()=>{},provide:()=>{}}
 const feedback={ElMessage:{error:text=>errors.push(text),success:()=>{}}},framework={FormConfig:{fromRows:rows=>rows}}
 const resolve=name=>name==='vue-router'?{useRoute:()=>({query:{}})}:name==='vue'?vue:name==='@vueuse/core'?{useWindowSize:()=>({width:ref(1024)})}:name==='@skzz/components-base'||name==='@native/logic/framework'?framework:name==='@skzz/libs-base'?{useDataService:()=>service,dataset:(response,key)=>response[key]}:name==='@native/services/client'?{useDataService:()=>service}:/evaluationTemplate/.test(name)?template:name==='element-plus'||name==='@native/ui/feedback'?feedback:{}
 const file=client==='qw'?'../src/views/interviewers/tasks.vue':'../../hr-mobile/src/native/logic/views/interviewers/tasks.state.js'
 let source=fs.readFileSync(new URL(file,import.meta.url),'utf8')
 if(client==='qw')source=source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]+'\nreturn {detail,evaluation,evaluationOpen,detailOpen,saveEvaluation,columns,cell}'
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const exports={},setup=new Function('require','exports',code)(resolve,exports)
 const vm=reactive(client==='qw'?setup:exports.useBusinessState())
 vm.detail={id:'42',revision:3};vm.evaluation=template.evaluationForm();vm.evaluationOpen=true;vm.detailOpen=true
 return {vm,calls,errors}
}
for(const client of ['qw','mobile']){
 const template=moduleSource(client==='qw'?'../src/views/recruitment/evaluationTemplate.ts':'../../hr-mobile/src/native/logic/views/recruitment/evaluationTemplate.ts')
 const full=()=>({...template.evaluationForm(),score:0,recommendation:'next_round',content:'合成综合评语',evaluationDetails:{...Object.fromEntries(template.evaluationFactors.map(factor=>[factor.key,'合成依据'])),version:1,jobResponsibilities:'合成入职职责'}})
 test(`${client}: incomplete draft saves repeatedly without submitting or closing and retains revisions and recipients`,async()=>{
  const {vm,calls,errors}=taskState(client,template)
  vm.evaluation.ccEmployeeIds=['9007199254740997'];vm.evaluation.evaluationDetails.suggestedSalaryAmount=12000
  await vm.saveEvaluation(false);await vm.saveEvaluation(false)
  assert.deepEqual(errors,[]);assert.deepEqual(calls.map(call=>call.button),['save','save'])
  assert.equal(calls[0].input['schedule.evaluate'].appointmentId,'42');assert.equal(calls[0].input['schedule.evaluate'].recommendation,'')
  assert.deepEqual(calls[0].input['schedule.evaluate'].ccEmployeeIds,['9007199254740997'])
  assert.equal(calls[1].input['schedule.evaluate'].id,'9007199254740999');assert.equal(calls[1].input['schedule.evaluate'].expectedRevision,2)
  assert.equal(vm.evaluation.revision,3);assert.equal(vm.evaluationOpen,true);assert.equal(vm.detailOpen,true)
 })
 test(`${client}: every mandatory field blocks submission and a complete evaluation uses the submit endpoint`,async()=>{
  const {vm,calls,errors}=taskState(client,template)
  for(const field of ['score','recommendation','content','jobResponsibilities',...template.evaluationFactors.map(f=>f.key)]){
   const form=full();if(field in form)form[field]='';else form.evaluationDetails[field]='';vm.evaluation=form
   await vm.saveEvaluation(true);assert.equal(calls.length,0,field)
  }
  assert.equal(errors.length,9);assert.equal(errors[0],'请填写评分');vm.evaluation=full();await vm.saveEvaluation(true)
  assert.equal(calls.length,1);assert.equal(calls[0].button,'submit');assert.ok(calls[0].input['schedule.submitEvaluation'])
  assert.equal(calls[0].input['schedule.submitEvaluation'].score,0)
  assert.equal(vm.evaluationOpen,false);assert.equal(vm.detailOpen,false)
 })
 test(`${client}: draft rejects invalid scores and displays zero and empty scores after status`,async()=>{
  const {vm,calls}=taskState(client,template)
  for(const score of [-1,10.1,8.12,NaN]){vm.evaluation.score=score;await vm.saveEvaluation(false)}
  assert.equal(calls.length,0)
  const i=vm.columns.findIndex(c=>c.field==='phase');assert.equal(vm.columns[i+1].field,'score')
  assert.equal(vm.cell({score:0},{field:'score'}),'0.0 / 10分');assert.equal(vm.cell({score:85},{field:'score'}),'8.5 / 10分');assert.equal(vm.cell({score:null},{field:'score'}),'—')
 })
 test(`${client}: reopening a draft restores selected copy recipients without losing score precision`,()=>{
  const form=template.evaluationForm({}, {score:81,evaluationDetails:JSON.stringify({version:1,ccEmployeeIds:['9007199254740999']})})
  assert.deepEqual(form.ccEmployeeIds,['9007199254740999']);assert.equal(form.score,8.1)
 })
}
const appointments=JSON.parse(fs.readFileSync(new URL('../../hr-server/src/main/resources/dataset-settings/hr/recruitment.appointments.json',import.meta.url)))
test('appointment list exposes the interview result then the formal evaluation score after interview status',()=>{
 const i=appointments.columns.findIndex(c=>c.field==='state');assert.equal(appointments.columns[i+1].field,'interviewResult');assert.equal(appointments.columns[i+2].field,'score');assert.ok(appointments.joins.cols.includes('coalesce(ir.score,team.score) as score'));assert.ok(appointments.joins.joins.some(join=>join.table==='hr_interview_evaluation_summary'&&join.alias==='team'))
})

for(const client of ['qw','mobile']){
 test(`${client}: live interview can save incomplete evaluation during the call then submit the same draft`,async()=>{
  const template=moduleSource(client==='qw'?'../src/views/recruitment/evaluationTemplate.ts':'../../hr-mobile/src/native/logic/views/recruitment/evaluationTemplate.ts')
  const calls=[],media={connected:ref(true),room:ref(),disconnect:async()=>{}}
  const service={button:button=>({exec:async input=>{calls.push({button,input:JSON.parse(JSON.stringify(input))});return {[Object.keys(input)[0]]:{data:{id:'9007199254740999',revision:2}}}},query:async()=>({'schedule.staffDetail':{data:{id:'42',revision:4,evaluation:{id:'9007199254740999',revision:3,state:'submitted',score:81,recommendation:'hire',content:'合成正式评语'}}}})})}
  const api={dataset:(r,k)=>r[k],useDataService:()=>service,useMenuStore:()=>({buttons:{}})}
  const resolve=name=>name==='vue'?{...require('vue'),onMounted:()=>{},onBeforeUnmount:()=>{}}:name==='vue-router'?{useRoute:()=>({params:{appointmentId:'42'},query:{}})}:name==='@skzz/libs-base'||/services\/client/.test(name)?api:/evaluationTemplate/.test(name)?template:name==='./rtcMedia'?{useRtcMedia:()=>media}:name==='./rtcDevice'?{rtcDeviceId:()=> 'fixture-device'}:{}
  const {useLiveInterview}=moduleSource(client==='qw'?'../src/domain/liveInterview.ts':'../../hr-mobile/src/native/domain/liveInterview.ts',resolve)
  const vm=reactive(useLiveInterview());vm.detail={id:'42',revision:3};vm.evaluation=template.evaluationForm()
  await vm.saveEvaluation(false)
  assert.equal(calls.length,1);assert.equal(calls[0].button,'save');assert.equal(vm.media.connected,true)
  assert.equal(vm.evaluation.id,'9007199254740999');assert.equal(vm.evaluation.revision,2)
  await vm.submitEvaluation();assert.equal(calls.length,1);assert.ok(vm.error)
  vm.media.connected=false;vm.evaluation.recommendation='hire';vm.evaluation.content='合成正式评语'
  Object.assign(vm.evaluation.evaluationDetails,{jobResponsibilities:'合成入职工作',...Object.fromEntries(template.evaluationFactors.map(f=>[f.key,'合成依据']))})
  await vm.submitEvaluation()
  assert.equal(calls.length,1);assert.equal(vm.error,'请填写评分')
  vm.evaluation.score=8.1
  await vm.submitEvaluation()
  assert.equal(calls.length,2);assert.equal(calls[1].button,'submit');assert.equal(calls[1].input['schedule.submitEvaluation'].expectedRevision,2)
  assert.equal(vm.evaluation.state,'submitted');assert.equal(vm.evaluation.score,8.1)
 })
}

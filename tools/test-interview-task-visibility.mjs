import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {reactive,ref} from 'vue'
const require=createRequire(import.meta.url)
function taskState(client){
 const requests=[]
 const service={button:()=>({query:async input=>{
  requests.push(structuredClone(input))
  if(input['schedule.staffDetail'])return {'schedule.staffDetail':{data:{id:input['schedule.staffDetail'].id}}}
  return {'schedule.tasks':{rows:[],total:0}}
 }})}
 const framework={FormConfig:{fromRows:rows=>rows}}
 const vue={...require('vue'),onMounted:()=>{},onActivated:()=>{},provide:()=>{}}
 const timeFile=client==='qw'?'../src/domain/interviewTime.ts':'../../hr-mobile/src/native/domain/interviewTime.ts'
 const timeSource=fs.readFileSync(new URL(timeFile,import.meta.url),'utf8'),timeModule={}
 new Function('exports',ts.transpileModule(timeSource,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(timeModule)
 const resolve=name=>name==='vue-router'?{useRoute:()=>({query:{}})}:name==='vue'?vue:name==='@vueuse/core'?{useWindowSize:()=>({width:ref(1024)})}:name==='@skzz/components-base'||name==='@native/logic/framework'?framework:name==='@skzz/libs-base'?{useDataService:()=>service,dataset:(response,key)=>response[key]}:name==='@native/services/client'?{useDataService:()=>service}:name.endsWith('/interviewTime')?timeModule:name.endsWith('/evaluationTemplate')?{evaluationForm:()=>({})}:{}
 const file=client==='qw'?'../src/views/interviewers/tasks.vue':'../../hr-mobile/src/native/logic/views/interviewers/tasks.state.js'
 let source=fs.readFileSync(new URL(file,import.meta.url),'utf8')
 if(client==='qw')source=source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]+'\n return {condition,page,conditionFC,load,resetConditions,columns,cell,cellClass,taskButton,needsInvitationConfirmation,openCandidateTask,detailOpen,evaluationOpen}'
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const exports={}
 const setup=new Function('require','exports',code)(resolve,exports)
 return {vm:reactive(client==='qw'?setup:exports.useBusinessState()),requests}
}
for(const client of ['qw','mobile']){
 test(`${client}: task filter includes an initially disabled numeric show-all switch`,()=>{
  const {vm}=taskState(client),fields=vm.conditionFC.flatMap(group=>group.formItems)
  const toggle=fields.find(field=>field.model==='showAll')
  assert.equal(toggle.type,'ZZSwitch');assert.equal(toggle.attrs.label,'显示所有')
  assert.equal(toggle.attrs['active-value'],1);assert.equal(toggle.attrs['inactive-value'],0)
  assert.ok(fields.indexOf(toggle)<4,'mobile switch is visible without expanding filters')
  assert.equal(vm.condition.showAll,undefined)
  const states=fields.find(field=>field.model==='state').options.map(option=>option.value)
  assert.ok(states.includes('cancelled')&&states.includes('replaced'))
  for(const [value,label] of Object.entries({transferred:'已转交',transfer_declined:'拒绝转交申请',addition_declined:'拒绝添加申请'})){
   assert.equal(fields.find(field=>field.model==='state').options.find(option=>option.value===value)?.label,label)
   assert.equal(vm.cell({phase:value},{field:'phase'}),label)
  }
 })
 test(`${client}: toggling show-all preserves other conditions, resets paging, and reset restores defaults`,async()=>{
  const {vm,requests}=taskState(client)
  vm.page.page=4;vm.condition={keyword:'合成候选人',state:'cancelled',roundNo:'2',showAll:1}
  await vm.load(true)
  assert.deepEqual(requests.at(-1)['schedule.tasks'],{keyword:'合成候选人',state:'cancelled',roundNo:'2',showAll:1,page:1,pageSize:20})
  vm.condition.showAll=0;vm.page.page=3;await vm.load(true)
  assert.equal(requests.at(-1)['schedule.tasks'].showAll,0)
  assert.equal(requests.at(-1)['schedule.tasks'].page,1)
  assert.equal(requests.at(-1)['schedule.tasks'].state,'cancelled')
  vm.resetConditions()
  assert.deepEqual(vm.condition,{})
  assert.deepEqual(requests.at(-1)['schedule.tasks'],{page:1,pageSize:20})
 })
}

for(const client of ['qw','mobile'])test(`${client}: meeting arrangement precedes task status and matches appointment labels`,()=>{
 const {vm}=taskState(client),index=vm.columns.findIndex(c=>c.field==='meetingState')
 assert.equal(vm.columns[index].title,'会议安排')
 assert.equal(vm.columns[index+1].field,'phase')
 const column={field:'meetingState'}
 for(const meetingState of ['unprepared','manual_ready','auto_ready','pending','running','blocked','failed','retry_wait','unknown','cancelled']){
  assert.equal(vm.cell({recordKind:'appointment',meetingState,arrangementSubmitted:false},column),'待准备')
 }
 assert.equal(vm.cell({meetingMode:'offline',arrangementSubmitted:true},column),'已安排（线下）')
 assert.equal(vm.cell({meetingMode:'manual',arrangementSubmitted:true},column),'已安排（线上）')
 assert.equal(vm.cell({recordKind:'proposal',meetingState:'unprepared'},column),'待准备')
 assert.equal(vm.cell({},column),'—')
 assert.equal(vm.cell({recordKind:'appointment',meetingState:'auto_ready'},column),'—')
 if(client==='qw'){
  assert.equal(vm.cellClass({arrangementSubmitted:false},column),'task-status--danger')
  assert.equal(vm.cellClass({},column),undefined)
  assert.equal(vm.cellClass({arrangementSubmitted:true},column),'task-status--success')
 }

})

for(const client of ['qw','mobile'])test(`${client}: pending invitations use a red text confirmation entry without changing the detail permission`,()=>{
 const {vm}=taskState(client)
 for(const phase of ['transfer_pending','addition_pending']){
  const row={recordKind:'participant_invitation',phase},button=vm.taskButton(row)
  assert.equal(vm.needsInvitationConfirmation(row),true)
  assert.equal(button.buttonId,'detail');assert.equal(button.label,'去确认')
  assert.equal(button.type,'danger');assert.equal(button.link,true);assert.equal(button.text,true);assert.equal(button.bgColor,'transparent')
 }
 for(const phase of ['transfer_declined','addition_declined','withdrawn','expired']){
  const row={recordKind:'participant_invitation',phase}
  assert.equal(vm.needsInvitationConfirmation(row),false);assert.equal(vm.taskButton(row).label,'任务详情')
 }
 assert.equal(vm.taskButton({recordKind:'proposal',phase:'awaiting_interviewer'}).label,'提供可面试时段')
 assert.equal(vm.taskButton({recordKind:'appointment',phase:'confirmed'}).label,'任务详情')
})

test('PC pending interviews confirmations and timeouts are red in both table and card cells',()=>{
 const {vm}=taskState('qw')
 for(const phase of ['confirmed','awaiting_interviewer','awaiting_candidate','proposed','transfer_pending','addition_pending','candidate_confirmation_timeout','interviewer_confirmation_timeout'])assert.equal(vm.cellClass({phase},{field:'phase'}),'task-status--danger',phase)
 for(const phase of ['awaiting_evaluation','evaluated','transferred','returned_recommend','expired','cancelled'])assert.equal(vm.cellClass({phase},{field:'phase'}),undefined,phase)
 const source=fs.readFileSync(new URL('../src/views/interviewers/tasks.vue',import.meta.url),'utf8')
 assert.ok(source.includes(':class="cellClass(row,column)"'))
 assert.ok(source.includes(':class="cellClass(scope.row,column)"'))
})

for(const client of ['qw','mobile'])test(`${client}: candidate name follows selection progress, interview details and evaluation`,async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-11-30T02:30:00Z'))
 const {vm,requests}=taskState(client)
 const appointment={id:'9007199254740993',recordKind:'appointment',mode:'human',state:'confirmed',phase:'confirmed',startAt:'2026-11-30T03:00:00Z',endAt:'2026-11-30T04:00:00Z'}
 const past={...appointment,startAt:'2026-11-30T01:00:00Z',endAt:'2026-11-30T02:00:00Z'}
 for(const [label,row,evaluate] of [
  ['selection progress',{...past,recordKind:'proposal',state:'awaiting_candidate',phase:'awaiting_candidate'},false],
  ['upcoming interview',appointment,false],
  ['interview in progress',{...appointment,startAt:past.startAt},false],
  ['exactly at the end',{...past,endAt:'2026-11-30T10:30:00+08:00'},true],
  ['elapsed confirmed interview',{...past,endAt:'2026-11-30 02:00:00'},true],
  ['completed early',{...appointment,state:'completed',phase:'awaiting_evaluation'},true],
  ['already evaluated',{...past,state:'completed',phase:'evaluated'},true],
  ['past transferred interview',{...past,phase:'transferred'},false],
  ['past digital interview',{...past,mode:'digital'},false],
  ['past cancelled interview',{...past,state:'cancelled',phase:'cancelled'},false],
  ['unknown end time',{...appointment,endAt:null},false],
 ]){
  await vm.openCandidateTask(row)
  assert.deepEqual(requests.at(-1)['schedule.staffDetail'],{kind:row.recordKind,id:row.id},label)
  assert.equal(vm.evaluationOpen,evaluate,label)
  assert.equal(vm.detailOpen,!evaluate,label)
 }
})

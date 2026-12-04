import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {randomUUID} from 'node:crypto'
import {reactive} from 'vue'
import ts from 'typescript'
const require=createRequire(import.meta.url)
function setup(mobile=false,record={id:'9007199254740993',participantRevision:7}){
 const calls=[],events=[],errors=[]
 let fail=false,queryResponse
 const service={button:button=>({query:async input=>{calls.push({button,input,query:true});if(queryResponse)return queryResponse(input);return {'schedule.participantOptions':{data:{rows:[{id:'11',employeeName:'合成甲'},{id:'12',employeeName:'合成乙'}],hasMore:false}}}},exec:async input=>{calls.push({button,input});if(fail)throw new Error('人员已变化，请刷新');return {ok:true}}})}
 const api={useDataService:()=>service,dataset:(response,key)=>response[key]}
 record=reactive(record)
 const props={record,menu:'interviewTaskList'}
 const file=mobile?'../../hr-mobile/src/native/features/InterviewParticipants.vue':'../src/views/interviewers/InterviewParticipants.vue'
 let source=fs.readFileSync(new URL(file,import.meta.url),'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
 source+='\nreturn {begin,options,send,respond,withdraw,selected,open,issue,busy,requestId,choices,searchOptions,transferTarget,personOptions,optionsBusy,pendingTransfer,canChangeParticipants}'
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const resolve=name=>name==='vue'?require('vue'):name==='@skzz/libs-base'?api:/services\/client/.test(name)?api:name==='element-plus'?{ElMessage:{success:()=>{},error:e=>errors.push(e)}}:name==='vant'?{showToast:()=>{},showFailToast:e=>errors.push(e)}:{}
 const result=new Function('require','exports','defineProps','withDefaults','defineEmits','crypto',code)(resolve,{},()=>props,v=>v,()=>event=>events.push(event),{randomUUID})
 return {vm:reactive(result),calls,events,errors,record,setFail:value=>{fail=value},setQuery:value=>{queryResponse=value}}
}
const settled=()=>new Promise(resolve=>setImmediate(resolve))
for(const mobile of [false,true]){
 const name=mobile?'mobile':'pc'
 test(`${name}: transfer sends one versioned invitation and preserves the idempotency key on failure`,async()=>{
  const {vm,calls,events,errors,setFail}=setup(mobile)
  vm.begin('transfer');await settled();vm.transferTarget='11';assert.deepEqual(vm.selected,['11']);const key=vm.requestId
  setFail(true);await vm.send();assert.equal(vm.open,true);assert.equal(vm.requestId,key);assert.deepEqual(events,[]);assert.match(errors[0],/人员已变化/)
  setFail(false);await vm.send();const writes=calls.filter(x=>!x.query)
  assert.equal(writes.length,2);assert.deepEqual(writes[0],writes[1]);assert.equal(writes[1].button,'transfer')
  assert.deepEqual(writes[1].input['schedule.transferInterview'],{appointmentId:'9007199254740993',expectedParticipantRevision:7,requestId:key,targetInterviewerId:'11'})
  assert.deepEqual(events,['changed']);assert.equal(vm.open,false)
 })
 test(`${name}: batch addition sends all selected people and permits another independently keyed batch`,async()=>{
  const {vm,calls,record}=setup(mobile)
  vm.begin('addInterviewers');await settled();vm.selected=['11','12'];const first=vm.requestId;await vm.send()
  record.participantRevision=8;vm.begin('addInterviewers');await settled();vm.selected=['13'];assert.notEqual(vm.requestId,first);await vm.send()
  const writes=calls.filter(x=>!x.query);assert.equal(writes.length,2)
  assert.deepEqual(writes[0].input['schedule.addInterviewers'].interviewerIds,['11','12'])
  assert.equal(writes[1].input['schedule.addInterviewers'].expectedParticipantRevision,8)
  assert.deepEqual(writes[1].input['schedule.addInterviewers'].interviewerIds,['13'])
 })
 test(`${name}: accepting an invitation uses its own revision rather than the appointment id`,async()=>{
  const {vm,calls,events}=setup(mobile,{id:'42',invitation:{id:'42',revision:3}})
  vm.respond('accept');await settled()
  assert.deepEqual(calls[0],{button:'respondInvitation',input:{'schedule.respondParticipantInvitation':{invitationId:'42',expectedRevision:3,response:'accept'}}})
  assert.deepEqual(events,['changed'])
 })
 test(`${name}: searchable selection keeps selected names across searches and ignores old results`,async()=>{
  const {vm,calls,setQuery}=setup(mobile)
  vm.begin('addInterviewers');await settled();vm.selected=['11']
  const pending=[];setQuery(input=>new Promise(resolve=>pending.push({input,resolve})))
  vm.searchOptions('乙');vm.searchOptions('丙')
  assert.equal(vm.optionsBusy,true);assert.equal(vm.busy,false)
  assert.deepEqual(calls.at(-1).input['schedule.participantOptions'],{appointmentId:'9007199254740993',keyword:'丙',page:1,pageSize:50})
  pending[1].resolve({'schedule.participantOptions':{data:{rows:[{id:'13',employeeName:'合成丙'}]}}});await settled()
  pending[0].resolve({'schedule.participantOptions':{data:{rows:[{id:'12',employeeName:'合成乙'}]}}});await settled()
  assert.deepEqual(vm.personOptions,[{value:'11',label:'合成甲'},{value:'13',label:'合成丙'}]);assert.deepEqual(vm.selected,['11']);assert.equal(vm.optionsBusy,false)
  vm.transferTarget=undefined;assert.deepEqual(vm.selected,[])
 })
 test(`${name}: own pending transfer hides both actions and declining or withdrawal restores them`,()=>{
  const {vm,record}=setup(mobile,{id:'42',myEmployeeId:'11',canChangeParticipants:true,participantInvitations:[]})
  assert.equal(vm.canChangeParticipants,true)
  record.participantInvitations=[{kind:'add',state:'pending',senderId:'11'},{kind:'transfer',state:'pending',senderId:'12'}]
  assert.equal(vm.canChangeParticipants,true)
  record.participantInvitations.push({kind:'transfer',state:'pending',senderId:11})
  assert.equal(vm.pendingTransfer,true);assert.equal(vm.canChangeParticipants,false)
  for(const state of ['declined','withdrawn','expired']){
   record.participantInvitations.at(-1).state=state;assert.equal(vm.canChangeParticipants,true)
  }
  record.readOnly=true;assert.equal(vm.canChangeParticipants,false)
  record.canChangeParticipants=false;assert.equal(vm.canChangeParticipants,false)
 })
 test(`${name}: selecting nobody does not send an invitation`,async()=>{
  const {vm,calls}=setup(mobile);await vm.send();assert.equal(calls.length,0);assert.equal(vm.issue,'请选择面试官')
 })
}

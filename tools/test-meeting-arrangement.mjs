import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {effectScope,nextTick,reactive} from 'vue'
const require=createRequire(import.meta.url),read=file=>fs.readFileSync(new URL(file,import.meta.url),'utf8')
function load(source,resolve,args={}){const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,mod={exports:{}};return new Function('require','exports','module',...Object.keys(args),code)(resolve,mod.exports,mod,...Object.values(args))??mod.exports}
function state(client,kind,appointment={}){
 const calls=[],messages=[],props=reactive({appointment:{id:'9007199254740993',revision:7,state:'confirmed',mode:'human',...appointment}})
 const service={button:button=>({query:async input=>{calls.push({button,input});return {'company.detail':{data:{id:'1',status:'published',name:'合成公司',content:'合成介绍',addresses:['旧地址甲','旧地址乙']}}}},exec:async input=>{calls.push({button,input});return {}}})}
 const resolve=name=>name==='vue'?{...require('vue'),onBeforeUnmount(){},onMounted(){},onActivated(){},provide(){}}:name==='@skzz/libs-base'?{dataset:(r,k)=>r[k],useMenuStore:()=>({buttons:{appointmentList:['meeting','autoMeeting','confirmMeetingSend'].map(buttonId=>({buttonId}))}}),useDataService:()=>service}:name==='@native/services/client'?{useDataService:()=>service}:name==='element-plus'||name==='@native/ui/feedback'?{ElMessage:{success:m=>messages.push(m),error:m=>messages.push(m)}}:{}
 const file=kind==='meeting'?(client==='pc'?'../src/views/recruitment/MeetingPanel.vue':'../../hr-mobile/src/native/logic/views/recruitment/MeetingPanel.state.js'):(client==='pc'?'../src/views/settings/company/index.vue':'../../hr-mobile/src/native/logic/views/settings/company/index.state.js')
 let source=read(file)
 if(client==='pc')source=source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]+(kind==='meeting'?'\nreturn {arrangementType,address,saveOffline,busy,error,copies,preview,copiesChanged,confirmSend}':'\nreturn {form,edit,save}')
 const scope=effectScope(),vm=scope.run(()=>reactive(client==='pc'?load(source,resolve,{defineProps:()=>props,defineEmits:()=>()=>{},defineOptions(){}}):load(source,resolve).useBusinessState(props)))
 return {vm,calls,messages,props,stop:()=>scope.stop()}
}
for(const client of ['pc','mobile']){
 test(`${client}: default address can be edited and dispatch occurs only on confirmation`,async()=>{
  const view=state(client,'meeting',{companyAddresses:['地址甲','地址乙']})
  try{assert.equal(view.vm.address,'地址甲');assert.equal(view.calls.length,0);view.vm.arrangementType='offline';view.vm.address=' 编辑后的会议室 ';await view.vm.saveOffline();assert.equal(view.calls.length,1);assert.equal(view.calls[0].button,'meeting');const sent=view.calls[0].input['recruitment.meeting'];assert.match(sent.requestId,/^[0-9a-f-]{36}$/);assert.deepEqual(sent.ccEmployeeIds,[]);const {requestId,ccEmployeeIds,...arrangement}=sent;assert.deepEqual(arrangement,{id:'9007199254740993',expectedRevision:7,meetingMode:'offline',meetingAddress:'编辑后的会议室',verified:true});view.props.appointment={id:'2',revision:1,meetingMode:'offline',meetingAddress:'已确认的旧地址',companyAddresses:['新的默认地址']};await nextTick();assert.equal(view.vm.address,'已确认的旧地址');assert.equal(view.vm.arrangementType,'offline')}finally{view.stop()}
 })
 test(`${client}: copying a published company preserves the address list and saves edited order in a new draft`,async()=>{
  const view=state(client,'company')
  try{await view.vm.edit({id:'1',status:'published'});assert.equal(view.vm.form.id,undefined);assert.deepEqual(view.vm.form.addresses,['旧地址甲','旧地址乙']);view.vm.form.addresses[0]='新的默认地址';await view.vm.save();const save=view.calls.find(call=>call.button==='save').input['company.save'];assert.deepEqual(save.addresses,['新的默认地址','旧地址乙']);assert.equal(save.id,undefined)}finally{view.stop()}
 })
}

for(const client of ['pc','mobile']){
 test(`${client}: changing copies keeps the preview mounted and prevents sending its outdated recipients`,async()=>{
  const view=state(client,'meeting')
  try{
   view.vm.preview={id:'preview',sendState:'awaiting_confirmation',content:{copies:[{employeeName:'旧接收人'}]}}
   view.vm.copies=['new-recipient'];view.vm.copiesChanged()
   assert.equal(view.vm.preview.id,'preview');assert.equal(view.vm.preview.stale,true)
   assert.deepEqual(view.vm.copies,['new-recipient']);await view.vm.confirmSend();assert.equal(view.calls.length,0)
   view.vm.preview={id:'submitted',sendState:'submitted'};view.vm.copiesChanged()
   assert.equal(view.vm.preview.stale,undefined);assert.equal(view.vm.preview.sendState,'submitted')
  }finally{view.stop()}
 })
}

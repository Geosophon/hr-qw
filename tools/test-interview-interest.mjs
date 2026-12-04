import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {effectScope,nextTick,reactive,ref} from 'vue'
import {createSSRApp,defineComponent,h} from 'vue'
import {parse,compileScript} from 'vue/compiler-sfc'
import {renderToString} from 'vue/server-renderer'
const require=createRequire(import.meta.url)
const read=file=>fs.readFileSync(new URL(file,import.meta.url),'utf8')
function load(source,resolve=require,args={}){
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}}
 const value=new Function('require','exports','module',...Object.keys(args),code)(resolve,mod.exports,mod,...Object.values(args))
 return value??mod.exports
}
for(const [client,file] of [['pc','../src/views/interviewers/InterestPicker.vue'],['mobile','../../hr-mobile/src/native/features/InterestPicker.vue']]){
 test(`${client}: wish popup renders current job names and codes, with an explicit unconfigured state`,async()=>{
  const {descriptor}=parse(read(file),{filename:file})
  const script=compileScript(descriptor,{id:'wish-picker',inlineTemplate:true})
  const slots=defineComponent({setup:(_,context)=>()=>h('section',Object.values(context.slots).map(slot=>slot()))})
  const picker=load(script.content,name=>name.endsWith('.vue')?{default:slots}:require(name)).default
  async function render(people){
   const app=createSSRApp(picker,{open:true,choose:false,people})
   for(const name of ['el-dialog','el-empty','el-button','van-empty','van-cell','van-button'])app.component(name,slots)
   return renderToString(app)
  }
  const person={employeeId:'21',employeeName:'合成面试官',categoryNames:'旧职位分类',jobNames:'研发工程师（DEV-001）、产品经理（PM-001）'}
  const html=await render([person])
  assert.match(html,/可面试职位：研发工程师（DEV-001）、产品经理（PM-001）/)
  assert.doesNotMatch(html,/旧职位分类/)
  const changed=await render([{...person,jobNames:'测试工程师（QA-001）'}])
  assert.match(changed,/测试工程师（QA-001）/)
  assert.doesNotMatch(changed,/DEV-001/)
  assert.match(await render([{...person,jobNames:''}]),/可面试职位：未配置/)
  assert.match(await render([{...person,jobNames:'<b>职位</b>',unavailableReason:'未配置该职位的面试范围'}]),/&lt;b&gt;职位&lt;\/b&gt;/)
 })
}
for(const [client,file] of [['pc','../src/domain/scheduleEntry.ts'],['mobile','../../hr-mobile/src/native/domain/scheduleEntry.ts']]){
 const api=load(read(file))
 test(`${client}: schedule intent only carries valid IDs and is consumed without dropping unrelated query`,()=>{
  assert.deepEqual(api.scheduleEntry({action:'create',applicationRecordId:'9007199254740993',interviewerEmployeeId:'21',roundNo:99}),{applicationRecordId:'9007199254740993',interviewerEmployeeId:'21'})
  for(const query of [{},{action:'create'},{action:'create',applicationRecordId:['1','2']},{action:'create',applicationRecordId:'0'},{action:'create',applicationRecordId:'1',interviewerEmployeeId:['2']},{action:'create',applicationRecordId:'<script>'}])assert.equal(api.scheduleEntry(query),null)
  assert.deepEqual(api.consumedScheduleQuery({action:'create',applicationRecordId:'1',interviewerEmployeeId:'2',showAll:1}),{showAll:1})
 })
}
function planner(client,props,people=[]){
 const calls=[]
 let pending,entryPending
 const service={button:button=>({query:async input=>{
  calls.push({button,input})
  if(input['schedule.entryContext']){
   const result={'schedule.entryContext':{data:{id:input['schedule.entryContext'].applicationRecordId,revision:4,nextRoundNo:1,interestPeople:people,ignoreInterests:true}}}
   return entryPending?entryPending(result):result
  }
  if(input['schedule.preview']){
   const result={'schedule.preview':{data:{applicationRevision:4,total:1,profiles:[{id:'31',employeeName:'意向面试官',revision:2},{id:'32',employeeName:'其他面试官',revision:1}],recommendedInterviewerId:'32',slots:[]}}}
   if(pending)return pending(result)
   return result
  }
  if(input['schedule.applications'])return {'schedule.applications':{data:{rows:[],total:0}}}
  throw Error('Unexpected request '+JSON.stringify(input))
 },exec:async()=>assert.fail('Initialization must never create an appointment')})}
 const ranges=load(read('../src/views/interviewers/schedulingRange.ts'))
 const vue={...require('vue'),onBeforeUnmount:()=>{}}
 const resolve=name=>name==='vue'?vue:name==='@vueuse/core'?{useWindowSize:()=>({width:ref(1024)})}:name==='@skzz/libs-base'?{dataset:(r,key)=>r[key],useDataService:()=>service}:name==='@native/services/client'?{useDataService:()=>service}:name.endsWith('schedulingRange')?ranges:name==='element-plus'||name==='@native/ui/feedback'?{ElMessage:{success(){},error(){}}}:{}
 let source=read(client==='pc'?'../src/views/interviewers/SchedulingPanel.vue':'../../hr-mobile/src/native/logic/views/interviewers/SchedulingPanel.state.js')
 if(client==='pc')source=source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]+'\nreturn {open,applicationId,chosen,mode,picker,interviewerId,preview,range,durationMinutes,match,select,canOffer,interestOpen,interestLoading,ignoreInterests,interestPeople,chooseInterested,dialog,error}'
 const scope=effectScope()
 const vm=scope.run(()=>reactive(client==='pc'?load(source,resolve,{defineProps:()=>props,defineEmits:()=>()=>{}}):load(source,resolve).useBusinessState(props)))
 return {vm,calls,stop:()=>scope.stop(),defer:handler=>pending=handler,deferEntry:handler=>entryPending=handler}
}
for(const client of ['pc','mobile']){
 test(`${client}: selecting a resume with wishes opens the picker and selecting a person uses human mode`,async()=>{
  const person={employeeId:'21',employeeName:'刘辉',interviewerId:'31',canSelect:true}
  const state=planner(client,{open:false},[person])
  try{
   await state.vm.open();await state.vm.select({id:'100',candidateName:'刘超'})
   assert.equal(state.vm.interestOpen,true);assert.equal(state.vm.canOffer,false)
   assert.deepEqual(state.vm.interestPeople,[person]);assert.equal(state.calls.at(-1).button,'plan')
   state.vm.chooseInterested(person);assert.equal(state.vm.mode,'human');assert.equal(state.vm.interestOpen,false);assert.equal(state.vm.interviewerId,'31')
   await state.vm.match();assert.equal(state.calls.at(-1).input['schedule.preview'].interviewerId,'31');assert.equal(state.calls.at(-1).input['schedule.preview'].ignoreInterests,false)
  }finally{state.stop()}
 })
 test(`${client}: ignoring wishes uses ordinary matching, and an empty list never opens a prompt`,async()=>{
  for(const people of [[],[{employeeId:'21',employeeName:'刘辉',interviewerId:'31',canSelect:true}]]){
   const state=planner(client,{open:false},people)
   try{
    await state.vm.open();await state.vm.select({id:'100'})
    assert.equal(state.vm.interestOpen,people.length>0)
    if(people.length)state.vm.chooseInterested()
    assert.equal(state.vm.mode,'digital');assert.equal(state.vm.interviewerId,'');assert.equal(state.vm.ignoreInterests,true)
    state.vm.mode='human';await state.vm.match()
    assert.equal(state.calls.at(-1).input['schedule.preview'].ignoreInterests,true);assert.equal(state.vm.interviewerId,'32')
   }finally{state.stop()}
  }
 })
 test(`${client}: late wish lists cannot reopen a closed planner or replace the next resume`,async()=>{
  const state=planner(client,{open:false},[{employeeId:'21',interviewerId:'31',canSelect:true}])
  try{
   await state.vm.open();const releases=[];state.deferEntry(result=>new Promise(resolve=>releases.push(()=>resolve(result))))
   const old=state.vm.select({id:'100'}),fresh=state.vm.select({id:'200'})
   releases[1]();await fresh;releases[0]();await old
   assert.equal(state.vm.applicationId,'200');assert.equal(state.vm.chosen.id,'200');assert.equal(state.vm.interestOpen,true)
   state.vm.chooseInterested();const closing=state.vm.select({id:'300'});state.vm.dialog=false;await nextTick();releases[2]();await closing
   assert.equal(state.vm.interestOpen,false);assert.equal(state.vm.interestLoading,false)
  }finally{state.stop()}
 })
 test(`${client}: intent prefill bypasses candidate picker, uses human mode, preserves selected person through range edits`,async()=>{
  const state=planner(client,{open:false,entryContext:{id:'9007199254740993',revision:4,candidateName:'合成候选人',title:'合成岗位',nextRoundNo:3,interviewerId:'31',employeeName:'意向面试官'}})
  const {vm,calls}=state
  try{
   await vm.open();await nextTick()
   assert.equal(vm.applicationId,'9007199254740993');assert.equal(vm.chosen.nextRoundNo,3);assert.equal(vm.mode,'human');assert.equal(vm.picker,false);assert.equal(vm.interviewerId,'31');assert.equal(vm.canOffer,false);assert.equal(calls.length,0)
   vm.range=[new Date('2030-10-28T01:00:00Z'),new Date('2030-10-28T04:00:00Z')];vm.durationMinutes=45;await nextTick()
   assert.equal(vm.interviewerId,'31');await vm.match();assert.equal(calls.at(-1).input['schedule.preview'].interviewerId,'31');assert.equal(vm.interviewerId,'31')
   vm.range=[new Date('2030-10-29T01:00:00Z'),new Date('2030-10-29T04:00:00Z')];await nextTick();assert.equal(vm.preview,undefined);assert.equal(vm.interviewerId,'31');assert.equal(vm.canOffer,false)
   await vm.match();assert.equal(calls.at(-1).input['schedule.preview'].interviewerId,'31')
   await vm.select({id:'200',nextRoundNo:1});assert.equal(vm.interviewerId,'');assert.equal(vm.preview,undefined)
  }finally{state.stop()}
 })
 test(`${client}: no-wish shortcut starts human matching while ordinary new retains existing digital default`,async()=>{
  for(const entryContext of [undefined,{id:'100',revision:1,nextRoundNo:1}]){
   const state=planner(client,{open:false,entryContext})
   try{await state.vm.open();assert.equal(state.vm.mode,entryContext?'human':'digital');assert.equal(state.vm.picker,!entryContext);assert.equal(state.vm.interviewerId,'')}finally{state.stop()}
  }
 })
 test(`${client}: ignoring wishes invalidates an earlier automatic match response`,async()=>{
  const state=planner(client,{open:false,entryContext:{id:'100',revision:1,nextRoundNo:1,ignoreInterests:false}})
  try{
   await state.vm.open();let release;state.defer(result=>new Promise(resolve=>{release=()=>resolve(result)}))
   const pending=state.vm.match();await Promise.resolve();state.vm.chooseInterested();release();await pending
   assert.equal(state.vm.preview,undefined);assert.equal(state.vm.interviewerId,'');assert.equal(state.vm.ignoreInterests,true)
  }finally{state.stop()}
 })
 test(`${client}: late matching response cannot overwrite a newer person selection`,async()=>{
  const state=planner(client,{open:false,entryContext:{id:'100',revision:1,nextRoundNo:1,interviewerId:'31'}})
  try{
   await state.vm.open();let release;state.defer(result=>new Promise(resolve=>{release=()=>resolve(result)}))
   const pending=state.vm.match();await Promise.resolve();state.vm.interviewerId='32';release();await pending
   assert.equal(state.vm.preview,undefined);assert.equal(state.vm.interviewerId,'32')
  }finally{state.stop()}
 })
}

function resumePool(client,current){
 const actions=[],errors=[]
 const service={button:button=>({query:async input=>input['interviewInterest.detail']?{'interviewInterest.detail':{data:current}}:{},exec:async()=>{actions.push(button);return {['interviewInterest.'+button]:{data:{interested:button==='express'}}}}})}
 const resolve=name=>name==='vue'?{...require('vue'),onMounted(){},onActivated(){}}:name==='@skzz/libs-base'?{dataset:(r,key)=>r[key],resolveDataset:()=>({}),Constant:{RequireAllConfig:1},useDataService:()=>service}:name.endsWith('/services/client')?{useDataService:()=>service}:name==='@skzz/components-base'?{FormConfig:{fromRows:()=>[]}}:name==='element-plus'||name.endsWith('/ui/feedback')?{ElMessage:{success(){},error:message=>errors.push(message)}}:{}
 const file=client==='pc'?'../src/views/interviewers/ResumePool.vue':'../../hr-mobile/src/native/pages/ResumePool.vue'
 const source=read(file).match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]+'\nreturn {ops,record,change}'
 return {vm:reactive(load(source,resolve)),actions,errors}
}
for(const client of ['pc','mobile']){
 test(`${client}: reserve resume supports expressing and withdrawing wishes in the list and detail`,async()=>{
  const current={id:'100',screeningEventId:'90',state:'decision_pending',interested:false,canExpress:true,stageLabel:'储备（待HR决定）'}
  const {vm,actions,errors}=resumePool(client,current),button=id=>({buttonId:id})
  assert.equal(vm.ops.filter(button('express'),current),true)
  assert.equal(vm.ops.filter(button('withdraw'),current),false)
  await vm.change(current)
  assert.deepEqual(actions,['express']);assert.deepEqual(errors,[])
  vm.record={...current,interested:true}
  assert.equal(vm.ops.filter(button('express'),vm.record),false)
  assert.equal(vm.ops.filter(button('withdraw'),vm.record),true)
  await vm.change(vm.record)
  assert.deepEqual(actions,['express','withdraw']);assert.equal(vm.record.interested,false)
  await vm.change(vm.record)
  assert.deepEqual(actions,['express','withdraw','express']);assert.equal(vm.record.interested,true)
 })
 test(`${client}: paused resume keeps detail and withdrawal but prevents a new wish even from stale actions`,async()=>{
  const current={id:'100',state:'decision_pending',interested:false,canExpress:false,stageLabel:'待录用确认'}
  const {vm,actions,errors}=resumePool(client,current),button=id=>({buttonId:id})
  assert.equal(vm.ops.filter(button('detail'),current),true)
  assert.equal(vm.ops.filter(button('express'),current),false)
  assert.equal(vm.ops.filter(button('withdraw'),current),false)
  assert.equal(vm.ops.filter(button('withdraw'),{...current,interested:true}),true)
  assert.equal(vm.ops.filter(button('express'),{...current,canExpress:true}),true)
  await vm.change(current)
  assert.deepEqual(actions,[]);assert.match(errors[0],/暂停新增/)
  current.interested=true
  await vm.change(current)
  assert.deepEqual(actions,['withdraw'])
 })
}

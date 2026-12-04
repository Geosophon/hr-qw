import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {effectScope,nextTick,reactive,ref} from 'vue'
const require=createRequire(import.meta.url)
const read=file=>fs.readFileSync(new URL(file,import.meta.url),'utf8')
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
function planner(client){
 const prefix=client==='pc'?'../src/views/interviewers/':'../../hr-mobile/src/native/logic/views/interviewers/'
 const helpers={exports:{}}
 new Function('exports',compile(read(prefix+'schedulingRange.ts')))(helpers.exports)
 const service={button:()=>({query:async()=>({'recruitment.appointmentDetail':{data:{applicationRevision:1}}})})}
 const resolve=name=>name==='./schedulingRange'?helpers.exports:name==='vue'?{...require('vue'),onBeforeUnmount(){}}:name==='@vueuse/core'?{useWindowSize:()=>({width:ref(1024)})}:name==='@skzz/libs-base'?{dataset:(r,key)=>r[key],useDataService:()=>service}:name==='@native/services/client'?{useDataService:()=>service}:{}
 let source=read(prefix+(client==='pc'?'SchedulingPanel.vue':'SchedulingPanel.state.js'))
 if(client==='pc')source=source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]+'\nreturn {timeSource,manualSlots,durationMinutes,range,error,addManualSlot,open,preview}'
 const props={open:false,appointment:{id:'synthetic-interview',applicationRecordId:'synthetic-application',mode:'human'}}
 const mod={exports:{}},scope=effectScope()
 const vm=scope.run(()=>reactive(client==='pc'?new Function('require','exports','module','defineProps','defineEmits',compile(source))(resolve,mod.exports,mod,()=>props,()=>()=>{}):(new Function('require','exports','module',compile(source))(resolve,mod.exports,mod),mod.exports.useBusinessState(props))))
 return {vm,stop:()=>scope.stop()}
}
const availability={windows:Array.from({length:7},(_,i)=>({weekday:i+1,start:'09:00',end:'12:00'})).concat(Array.from({length:7},(_,i)=>({weekday:i+1,start:'14:00',end:'18:00'}))),exceptions:[]}
function configure(vm,start='2026-11-05T10:00:00+08:00',settings=availability,duration=45){
 vm.range=[new Date(start),new Date(+new Date(start)+7*86400000)]
 vm.durationMinutes=duration
 vm.preview={interviewerAvailability:settings}
}
async function switchTo(vm,source){vm.timeSource=source;await nextTick()}
for(const client of ['pc','mobile']){
 test(`${client}: manual defaults alternate configured half-days and preserve edited values on re-entry`,async()=>{
  const {vm,stop}=planner(client)
  try{
   configure(vm)
   await switchTo(vm,'manual')
   assert.deepEqual(vm.manualSlots.map(row=>row.start.toISOString()),['2026-11-05T02:00:00.000Z','2026-11-05T06:00:00.000Z','2026-11-06T01:00:00.000Z'])
   assert.equal(new Set(vm.manualSlots.map(row=>row.key)).size,3)
   vm.manualSlots[0].start=new Date('2026-11-07T20:00:00+08:00')
   vm.manualSlots.splice(1,1)
   const edited=vm.manualSlots
   await switchTo(vm,'matched');await switchTo(vm,'manual')
   assert.equal(vm.manualSlots,edited)
   vm.addManualSlot()
   assert.equal(vm.manualSlots[2].start.toISOString(),'2026-11-06T06:00:00.000Z')
   assert.equal(vm.manualSlots[0].start.toISOString(),'2026-11-07T12:00:00.000Z')
  }finally{stop()}
 })
 test(`${client}: additions use the full duration and skip unavailable half-days and dates`,async()=>{
  const {vm,stop}=planner(client)
  try{
   const settings={windows:[{weekday:4,start:'15:00',end:'15:30'},{weekday:5,start:'10:00',end:'11:00'}],exceptions:[{date:'2026-11-06',start:'10:00',end:'11:00',available:false},{date:'2026-11-07',start:'16:00',end:'18:00',available:true}]}
   configure(vm,'2026-11-05T10:00:00+08:00',settings)
   vm.manualSlots=[{key:1,start:new Date('2026-11-05T10:00:00+08:00')}]
   vm.addManualSlot()
   assert.equal(vm.manualSlots[1].start.toISOString(),'2026-11-07T08:00:00.000Z')
   vm.manualSlots[1].start=null
   vm.addManualSlot();assert.equal(vm.manualSlots[2].start.toISOString(),'2026-11-07T08:00:00.000Z')
   vm.manualSlots.splice(1)
   vm.manualSlots[0].start=new Date('2026-11-06T20:00:00+08:00')
   vm.addManualSlot();assert.equal(vm.manualSlots[1].start.toISOString(),'2026-11-07T08:00:00.000Z')
  }finally{stop()}
 })
 test(`${client}: missing settings leave an editable row instead of inventing availability`,async()=>{
  const {vm,stop}=planner(client)
  try{
   configure(vm,'2026-11-05T10:00:00+08:00',undefined)
   vm.preview=undefined
   await switchTo(vm,'manual')
   assert.equal(vm.manualSlots.length,1);assert.equal(vm.manualSlots[0].start,null);assert.match(vm.error,/手动填写/)
   vm.manualSlots[0].start=new Date('2026-11-06T20:00:00+08:00')
   await switchTo(vm,'matched');await switchTo(vm,'manual')
   assert.equal(vm.manualSlots[0].start.toISOString(),'2026-11-06T12:00:00.000Z')
   vm.addManualSlot();assert.equal(vm.manualSlots[1].start,null)
  }finally{stop()}
 })
 test(`${client}: clearing and reopening regenerate defaults only from the current settings`,async()=>{
  const {vm,stop}=planner(client)
  try{
   configure(vm)
   await switchTo(vm,'manual')
   const oldKeys=vm.manualSlots.map(row=>row.key)
   vm.manualSlots.splice(0)
   await switchTo(vm,'matched');await switchTo(vm,'manual')
   assert.equal(vm.manualSlots.length,3)
   assert.ok(vm.manualSlots.every(row=>!oldKeys.includes(row.key)))
   await vm.open();await nextTick()
   assert.equal(vm.timeSource,'matched');assert.equal(vm.manualSlots.length,0)
   configure(vm,'2026-12-31T23:45:00+08:00')
   await switchTo(vm,'manual')
   assert.equal(vm.manualSlots[0].start.toISOString(),'2027-01-01T01:00:00.000Z')
  }finally{stop()}
 })
 test(`${client}: invalid initialization reports an error without partial defaults and allows retry`,async()=>{
  const {vm,stop}=planner(client)
  try{
   configure(vm,'2026-11-05T10:00:00+08:00',availability,0)
   await switchTo(vm,'manual')
   assert.equal(vm.manualSlots.length,0);assert.match(vm.error,/整数分钟/)
   configure(vm);vm.range=[new Date('invalid'),new Date()]
   await switchTo(vm,'matched');await switchTo(vm,'manual')
   assert.equal(vm.manualSlots.length,0);assert.match(vm.error,/开始时间/)
   configure(vm)
   await switchTo(vm,'matched');await switchTo(vm,'manual')
   assert.equal(vm.manualSlots.length,3);assert.equal(vm.error,'')
  }finally{stop()}
 })
}

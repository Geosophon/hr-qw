import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {reactive} from 'vue'
const require=createRequire(import.meta.url)
function load(file,resolve=require){const source=fs.readFileSync(new URL(file,import.meta.url),'utf8'),mod={exports:{}};new Function('require','exports','module',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(resolve,mod.exports,mod);return mod.exports}
const web=load('../src/views/interviewers/interviewTimeChoices.ts'),mobile=load('../../hr-mobile/src/native/domain/interviewTimeChoices.ts')
const webScheduling=load('../src/views/interviewers/schedulingRange.ts'),mobileScheduling=load('../../hr-mobile/src/native/logic/views/interviewers/schedulingRange.ts')
const availability={windows:Array.from({length:7},(_,i)=>({weekday:i+1,start:'09:00',end:'18:00'})),exceptions:[]}
const range=(startAt,endAt)=>({startAt,endAt})
const ranges=[range('2026-10-26T09:00:00+08:00','2026-10-26T18:00:00+08:00'),range('2026-10-27T09:00:00+08:00','2026-10-27T18:00:00+08:00')]
for(const [name,api] of [['web',web],['mobile',mobile]]){
 test(`${name}: preselects three distinct Beijing half-days and can add a fourth`,()=>{
  const choices=api.initialTimeChoices(ranges,30)
  assert.deepEqual(choices.map(choice=>api.timePeriodLabel(choice.start)),['2026-10-26 周一 上午','2026-10-26 周一 下午','2026-10-27 周二 上午'])
  assert.deepEqual(choices.map(choice=>choice.start.toISOString()),['2026-10-26T01:00:00.000Z','2026-10-26T04:00:00.000Z','2026-10-27T01:00:00.000Z'])
  const fourth=api.nextTimeChoice(ranges,30,choices);assert.equal(api.timePeriodLabel(fourth.start),'2026-10-27 周二 下午')
  assert.equal(api.nextTimeChoice(ranges,30,[...choices,fourth]),undefined)
 })
 test(`${name}: fewer half-days never create duplicate or unavailable slots`,()=>{
  for(const count of [0,1,2]){
   const available=ranges.slice(0,count===0?0:1).map(item=>({...item,endAt:count===1?'2026-10-26T11:00:00+08:00':item.endAt}))
   assert.equal(api.initialTimeChoices(available,30).length,count)
  }
  const gaps=[range('2026-10-26T09:00:00+08:00','2026-10-26T09:10:00+08:00'),range('2026-10-26T10:00:00+08:00','2026-10-26T11:00:00+08:00')]
  const choices=api.initialTimeChoices(gaps,30);assert.equal(choices.length,1);assert.equal(choices[0].rangeIndex,1);assert.equal(choices[0].duration,30)
  assert.equal(api.initialTimeChoices([range('bad','bad')]).length,0)
 })
 test(`${name}: preserves candidate confirmation including a slot across noon`,()=>{
  const initial=range('2026-10-26T11:45:00+08:00','2026-10-26T12:15:00+08:00')
  const choices=api.initialTimeChoices(ranges,30,false,initial)
  assert.equal(choices[0].start.toISOString(),'2026-10-26T03:45:00.000Z');assert.equal(choices[0].duration,30)
  assert.equal(choices[1].start.toISOString(),'2026-10-26T04:15:00.000Z')
  assert.equal(api.initialTimeChoices(ranges,30,true,initial).length,1)
  assert.equal(api.initialTimeChoices(ranges,30,true,range('2020-01-01','2020-01-02'))[0].start.toISOString(),'2026-10-26T01:00:00.000Z')
 })
 test(`${name}: rounds to valid minutes and splits at Beijing noon and midnight`,()=>{
  const choices=api.initialTimeChoices([range('2026-10-26T11:59:30+08:00','2026-10-27T00:20:00+08:00')],30)
  assert.deepEqual(choices.map(choice=>api.timePeriodLabel(choice.start)),['2026-10-26 周一 下午','2026-10-27 周二 上午'])
  assert.equal(choices[1].duration,20)
  assert.equal(api.timePeriodLabel('2026-10-26T04:00:00Z'),'2026-10-26 周一 下午')
 })
}
const {useBusinessState}=load('../../hr-mobile/src/native/logic/views/interviewers/InterviewTimeSelector.state.js',name=>name==='@native/domain/interviewTimeChoices'?mobile:name==='./schedulingRange'?mobileScheduling:require(name))
test('duration changes keep the start and extend the displayed end and submitted selection',()=>{
 const vm=reactive(useBusinessState({ranges,defaultDuration:30})),choice=vm.choices[0],start=choice.start.getTime()
 assert.match(vm.endAt(choice),/9:30|09:30/)
 choice.duration=60
 assert.equal(choice.start.getTime(),start);assert.match(vm.endAt(choice),/10:00/)
 assert.equal(vm.validate()[0].durationMinutes,60)
 vm.add();assert.equal(vm.choices.length,4);assert.equal(vm.canAdd,false)
 vm.choices.splice(1,1);assert.equal(vm.canAdd,true);vm.add();assert.equal(vm.choices.length,4)
})
test('validation rejects repeated half-days, overlapping extensions, invalid dates and end outside availability',()=>{
 const vm=reactive(useBusinessState({ranges,defaultDuration:30})),choice=vm.choices[0]
 choice.duration=240;assert.equal(vm.validate(),null);assert.match(vm.error,/重叠/)
 choice.duration=600;assert.equal(vm.validate(),null);assert.match(vm.error,/空闲范围/)
 choice.duration=30;vm.choices[1].start=new Date('2026-10-26T10:00:00+08:00');assert.equal(vm.validate(),null);assert.match(vm.error,/不同日期/)
 choice.start=new Date('invalid');assert.equal(vm.validate(),null);assert.match(vm.error,/请选择开始时间/)
})

const selectedLabel=(vm,choice)=>vm.slotOptions(choice).find(option=>option.value===vm.timeSlotValue(choice)).label
test('one duration controls all rows, visible intervals and new rows without moving starts',()=>{
 const vm=reactive(useBusinessState({ranges,defaultDuration:30})),start=vm.choices[0].start.getTime()
 assert.equal(selectedLabel(vm,vm.choices[0]),'2026-10-26 周一 上午 · 09:00 — 09:30')
 vm.durationMinutes=45
 assert.ok(vm.choices.every(choice=>choice.duration===45))
 assert.ok(vm.validate().every(choice=>choice.durationMinutes===45))
 assert.equal(selectedLabel(vm,vm.choices[0]),'2026-10-26 周一 上午 · 09:00 — 09:45')
 vm.add();assert.equal(vm.choices.length,4);assert.equal(vm.choices[3].duration,45)
 assert.equal(vm.choices[0].start.getTime(),start)
 vm.durationMinutes=500;assert.equal(vm.validate(),null)
})
test('existing candidate confirmation across noon remains displayed and selectable',()=>{
 const initial=range('2026-10-26T11:45:00+08:00','2026-10-26T12:15:00+08:00')
 const vm=reactive(useBusinessState({ranges,defaultDuration:30,initialSlot:initial}))
 assert.equal(selectedLabel(vm,vm.choices[0]),'2026-10-26 周一 上午 · 11:45 — 12:15')
 for(const api of [web,mobile])assert.equal(api.timeChoiceLabel(initial.startAt,30),'11:45 — 12:15')
})

for(const [name,api] of [['web',web],['mobile',mobile]]){
 test(`${name}: all dates and half-days are listed, with occupied periods disabled`,()=>{
  const choices=api.initialTimeChoices(ranges,30),options=api.timeRangeOptions(ranges,30,choices,choices[0])
  assert.equal(options.length,4)
  assert.equal(options[0].disabled,false)
  assert.equal(options[1].disabled,true)
  assert.equal(options[2].disabled,true)
  assert.equal(options[3].disabled,false)
  assert.match(options[3].label,/2026-10-27 周二 下午/)
  const sameRange=api.timeRangeOptions([ranges[0]],30,[],{rangeIndex:0,start:new Date(ranges[0].startAt),duration:30})
  assert.equal(sameRange.length,2);assert.notEqual(sameRange[0].value,sameRange[1].value)
 })
 test(`${name}: duration-spaced choices exclude incomplete tails and overlapping times`,()=>{
  const available=[range('2026-10-26T10:15:00+08:00','2026-10-26T12:00:00+08:00')],choices=api.initialTimeChoices(available,30)
  const options=api.timeStartOptions(available,30,choices,choices[0])
  assert.equal(options[0].label,'10:15 — 10:45')
  assert.equal(options[1].label,'10:45 — 11:15')
  assert.equal(options.at(-1).label,'11:15 — 11:45')
  assert.ok(options.every(option=>option.value+30*60000<=new Date(available[0].endAt).getTime()))
  const short=api.timeRangeOptions(available,120,choices,choices[0]);assert.equal(short[0].disabled,true)
 })
}
test('a single selection changes both day and actual interval, retaining three rows',()=>{
 const vm=reactive(useBusinessState({ranges,defaultDuration:30})),choice=vm.choices[0]
 const target=vm.slotOptions(choice).find(option=>option.label==='2026-10-27 周二 下午 · 14:00 — 14:30')
 assert.ok(target)
 vm.changeSlot(choice,target.value)
 assert.equal(vm.validate()[0].startAt,'2026-10-27T06:00:00.000Z')
 assert.equal(vm.choices.length,3)
 assert.ok(!vm.slotOptions(choice).some(option=>option.label.startsWith('2026-10-26 周一 下午')))
 vm.changeSlot(choice,'not-an-option')
 assert.equal(vm.validate()[0].startAt,'2026-10-27T06:00:00.000Z')
})

for(const [name,api] of [['web',web],['mobile',mobile]]){
 test(`${name}: sixty-minute candidates are contiguous hourly slots across noon without a minute staircase`,()=>{
  const available=[range('2026-10-26T10:15:00+08:00','2026-10-26T14:00:00+08:00')]
  const choices=api.initialTimeChoices(available,60,true),options=api.timeSlotOptions(available,60,choices,choices[0])
  assert.deepEqual(options.map(item=>item.label),['2026-10-26 周一 上午 · 10:15 — 11:15','2026-10-26 周一 上午 · 11:15 — 12:15','2026-10-26 周一 下午 · 12:15 — 13:15'])
  assert.ok(options.every((item,i)=>!i||item.start-options[i-1].start===60*60000))
 })
 test(`${name}: arbitrary durations use their own step while preserving an existing valid off-grid confirmation`,()=>{
  const available=[range('2026-10-26T10:15:00+08:00','2026-10-26T12:00:00+08:00')]
  const choices=api.initialTimeChoices(available,35,true),options=api.timeSlotOptions(available,35,choices,choices[0])
  assert.deepEqual(options.map(item=>api.timeChoiceLabel(item.start,35)),['10:15 — 10:50','10:50 — 11:25','11:25 — 12:00'])
  const preserved=api.initialTimeChoices(available,30,true,range('2026-10-26T10:29:00+08:00','2026-10-26T10:59:00+08:00'))
  const confirmed=api.timeSlotOptions(available,30,preserved,preserved[0]).find(item=>item.value===api.timeSlotValue(preserved[0]))
  assert.ok(confirmed&&!confirmed.disabled)
 })
}

function webState(props){
 const component=fs.readFileSync(new URL('../src/views/interviewers/InterviewTimeSelector.vue',import.meta.url),'utf8')
 const script=component.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1].replace(/^const props=defineProps.*$/m,'const props=__props')
 const js=ts.transpileModule(script+'\n return {choices,error,durationMinutes,durationLimit,canAdd,add,validate,slotOptions,customTimeValue,customTimeStart,timeChoiceLabel}',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 return new Function('require','__props','defineExpose','exports',js)(name=>name==='./interviewTimeChoices'?web:name==='./schedulingRange'?webScheduling:require(name),props,()=>{},{})
}
for(const [name,make] of [['web',webState],['mobile',useBusinessState]]){
 test(`${name}: interviewer can extend or shorten a fully occupied offered slot and submit the edited duration`,()=>{
  const offered=range('2026-11-10T14:00:00+08:00','2026-11-10T14:30:00+08:00')
  const vm=reactive(make({ranges:[offered],initialSlot:offered,defaultDuration:30,allowCustom:true,availability}))
  const start=+vm.choices[0].start,key=vm.choices[0].key
  assert.equal(vm.durationLimit,43200)
  vm.durationMinutes=60
  assert.equal(+vm.choices[0].start,start);assert.equal(vm.choices[0].key,key)
  assert.equal(vm.choices[0].rangeIndex,-1)
  assert.equal(vm.timeChoiceLabel(vm.choices[0].start,vm.durationMinutes),'14:00 — 15:00')
  assert.deepEqual(vm.validate(),[{startAt:'2026-11-10T06:00:00.000Z',durationMinutes:60}])
  vm.add();assert.equal(vm.choices[1].duration,60)
  vm.durationMinutes=15
  assert.ok(vm.validate().every(slot=>slot.durationMinutes===15))
  assert.equal(+vm.choices[0].start,start)
  assert.equal(vm.timeChoiceLabel(vm.choices[0].start,vm.durationMinutes),'14:00 — 14:15')
 })
 test(`${name}: extending multiple offered slots retains overlap checks`,()=>{
  const offered=[range('2026-11-10T11:30:00+08:00','2026-11-10T12:00:00+08:00'),range('2026-11-10T12:00:00+08:00','2026-11-10T12:30:00+08:00')]
  const vm=reactive(make({ranges:offered,defaultDuration:30,allowCustom:true,availability}))
  const starts=vm.choices.map(row=>+row.start)
  vm.durationMinutes=60
  assert.deepEqual(vm.choices.map(row=>+row.start),starts)
  assert.ok(vm.choices.every(row=>row.rangeIndex===-1&&row.duration===60))
  assert.equal(vm.validate(),null);assert.match(vm.error,/重叠/)
  vm.durationMinutes=15
  assert.equal(vm.error,'');assert.ok(vm.validate().every(slot=>slot.durationMinutes===15))
 })
 test(`${name}: restricted selectors retain their offered-range duration limit`,()=>{
  const vm=reactive(make({ranges:[range('2026-11-10T14:00:00+08:00','2026-11-10T14:30:00+08:00')],defaultDuration:30}))
  assert.equal(vm.durationLimit,30)
  vm.durationMinutes=60
  assert.equal(vm.choices[0].rangeIndex,0)
  assert.equal(vm.validate(),null);assert.match(vm.error,/空闲范围/)
 })
 test(`${name}: interviewer adds a same-half-day or different-date time outside the only offered range`,()=>{
  const vm=reactive(make({ranges:[range('2026-10-28T10:00:00+08:00','2026-10-28T10:40:00+08:00')],defaultDuration:40,allowCustom:true,availability}))
  assert.equal(vm.choices.length,1);assert.equal(vm.canAdd,true)
  vm.add();assert.equal(web.customTimeValue(vm.choices[1].start),'2026-10-28T14:00');assert.equal(vm.validate().length,2)
  vm.choices[1].start=web.customTimeStart('2026-10-28T11:00')
  assert.deepEqual(vm.validate().map(slot=>slot.startAt),['2026-10-28T02:00:00.000Z','2026-10-28T03:00:00.000Z'])
  assert.ok(!vm.slotOptions(vm.choices[0]).find(slot=>slot.value===web.timeSlotValue(vm.choices[0])).disabled)
  vm.choices[1].start=web.customTimeStart('2026-11-05T20:00')
  assert.equal(vm.validate()[1].startAt,'2026-11-05T12:00:00.000Z')
  vm.choices[1].start=web.customTimeStart('2026-10-28T10:20')
  assert.equal(vm.validate(),null);assert.match(vm.error,/重叠/)
  vm.choices.splice(0,1);vm.choices[0].start=web.customTimeStart('2026-11-05T20:00');vm.durationMinutes=90
  assert.equal(vm.durationLimit,43200);assert.equal(vm.validate()[0].durationMinutes,90)
 })
 test(`${name}: interviewer can add even when there are no offered ranges`,()=>{
  const vm=reactive(make({ranges:[],defaultDuration:40,allowCustom:true,availability}))
  assert.equal(vm.canAdd,true);vm.add()
  assert.ok(vm.choices[0].start instanceof Date)
  assert.equal(vm.validate().length,1)
  vm.choices[0].start=web.customTimeStart('2026-11-06T19:00')
  assert.deepEqual(vm.validate(),[{startAt:'2026-11-06T11:00:00.000Z',durationMinutes:40}])
  vm.choices[0].start=new Date('invalid');assert.equal(vm.validate(),null)
 })
 test(`${name}: automatic additions obey the weekly windows and date exceptions but manual edits do not`,()=>{
  const configured={windows:[{weekday:4,start:'15:00',end:'15:30'},{weekday:5,start:'10:00',end:'11:00'}],exceptions:[{date:'2026-11-06',start:'10:00',end:'11:00',available:false},{date:'2026-11-07',start:'16:00',end:'18:00',available:true}]}
  const vm=reactive(make({ranges:[range('2026-11-05T10:00:00+08:00','2026-11-05T10:45:00+08:00')],defaultDuration:45,allowCustom:true,availability:configured}))
  vm.add()
  assert.equal(web.customTimeValue(vm.choices[1].start),'2026-11-07T16:00')
  vm.choices[1].start=web.customTimeStart('2026-11-06T20:00')
  assert.equal(vm.validate()[1].startAt,'2026-11-06T12:00:00.000Z')
  vm.durationMinutes=90
  assert.ok(vm.validate().every(slot=>slot.durationMinutes===90))
  assert.equal(web.customTimeValue(vm.choices[1].start),'2026-11-06T20:00')
 })
 test(`${name}: missing or empty availability creates an empty editable row instead of an invalid default`,()=>{
  for(const settings of [undefined,{windows:[],exceptions:[]}]){
   const vm=reactive(make({ranges:[],defaultDuration:40,allowCustom:true,availability:settings}))
   vm.add();assert.equal(vm.choices[0].start,null);assert.match(vm.error,/手动填写/)
   vm.choices[0].start=web.customTimeStart('2026-11-06T20:00')
   assert.equal(vm.validate()[0].startAt,'2026-11-06T12:00:00.000Z')
  }
 })
 test(`${name}: custom additions alternate half-days from the last filled row and follow edits and removals`,()=>{
  const vm=reactive(make({ranges:[range('2026-12-31T14:00:00+08:00','2026-12-31T15:00:00+08:00')],defaultDuration:45,allowCustom:true,availability}))
  vm.add();vm.add()
  assert.deepEqual(vm.choices.map(row=>web.customTimeValue(row.start)),['2026-12-31T14:00','2027-01-01T09:00','2027-01-01T14:00'])
  assert.ok(vm.validate().every(slot=>slot.durationMinutes===45))
  vm.choices[2].start=null
  vm.add();assert.equal(web.customTimeValue(vm.choices[3].start),'2027-01-01T14:00')
  vm.choices.splice(2)
  vm.choices[1].start=web.customTimeStart('2028-02-29T12:00')
  vm.add();assert.equal(web.customTimeValue(vm.choices[2].start),'2028-03-01T09:00')
  vm.choices[2].start=web.customTimeStart('2026-11-03T11:59')
  vm.add();assert.equal(web.customTimeValue(vm.choices[3].start),'2026-11-03T14:00')
 })
}
for(const [name,api] of [['web',web],['mobile',mobile]]){
 test(`${name}: manual datetime input uses Beijing time with minute precision and rejects invalid dates`,()=>{
  assert.equal(api.customTimeStart('2026-11-05T20:00').toISOString(),'2026-11-05T12:00:00.000Z')
  assert.equal(api.customTimeValue(new Date('2026-11-05T12:00:00Z')),'2026-11-05T20:00')
  for(const value of ['',null,'invalid','2026-02-30T10:00','2026-11-05T25:00','2026-11-05T10:00:01'])assert.equal(api.customTimeStart(value),null)
  assert.equal(api.customTimeValue(null),'');assert.equal(api.customTimeValue(new Date('invalid')),'')
 })
}

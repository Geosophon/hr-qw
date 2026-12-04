import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source=fs.readFileSync(new URL('../src/views/interviewers/schedulingRange.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const {schedulingRange,minuteDate,interviewDuration,manualSelections,canSendHistoricalRange,confirmationDeadline,initialManualStarts,nextManualStart}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
const range=(from,to)=>[new Date(from),new Date(to)]

test('historical, current and future ranges preserve the selected minutes without clipping',()=>{
  for(const day of ['2020-10-20','2026-10-20','2030-10-20']) {
    assert.deepEqual(schedulingRange(range(`${day}T00:00:00+08:00`,`${day}T23:59:00+08:00`)),{
      from:`${day.slice(0,8)}19T16:00:00.000Z`,to:`${day}T15:59:00.000Z`
    })
  }
})
test('seconds and milliseconds are removed from picker values',()=>{
  const result=schedulingRange(range('2026-10-20T10:17:59.999+08:00','2026-10-20T11:48:21+08:00'))
  assert.deepEqual(result,{from:'2026-10-20T02:17:00.000Z',to:'2026-10-20T03:48:00.000Z'})
  assert.equal(minuteDate(Date.parse('2026-10-20T02:17:59Z')).toISOString(),'2026-10-20T02:17:00.000Z')
})
test('empty matching results can send a complete historical range but not future or invalid ranges',()=>{
  const now=Date.parse('2026-10-20T10:00:00+08:00')
  const selected=range('2026-10-19T07:00:00+08:00','2026-10-19T08:00:00+08:00')
  assert.equal(canSendHistoricalRange(selected,30,now),true)
  assert.equal(canSendHistoricalRange(selected,null,now),true)
  assert.equal(canSendHistoricalRange(selected,60,now),true)
  assert.equal(canSendHistoricalRange(selected,61,now),false)
  assert.equal(canSendHistoricalRange(range('2026-10-20T09:00:00+08:00','2026-10-20T10:00:00+08:00'),60,now),true)
  assert.equal(canSendHistoricalRange(range('2026-10-20T09:00:00+08:00','2026-10-20T11:00:00+08:00'),30,now),false)
  assert.equal(canSendHistoricalRange(range('2026-10-21T07:00:00+08:00','2026-10-21T08:00:00+08:00'),30,now),false)
  for(const value of [null,[],[selected[0],null],[selected[0],selected[0]]])assert.equal(canSendHistoricalRange(value,30,now),false)
})
test('invalid or incomplete ranges still fail and 30 days remains the maximum span',()=>{
  const now=Date.parse('2026-10-20T10:00:00+08:00')
  for(const value of [null,undefined,[],[new Date(now),null],[new Date('invalid'),new Date(now)]]) assert.throws(()=>schedulingRange(value),/请选择完整的时间范围/)
  for(const end of [now,now-60000]) assert.throws(()=>schedulingRange([new Date(now),new Date(end)]),/结束时间须晚于开始时间/)
  assert.doesNotThrow(()=>schedulingRange([new Date(now),new Date(now+30*86400000)]))
  assert.throws(()=>schedulingRange([new Date(now),new Date(now+30*86400000+60000)]),/不能超过30天/)
})
test('duration defaults to 30 when omitted or cleared and allows custom whole minutes',()=>{
  assert.equal(interviewDuration(),30);assert.equal(interviewDuration(null),30)
  for(const duration of [1,15,30,45,60]) assert.equal(interviewDuration(duration),duration)
  for(const duration of [0,-1,1.5,NaN,43201]) assert.throws(()=>interviewDuration(duration),/整数分钟/)
})
test('manual times can be historical and use the chosen or default duration',()=>{
  const rows=[{start:new Date('2020-10-20T10:00:12+08:00')},{start:new Date('2020-10-20T09:00:00+08:00')}]
  assert.deepEqual(manualSelections(rows,45),[
    {startAt:'2020-10-20T01:00:00.000Z',durationMinutes:45},{startAt:'2020-10-20T02:00:00.000Z',durationMinutes:45}
  ])
  assert.equal(manualSelections(rows,null)[0].durationMinutes,30)
  assert.equal(rows[0].start.getHours(),new Date('2020-10-20T10:00:12+08:00').getHours(),'does not mutate the entered rows')
})
test('manual empty, incomplete, overlapping and duplicate times are rejected; adjacent times work',()=>{
  const start=new Date('2020-10-20T09:00:00+08:00')
  assert.throws(()=>manualSelections([]),/1至12/)
  assert.throws(()=>manualSelections([{start:null}]),/开始时间/)
  assert.throws(()=>manualSelections(Array.from({length:13},()=>({start}))),/1至12/)
  for(const offset of [0,15]) assert.throws(()=>manualSelections([{start},{start:new Date(+start+offset*60000)}],30),/重复或重叠/)
  assert.equal(manualSelections([{start},{start:new Date(+start+30*60000)}],30).length,2)
})

test('confirmation cutoff remains optional and preserves the chosen minute',()=>{
 const now=Date.parse('2026-10-26T01:00:00Z')
 assert.equal(confirmationDeadline(null,now),undefined)
 assert.equal(confirmationDeadline(new Date('2026-10-29T18:30:59+08:00'),now),'2026-10-29T10:30:00.000Z')
 for(const date of [new Date(now),new Date(now-60000),new Date('invalid')])assert.throws(()=>confirmationDeadline(date,now),/确认截止时间/)
})


const settings={windows:Array.from({length:7},(_,i)=>({weekday:i+1,start:'09:00',end:'12:00'})).concat(Array.from({length:7},(_,i)=>({weekday:i+1,start:'14:00',end:'18:00'}))),exceptions:[]}
const date=value=>new Date(`${value}:00+08:00`)
const row=value=>({start:date(value)})
const next=(rows,config=settings,duration=30,anchor='2026-11-05T10:00')=>nextManualStart(rows,date(anchor),config,duration)
test('automatic defaults use distinct configured Beijing half-days without mutating the anchor',()=>{
 const anchor=new Date('2026-11-05T10:17:59+08:00'),before=+anchor
 const starts=initialManualStarts(anchor,45,settings)
 assert.deepEqual(starts.map(date=>date.toISOString()),['2026-11-05T02:17:00.000Z','2026-11-05T06:00:00.000Z','2026-11-06T01:00:00.000Z'])
 assert.equal(+anchor,before)
 assert.equal(manualSelections(starts.map(start=>({start})),45).length,3)
})
test('the full duration fits configured hours, skipping short windows and allowing exact ends',()=>{
 const config={windows:[{weekday:4,start:'15:00',end:'15:30'},{weekday:5,start:'10:30',end:'11:30'}]}
 assert.equal(next([row('2026-11-05T09:00')],config,30).toISOString(),'2026-11-05T07:00:00.000Z')
 assert.equal(next([row('2026-11-05T09:00')],config,45).toISOString(),'2026-11-06T02:30:00.000Z')
 assert.equal(next([],settings,30,'2026-11-05T11:30').toISOString(),'2026-11-05T03:30:00.000Z')
 assert.equal(next([],settings,30,'2026-11-05T11:31').toISOString(),'2026-11-05T06:00:00.000Z')
})
test('missing afternoons and weekends are skipped',()=>{
 const config={windows:[1,2,3,4,5].map(weekday=>({weekday,start:'10:00',end:'12:00'}))}
 assert.equal(next([row('2026-11-06T11:00')],config).toISOString(),'2026-11-09T02:00:00.000Z')
})
test('date exceptions add special hours and unavailable intervals take precedence',()=>{
 const config={windows:[{weekday:5,start:'10:00',end:'11:00'}],exceptions:[{date:'2026-11-06',start:'10:00',end:'11:00',available:false},{date:'2026-11-07',start:'16:00',end:'18:00',available:true}]}
 assert.equal(next([row('2026-11-05T14:00')],config,45).toISOString(),'2026-11-07T08:00:00.000Z')
 const partial={...settings,exceptions:[{date:'2026-11-05',start:'09:00',end:'10:00',available:false}]}
 assert.equal(next([],partial,45,'2026-11-05T09:00').toISOString(),'2026-11-05T02:00:00.000Z')
})
test('adjacent windows merge but unavailable gaps never get bridged',()=>{
 const config={windows:[{weekday:4,start:'09:00',end:'09:30'},{weekday:4,start:'09:30',end:'10:00'}]}
 assert.equal(next([],config,60,'2026-11-05T09:00').toISOString(),'2026-11-05T01:00:00.000Z')
 assert.equal(next([],{...config,exceptions:[{date:'2026-11-05',start:'09:30',end:'09:45',available:false}]},60,'2026-11-05T09:00').toISOString(),'2026-11-12T01:00:00.000Z')
})
test('manual out-of-window edits remain valid and anchor subsequent automatic defaults',()=>{
 const rows=[row('2026-11-05T20:00')]
 assert.equal(manualSelections(rows,90)[0].startAt,'2026-11-05T12:00:00.000Z')
 assert.equal(next(rows,settings,90).toISOString(),'2026-11-06T01:00:00.000Z')
 assert.equal(rows[0].start.toISOString(),'2026-11-05T12:00:00.000Z')
 const edited=[row('2026-11-06T09:00'),row('2026-11-05T14:00'),{start:null},{start:new Date('invalid')}]
 assert.equal(next(edited).toISOString(),'2026-11-06T06:00:00.000Z')
 const overlapping=[{start:date('2026-11-06T08:00'),duration:120},row('2026-11-05T14:00')]
 assert.equal(next(overlapping).toISOString(),'2026-11-06T06:00:00.000Z')
})
test('missing settings and schedules that cannot fit the duration have no automatic value',()=>{
 for(const config of [undefined,null,{}, {windows:[],exceptions:[]}]){
  assert.equal(nextManualStart([],date('2026-11-05T09:00'),config,30),null)
  assert.deepEqual(initialManualStarts(date('2026-11-05T09:00'),30,config),[])
 }
 assert.equal(next([],settings,721),null)
 assert.equal(next([],{windows:[{weekday:4,start:'bad',end:'24:00'}]}),null)
})
test('defaults cross month, year and leap-day boundaries in Beijing time',()=>{
 for(const [day,following] of [['2026-11-30','2026-12-01'],['2026-12-31','2027-01-01'],['2028-02-29','2028-03-01']])assert.equal(next([row(`${day}T23:45`)]).toISOString(),`${following}T01:00:00.000Z`)
 assert.equal(next([row('2026-11-05T12:00')]).toISOString(),'2026-11-06T01:00:00.000Z')
})
test('invalid initialization fails without partial defaults',()=>{
 for(const from of [null,undefined,new Date('invalid')])assert.throws(()=>initialManualStarts(from,30,settings),/开始时间/)
 for(const minutes of [0,-1,1.5,NaN,43201])assert.throws(()=>initialManualStarts(new Date(),minutes,settings),/整数分钟/)
})

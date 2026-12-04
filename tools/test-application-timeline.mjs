import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'

const source=await readFile(new URL('../src/views/recruitment/RecruitmentBoard.vue',import.meta.url),'utf8')
const script=source.slice(source.indexOf('const labels:'),source.indexOf('function stamp('))
const js=ts.transpileModule(script,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText
const {timelineLabel,eventLabels}=new Function(js+'\nreturn {timelineLabel,eventLabels}')()

test('the application detail timeline uses the translated title',()=>{
 assert.match(source,/<strong>{{timelineLabel\(event\)}}<\/strong>/)
})

test('current interview stages and legacy stages retain Chinese timeline titles',()=>{
 const stages={waiting_interview:'待面试安排',interview_confirming:'面试待确认',interview_scheduled:'面试已预约',interview_active:'面试进行中',interview_evaluation:'面试待评价',interview_passed:'面试已通过',first_scheduled:'初面已预约',second_scheduled:'二面已预约',screening_pending:'待初筛'}
 for(const [toState,label] of Object.entries(stages))assert.equal(timelineLabel({eventType:'interview_result',toState}),label)
})

test('resume merge history and events without a known state have Chinese titles',()=>{
 assert.equal(timelineLabel({eventType:'resume_merge_started',toState:null}),'开始合并简历')
 for(const [eventType,label] of Object.entries(eventLabels)){
  const event={eventType,toState:null,reason:'Uses Vue and TypeScript'},before=JSON.stringify(event)
  assert.equal(timelineLabel(event),label)
  assert.match(label,/[\u3400-\u9fff]/)
  assert.equal(JSON.stringify(event),before)
 }
})

test('updates that retain the same state show their action and unknown events use Chinese fallback',()=>{
 assert.equal(timelineLabel({eventType:'referral_updated',toState:'screening_pending'}),'修改内推信息')
 assert.equal(timelineLabel({eventType:'screen_score_adjusted',toState:'waiting_interview'}),'人工调整初筛得分')
 assert.equal(timelineLabel({eventType:'resume_pages_reordered',toState:'interview_scheduled'}),'调整简历页序')
 assert.equal(timelineLabel({eventType:'future_event',toState:'future_state'}),'招聘进度更新')
 assert.equal(timelineLabel({}),'招聘进度更新')
})

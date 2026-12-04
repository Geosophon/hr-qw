import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

function declaration(source,name){
 const file=ts.createSourceFile('board.ts',source,ts.ScriptTarget.Latest,true)
 let match
 function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text===name)match=node.getText(file);else ts.forEachChild(node,visit)}
 visit(file)
 assert.ok(match,`Missing ${name}`)
 return ts.transpileModule(match,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
}
const labels={proposed:'待双方确认',awaiting_interviewer:'待面试官确认',awaiting_candidate:'待应聘者确认',confirmed:'双方已确认',completed:'已完成',cancelled:'已取消',declined:'面试官已拒绝安排'}
const stageSource=readFileSync(new URL('../src/views/recruitment/applications/screeningStage.ts',import.meta.url),'utf8')
const stageJs=ts.transpileModule(stageSource,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText
const {screeningStageLabel}=await import('data:text/javascript;base64,'+Buffer.from(stageJs).toString('base64'))
for(const [client,path] of [['PC','../src/views/recruitment/RecruitmentBoard.vue'],['mobile','../../hr-mobile/src/native/logic/views/recruitment/RecruitmentBoard.state.js']]){
 const source=readFileSync(new URL(path,import.meta.url),'utf8')
 const script=source.includes('<script')?source.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]:source
 const cell=new Function('props','labels',declaration(script,'cell')+';return cell')({kind:'appointments'},labels)
 const color=new Function('props',declaration(script,'cellClass')+';return cellClass')({kind:'appointments'})
 const applicationLabel=new Function('labels','screeningStageLabel',declaration(script,'roundName')+declaration(script,'applicationLabel')+';return applicationLabel')({...labels,first_scheduled:'初面已预约',waiting_first:'待初面预约',waiting_second:'待二面排期',first_manual_pending:'待人工初面排期'},screeningStageLabel)
 const applicationColor=new Function('props','applicationLabel',declaration(script,'cellClass')+';return cellClass')({kind:'applications'},applicationLabel)
 test(`${client}: waiting arrangements are red in every round and initial bookings use default text`,()=>{
  for(const currentRoundNo of [1,2,3,4,12])assert.equal(applicationColor({state:'waiting_interview',currentRoundNo},{field:'state'}),'application-stage--rejected')
  for(const state of ['waiting_first','waiting_second','first_manual_pending'])assert.equal(applicationColor({state},{field:'state'}),'application-stage--rejected')
  for(const row of [{state:'first_scheduled'},{state:'interview_scheduled',currentRoundNo:1}])assert.equal(applicationColor(row,{field:'state'}),undefined)
  assert.equal(applicationColor({state:'interview_scheduled',currentRoundNo:2},{field:'state'}),'application-stage--positive')
  assert.equal(applicationColor({state:'waiting_interview'},{field:'title'}),undefined)
 })
 test(`${client}: screening review uses warning while screening in progress keeps its default`,()=>{
  for(const screenState of [undefined,'succeeded','failed','needs_review'])assert.equal(applicationColor({state:'screening_manual',screenState},{field:'state'}),'application-stage--warning')
  for(const screenState of ['pending','running','retry_wait'])assert.equal(applicationColor({state:'screening_manual',screenState},{field:'state'}),undefined)
 })
 test(`${client}: preparation and generation alone never count as sent`,()=>{
  for(const meetingState of ['unprepared','manual_ready','auto_ready','pending','running','failed','unknown']){
   for(const meetingMode of ['online','offline']){
    const row={state:'confirmed',meetingMode,meetingState,arrangementSubmitted:false}
    assert.equal(cell(row,{field:'meetingState'}),'待准备')
    assert.equal(color(row,{field:'meetingState'}),'appointment-status--danger')
   }
  }
  assert.equal(cell({meetingState:'auto_ready'},{field:'meetingState'}),'—')
  assert.equal(color({meetingState:'auto_ready'},{field:'meetingState'}),undefined)
 })
 test(`${client}: submitted arrangements show their mode in green`,()=>{
  for(const [meetingMode,label] of [['online','已安排（线上）'],['offline','已安排（线下）']]){
   const row={state:'confirmed',meetingMode,arrangementSubmitted:true}
   assert.equal(cell(row,{field:'meetingState'}),label)
   assert.equal(color(row,{field:'meetingState'}),'appointment-status--success')
  }
 })
 test(`${client}: progress colors separate confirmation from HR feedback`,()=>{
  for(const state of ['proposed','awaiting_interviewer','awaiting_candidate'])assert.equal(color({state},{field:'state'}),'appointment-status--danger')
  assert.equal(color({state:'confirmed'},{field:'state'}),'appointment-status--success')
  assert.equal(cell({state:'declined',feedbackType:'recommend'},{field:'state'}),'面试官反馈，待HR处理')
  assert.equal(color({state:'declined',feedbackType:'recommend'},{field:'state'}),'appointment-status--warning')
  for(const row of [{state:'completed'},{state:'cancelled',feedbackType:'reject'},{state:'declined'}])assert.equal(color(row,{field:'state'}),undefined)
 })
}

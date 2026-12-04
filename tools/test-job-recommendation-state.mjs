import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
for(const path of ['../src/views/recruitment/applications/jobRecommendationState.ts','../../hr-mobile/src/native/logic/views/recruitment/applications/jobRecommendationState.ts']){
const source=fs.readFileSync(new URL(path,import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const {canRecommendJobs}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
test('comparison includes stages before interview passed',()=>{
 for(const state of ['screening_pending','screening_manual','closed','waiting_first','first_manual_pending','waiting_second','waiting_interview','interview_confirming','interview_scheduled','interview_active','interview_evaluation','first_scheduled','first_active','first_evaluation','first_review','second_scheduled','second_evaluation'])assert.equal(canRecommendJobs(state),true,state)
 for(const state of [undefined,null,'withdrawn','hired','not_hired','resume_pending','resume_manual','unknown','interview_passed','decision_pending','offer_pending','offer_sent','offer_accepted','offer_declined','offer_expired','offer_revoked'])assert.equal(canRecommendJobs(state),false,String(state))
})

test('recommendation is hidden while screening is pending, running or waiting to retry',()=>{
 for(const state of ['screening_pending','screening_manual']){
  for(const screenState of ['pending','running','retry_wait','unknown']){
   assert.equal(canRecommendJobs(state,screenState),false)
   assert.equal(canRecommendJobs(state,undefined,[{kind:'recommend',state:'succeeded'},{kind:'screen',state:screenState},{kind:'screen',state:'succeeded'}]),false)
  }
  for(const screenState of ['succeeded','needs_review','failed','cancelled',undefined])assert.equal(canRecommendJobs(state,screenState),true)
 }
 assert.equal(canRecommendJobs('screening_manual','succeeded',[{kind:'screen',state:'running'}]),true)
})
test('reserve decisions expose recommendation while ordinary pending hiring decisions stay blocked',()=>{
 assert.equal(canRecommendJobs('decision_pending',undefined,undefined,'reserve'),true)
 for(const conclusion of [undefined,'hire','pass','reject'])assert.equal(canRecommendJobs('decision_pending',undefined,undefined,conclusion),false)
 assert.equal(canRecommendJobs('decision_pending','running',undefined,'reserve'),false)
 for(const state of ['withdrawn','hired','offer_sent'])assert.equal(canRecommendJobs(state,undefined,undefined,'reserve'),false)
})
}

for(const path of ['../src/views/recruitment/applications/jobRecommendationState.ts','../../hr-mobile/src/native/logic/views/recruitment/applications/jobRecommendationState.ts']){
 const source=fs.readFileSync(new URL(path,import.meta.url),'utf8')
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
 const {canAutomaticallySelectJob}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
 test('automatic selection stays limited to the original early and rejected stages',()=>{
  for(const state of ['screening_pending','screening_manual','closed'])assert.equal(canAutomaticallySelectJob(state),true)
  for(const state of ['waiting_interview','interview_active','interview_passed','decision_pending','offer_sent'])assert.equal(canAutomaticallySelectJob(state),false)
 })
}

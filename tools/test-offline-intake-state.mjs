import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source = fs.readFileSync(new URL('../src/views/recruitment/applications/offlineIntakeState.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const { intakeActions, intakeActive, intakeState, canGenerateBindingCode } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
test('uploaded groups remain visible and active before any parsing result', () => {
  const row = { state: 'awaiting_review' }
  assert.equal(intakeState(row), 'uploaded'); assert.equal(intakeActive(row), true)
  assert.deepEqual(intakeActions(row), ['detail', 'parse', 'delete'])
  assert.equal(intakeState({ state: 'awaiting_file' }), 'uploading')
})
test('running and unknown results do not offer duplicate execution or confirmation', () => {
  for (const parseState of ['pending', 'running']) assert.deepEqual(intakeActions({ state: 'awaiting_review', parseState }), ['detail'])
  assert.deepEqual(intakeActions({ state: 'awaiting_review', parseState: 'unknown' }), ['detail', 'resolve', 'delete'])
  assert.equal(intakeActive({ state: 'awaiting_review', parseState: 'unknown' }), false)
  assert.deepEqual(intakeActions({ state: 'awaiting_review', parseState: 'failed' }), ['detail', 'retry', 'review', 'delete'])
})
test('server actions and completed intake state take precedence over extraction state', () => {
  assert.deepEqual(intakeActions({ state: 'ready', parseState: 'failed' }), ['detail'])
  assert.equal(intakeActive({ state: 'claimed', parseState: 'running' }), false)
  assert.deepEqual(intakeActions({ state: 'awaiting_review', actions: ['detail'] }), ['detail', 'delete'])
  assert.equal(intakeState({ state: 'awaiting_review', parse: { state: 'needs_review' } }), 'needs_review')
})

test('code requires human screening approval and an active application; offline progression stays optional', () => {
  const ready = { state: 'ready', applicationState: 'waiting_interview', screeningPassed: true }
  assert.deepEqual(intakeActions(ready), ['detail', 'code'])
  for (const applicationState of ['screening_pending', 'screening_manual', 'closed', 'withdrawn', 'hired', 'not_hired', undefined]) assert.deepEqual(intakeActions({ ...ready, applicationState }), ['detail'])
  assert.deepEqual(intakeActions({ ...ready, screeningPassed: false }), ['detail'])
  assert.deepEqual(intakeActions({ ...ready, applicationArchived: true }), ['detail'])
  assert.deepEqual(intakeActions({ state: 'ready', expiresAt: '2030-01-01' }), ['detail'])
  assert.deepEqual(intakeActions({ ...ready, applicationState: 'interview_scheduled' }), ['detail', 'code'])
})

test('application binding action uses the linked intake revision and screening eligibility', () => {
  const row = { offlineResumeId: '12', offlineRevision: 3, offlineState: 'ready', state: 'waiting_interview', screeningPassed: true }
  assert.equal(canGenerateBindingCode(row), true)
  for (const change of [{ offlineResumeId: undefined }, { screeningPassed: false }, { state: 'closed' }, { offlineState: 'claimed' }, { offlineClaimedBy: '23' }]) assert.equal(canGenerateBindingCode({ ...row, ...change }), false)
})

test('withdraw action requires confirmed intake and server interview eligibility', () => {
 const row = {state:'ready',applicationRecordId:'123',interviewArranged:false}
 assert.ok(intakeActions(row).includes('withdraw'))
 assert.ok(intakeActions({...row,state:'claimed'}).includes('withdraw'))
 for (const change of [{interviewArranged:true},{interviewArranged:undefined},{applicationRecordId:undefined},{acceptedOffer:true},{applicationArchived:true},{state:'awaiting_review'}]) assert.equal(intakeActions({...row,...change}).includes('withdraw'),false)
 assert.equal(intakeActions({...row,actions:['detail']}).includes('withdraw'),false)
})
test('ended recruitment hides withdrawal even when a legacy server offers it', () => {
 for (const state of ['ready','claimed']) {
  const row={state,applicationRecordId:'123',applicationState:'screening_manual',interviewArranged:false}
  assert.ok(intakeActions(row).includes('withdraw'))
  assert.ok(intakeActions({...row,actions:['detail','withdraw']}).includes('withdraw'))
  for (const change of [
   ...['withdrawn','closed','hired','not_hired'].map(applicationState=>({applicationState})),
   {applicationArchived:true}, {processingLabel:'招聘已结束'},
  ]) {
   assert.deepEqual(intakeActions({...row,...change}),['detail'])
   const actions=['detail','withdraw']
   assert.deepEqual(intakeActions({...row,...change,actions}),['detail'])
   assert.deepEqual(actions,['detail','withdraw'])
  }
 }
})
test('withdrawn intakes offer delete even though their original application is archived', () => {
 const row={state:'awaiting_review',parseState:'needs_review',applicationRecordId:'123',withdrawnForReview:true,applicationState:'resume_manual',applicationArchived:true,interviewArranged:false}
 assert.ok(intakeActions(row).includes('delete'))
 assert.ok(intakeActions({...row,applicationArchived:false}).includes('delete'))
 for(const change of [{state:'ready'},{state:'claimed'},{withdrawnForReview:false},{applicationState:'screening_pending'},{interviewArranged:true},{interviewArranged:undefined},{acceptedOffer:true}])assert.equal(intakeActions({...row,...change}).includes('delete'),false)
 assert.equal(intakeActions({...row,actions:['detail','review']}).includes('delete'),false)
})

test('recommendation is active and cannot be deleted or parsed again', () => {
 for (const row of [
  {state:'awaiting_review',parseState:'running',parsePhase:'recommending'},
  {state:'awaiting_review',parse:{state:'running',phase:'recommending'}},
  {state:'awaiting_review',processingState:'recommending',actions:['detail']},
 ]) {
  assert.equal(intakeState(row),'recommending')
  assert.equal(intakeActive(row),true)
  assert.deepEqual(intakeActions(row),['detail'])
 }
})

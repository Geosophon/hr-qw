import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source = fs.readFileSync(new URL('../src/views/recruitment/applications/screeningStage.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { screeningStageLabel } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
test('queued running and retrying screenings share the active stage', () => {
  for (const state of ['pending', 'running', 'retry_wait']) assert.equal(screeningStageLabel('screening_manual', state), '初筛中')
})
test('results errors and missing tasks require HR screening review', () => {
  for (const state of ['succeeded', 'needs_review', 'blocked', 'failed', 'unknown', 'cancelled', null, undefined, '']) assert.equal(screeningStageLabel('screening_manual', state), '待初筛复核')
})
test('task status cannot override the current application stage', () => {
  for (const state of ['screening_pending', 'waiting_interview', 'hired', 'closed', 'withdrawn']) assert.equal(screeningStageLabel(state, 'running'), undefined)
})
test('detail uses the newest screening task and ignores recommendation tasks and older success', () => {
  const records = [{ kind: 'recommend', state: 'running' }, { kind: 'screen', state: 'failed' }, { kind: 'screen', state: 'succeeded' }]
  assert.equal(screeningStageLabel('screening_manual', undefined, records), '待初筛复核')
  assert.equal(screeningStageLabel('screening_manual', undefined, [{ kind: 'screen', state: 'pending' }, ...records]), '初筛中')
})

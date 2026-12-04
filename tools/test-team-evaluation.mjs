import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
for(const [name,file] of [['pc','../src/domain/interviewParticipants.ts'],['mobile','../../hr-mobile/src/native/domain/interviewParticipants.ts']]){
 const code=ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText
 const exports={};new Function('exports',code)(exports)
 test(`${name}: zero is a score and an incomplete evaluation does not masquerade as a final score`,()=>{
  assert.equal(exports.participantScore(null),'待汇总')
  assert.equal(exports.participantScore(null,true),'未评分')
  assert.equal(exports.participantScore(0),'0.0 / 10分')
  assert.equal(exports.participantScore(83),'8.3 / 10分')
  assert.equal(exports.participantProgress({expectedCount:3,submittedCount:1}),'已提交 1/3')
  assert.equal(exports.participantStates.awaiting_conclusion,'结论待HR确认')
 })
}

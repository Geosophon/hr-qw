import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source=fs.readFileSync(new URL('../src/views/recruitment/evaluationAI.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const {applyGeneratedEvaluation,readInterviewTranscript}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
test('regeneration replaces assessments and optional suggestions while preserving identity and revision',()=>{
  const form={id:'9007199254740999',revision:3,state:'draft',score:8,content:'旧评语',evaluationDetails:{version:1,candidateName:'合成候选人',evaluatorName:'面试官',evaluatorTitle:'主管',interviewTime:'2026-10-16',suggestedSalary:'旧薪资',suggestedLevel:'T4',jobResponsibilities:'旧职责'}}
  const evaluation={score:null,recommendation:'reserve',content:'新版评语',evaluationDetails:{jobResponsibilities:'新职责',communication:'表达清楚',personality:'待核实',professionalSkills:'有SQL经验',jobMatch:'待核实项目',learningAbility:'待核实',suggestedLevel:'',suggestedSalaryAmount:null,suggestedSalaryPeriod:'',candidateName:'模型伪造',evaluatorName:'模型伪造',interviewTime:'伪造'}}
  const result=applyGeneratedEvaluation(form,evaluation)
  assert.equal(result.id,form.id);assert.equal(result.revision,3);assert.equal(result.state,'draft');assert.equal(result.score,null)
  assert.equal(result.content,'新版评语');assert.equal(result.evaluationDetails.jobResponsibilities,'新职责')
  for(const key of ['candidateName','evaluatorName','evaluatorTitle','interviewTime'])assert.equal(result.evaluationDetails[key],form.evaluationDetails[key])
  assert.equal(result.evaluationDetails.suggestedSalary,'');assert.equal(result.evaluationDetails.suggestedLevel,'')
  assert.deepEqual(applyGeneratedEvaluation({...form,evaluationDetails:JSON.stringify(form.evaluationDetails)},evaluation),result)
  assert.equal(form.content,'旧评语')
})
test('text import validates encoding size and content without silently truncating',async()=>{
  const file=(name,text)=>{const bytes=new TextEncoder().encode(text);return {name,size:bytes.length,arrayBuffer:async()=>bytes.buffer}}
  assert.equal(await readInterviewTranscript(file('面试.TXT','\uFEFF面试官：请介绍项目\n应聘者：合成回答')),'面试官：请介绍项目\n应聘者：合成回答')
  assert.equal(await readInterviewTranscript(file('记录.md','合成记录')),'合成记录')
  for(const [name,text] of [['记录.docx','合成记录'],['记录.txt','  '],['记录.txt','坏\0记录'],['记录.md','字'.repeat(60001)]])await assert.rejects(()=>readInterviewTranscript(file(name,text)))
  await assert.rejects(()=>readInterviewTranscript({name:'记录.txt',size:600000,arrayBuffer:async()=>new ArrayBuffer(0)}))
  await assert.rejects(()=>readInterviewTranscript({name:'记录.txt',size:2,arrayBuffer:async()=>new Uint8Array([0xff,0xff]).buffer}),/UTF-8/)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source=fs.readFileSync(new URL('../src/views/recruitment/applications/conclusionSummary.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const {conclusionSummary,scrollToConclusion}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
test('latest screening, manual review and per-interview formal conclusions have separate targets',()=>{
 const links=conclusionSummary({ai:[{id:'s2',kind:'screen',state:'succeeded',report:{recommendation:'recommend_pass',summary:'能力符合要求。第二句不进入摘要。'}},{id:'s1',kind:'screen',state:'succeeded',report:{summary:'旧报告'}}],events:[{id:'r',eventType:'human_screen',payload:{decision:'pass'},reason:'已核对经历。'}],interviewRecords:[{id:'9007199254740993',roundLabel:'初面',mode:'human',employeeName:'面试官甲',state:'completed',resultId:'result',conclusionLabel:'通过',content:'项目能力良好。更多详细说明。'},{id:'9007199254740994',roundLabel:'二面',mode:'digital',state:'confirmed',conclusionLabel:'通过',content:'未正式提交的内容'}]})
 assert.deepEqual(links.map(x=>x.target),['screen-s2','screen-review-r','interview-9007199254740993','interview-9007199254740994'])
 assert.match(links[0].text,/建议通过；能力符合要求。$/)
 assert.match(links[1].text,/审核通过/)
 assert.match(links[2].text,/初面 · 面试官甲：通过；项目能力良好。$/)
 assert.match(links[3].text,/暂无正式结论（已预约）/)
 assert.doesNotMatch(links.map(x=>x.text).join(''),/旧报告|第二句|更多详细|未正式提交/)
})
test('unfinished latest screens never fall back and a new screening cycle clears prior human review',()=>{
 for(const state of ['running','failed','blocked','cancelled','retry_wait']){
  const links=conclusionSummary({ai:[{id:'new',kind:'screen',state,report:{summary:'未完成任务的报告'}},{id:'old',kind:'screen',state:'succeeded',report:{summary:'旧通过'}}],events:[{id:'r',eventType:'human_screen',payload:{decision:'pass'}},{eventType:'recommended_job_selected'},{eventType:'screen_requested'}]})
  assert.equal(links.length,2)
  assert.doesNotMatch(links[0].text,/旧通过|未完成任务的报告|建议通过/)
  assert.equal(links[1].target,'interviews')
 }
})
test('empty records and legacy results remain readable and summaries are short single sentences',()=>{
 assert.deepEqual(conclusionSummary({}).map(x=>x.target),['screening','interviews'])
 const links=conclusionSummary({interviewRecords:[{id:'legacy',roundLabel:'初面',legacyEvaluation:true,conclusionLabel:'历史建议：待议',content:'完整历史评价\n'+'长'.repeat(110)}]})
 assert.match(links[1].text,/历史建议：待议/)
 assert.ok(links[1].text.endsWith('…。'))
 assert.doesNotMatch(links[1].text,/\n/)
})
test('local navigation reveals the target report, focuses without jumping and respects reduced motion',()=>{
 const calls=[];const details={open:false}
 const target={dataset:{conclusionTarget:'screen-1'},querySelectorAll:()=>[details],focus:options=>calls.push(['focus',options]),scrollIntoView:options=>calls.push(['scroll',options])}
 const root={querySelectorAll:()=>[{dataset:{conclusionTarget:'other'}},target]}
 const previous=globalThis.window
 try{
  globalThis.window={matchMedia:()=>({matches:true})}
  scrollToConclusion(root,'screen-1')
  assert.equal(details.open,true)
  assert.deepEqual(calls,[['focus',{preventScroll:true}],['scroll',{behavior:'auto',block:'start'}]])
  scrollToConclusion(root,'missing');scrollToConclusion(undefined,'screen-1')
  assert.equal(calls.length,2)
 }finally{globalThis.window=previous}
})

test('interview conclusions retain the job at their own time across multiple job changes',()=>{
 const detail={snapshot:{job:{title:'当前职位'}},events:[{id:'9007199254740994',eventType:'recommended_job_selected',payload:{previousJobTitle:'最初职位'}},{id:'9007199254740996',eventType:'recommended_job_selected',payload:{previousJobTitle:'中间职位'}}],interviewRecords:['9007199254740993','9007199254740995','9007199254740997'].map(id=>({id,roundLabel:'初面',resultId:'result',conclusionLabel:'拒绝',state:'completed'}))}
 const links=conclusionSummary(detail).filter(link=>link.target.startsWith('interview-'))
 assert.match(links[0].text,/最初职位 · 初面/)
 assert.match(links[1].text,/中间职位 · 初面/)
 assert.match(links[2].text,/当前职位 · 初面/)
})

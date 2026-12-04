import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
for(const path of ['../src/views/recruitment/applications/ScreeningConclusion.vue','../../hr-mobile/src/native/features/ScreeningConclusion.vue']){
const filename=new URL(path,import.meta.url)
const {descriptor}=parse(fs.readFileSync(filename,'utf8'))
const compiled=compileScript(descriptor,{id:'screening-conclusion-test',inlineTemplate:true})
const js=ts.transpileModule(compiled.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const mod={exports:{}}
new Function('require','exports','module',js)(require,mod.exports,mod)
const Conclusion=mod.exports.default
const render=records=>renderToString(createSSRApp({render:()=>h(Conclusion,{records})}))

test('shows the latest screening report directly and excludes other AI kinds and history',async()=>{
 const html=await render([
  {kind:'recommend',state:'succeeded',report:{summary:'其他职位推荐'}},
  {kind:'screen',state:'succeeded',report:{recommendation:'recommend_pass',score:88,summary:'符合岗位要求\n项目经验待核实',missing:['项目规模']}},
  {kind:'screen',state:'succeeded',report:{summary:'旧初筛报告'}}
 ])
 for(const text of ['初筛结论','初筛已完成，待人工复核','建议通过','88 / 100','符合岗位要求','项目经验待核实','项目规模','最终结论以人工复核为准'])assert.ok(html.includes(text),text)
 assert.doesNotMatch(html,/<details|旧初筛报告|其他职位推荐/)
})
test('keeps zero scores and marks reports needing human verification',async()=>{
 const html=await render([{kind:'screen',state:'needs_review',errorMessage:'协作复核发现问题',report:{recommendation:'recommend_review',score:0,summary:'需复核',review:{valid:false,issues:['证据不足']}}}])
 for(const text of ['建议人工核验','0 / 100','报告需核验','协作复核发现问题','证据不足'])assert.ok(html.includes(text),text)
})
test('missing data does not invent a score or a passing conclusion',async()=>{
 const html=await render([{kind:'screen',state:'succeeded',report:{recommendation:'insufficient',score:null,summary:'资料不足'}}])
 assert.match(html,/信息不足/)
 assert.doesNotMatch(html,/参考评分|建议通过/)
 for(const records of [undefined,[],[{kind:'recommend',report:{summary:'职位推荐'}}]])assert.match(await render(records),/尚未发起智能体初筛/)
})
test('pending and failed latest attempts never reuse an earlier successful conclusion',async()=>{
 for(const state of ['pending','running','retry_wait','failed','blocked','unknown','cancelled']){
  const html=await render([{kind:'screen',state,errorMessage:'当前执行提示'},{kind:'screen',state:'succeeded',report:{summary:'历史成功结论',score:99}}])
  assert.match(html,/当前执行提示/)
  assert.doesNotMatch(html,/历史成功结论|参考评分/)
  assert.ok(html.includes(['pending','running','retry_wait'].includes(state)?'初筛尚未完成':'本次暂无可用的初筛结论'))
 }
})
test('model text is escaped before display',async()=>{
 const html=await render([{kind:'screen',state:'succeeded',report:{summary:'<script>alert(1)</script>',missing:['<img src=x onerror=alert(1)>']}}])
 assert.doesNotMatch(html,/<script>|<img/)
 assert.match(html,/&lt;script&gt;/)
 assert.match(html,/&lt;img/)
})

test('separates existing lines, inline numbered points and sentence boundaries without rewriting',async()=>{
 for(const summary of ['1. 专业技能匹配；2. 项目经验不足。3. 建议复核。','一、专业技能匹配\n\n二、项目经验不足','（1）专业技能匹配。（2）项目经验不足。']){
  const html=await render([{kind:'screen',state:'succeeded',report:{summary}}])
  assert.match(html,/class="screening-text"><!--\[--><p>/)
  assert.match(html,/<\/p><p>/)
  assert.ok(html.includes('专业技能匹配'))
  assert.ok(html.includes('项目经验不足'))
 }
 const html=await render([{kind:'screen',state:'succeeded',report:{summary:'拥有3.5年经验，熟悉Vue 3.5，评分80.5分。需要复核。'}}])
 assert.match(html,/<p>拥有3\.5年经验，熟悉Vue 3\.5，评分80\.5分。<\/p><p>需要复核。<\/p>/)
})

}

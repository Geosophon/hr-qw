import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
function load(source,requireModule=require){
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}};new Function('require','exports','module',js)(requireModule,mod.exports,mod)
 return mod.exports
}
const template=load(fs.readFileSync(new URL('../src/views/recruitment/evaluationTemplate.ts',import.meta.url),'utf8'))
const {descriptor}=parse(fs.readFileSync(new URL('../src/views/recruitment/InterviewEvaluationReport.vue',import.meta.url),'utf8'))
const compiled=compileScript(descriptor,{id:'evaluation-report-test',inlineTemplate:true})
const Report=load(compiled.content,name=>name==='./evaluationTemplate'?template:require(name)).default
const render=modelValue=>renderToString(createSSRApp({render:()=>h(Report,{modelValue})}))
const details={version:1,candidateName:'示例候选人',jobTitle:'应用开发',jobResponsibilities:'开发并交付业务应用',communication:'表达清晰',personality:'配合积极',professionalSkills:'能解释设计取舍',jobMatch:'经验相关',learningAbility:'能够验证假设',evaluatorName:'示例面试官',evaluatorTitle:'技术负责人',interviewTime:'2026-10-20T02:00:00Z',suggestedLevel:'T3',suggestedSalaryAmount:15000,suggestedSalaryPeriod:'monthly'}
test('renders a readable report with conclusion score full observations and attribution without form controls',async()=>{
 const html=await render({recommendation:'hire',score:8.5,content:'综合结论第一段\n完整的第二段',evaluationDetails:JSON.stringify(details)})
 for(const text of ['面试评价报告','建议录用','8.5','综合结论第一段\n完整的第二段',...Object.values(details).filter(value=>typeof value==='string'&&!['2026-10-20T02:00:00Z','monthly'].includes(value)),'15000元/月','2026年10月20日 10:00'])assert.ok(html.includes(text),text)
 assert.doesNotMatch(html,/<(?:form|input|textarea|select|button)\b|el-form|el-input|radio|disabled/)
})
test('zero is a score and missing scores remain unscored',async()=>{
 assert.match(await render({recommendation:'reject',score:0}),/>0\.0</)
 for(const score of [undefined,null,NaN]){
  const html=await render({score})
  assert.match(html,/未评分/);assert.doesNotMatch(html,/>0\.0</)
 }
})
test('preserves legacy conclusions and does not invent optional identity or suggestions',async()=>{
 for(const [recommendation,label] of [['pass','通过'],['hold','历史建议：待议'],['review','历史建议：复核']]){
  const html=await render({recommendation,content:'历史评价',evaluationDetails:'invalid json'})
  assert.ok(html.includes(label));assert.match(html,/历史评价/)
  assert.doesNotMatch(html,/应聘人<|建议职级|建议薪资|能力与岗位匹配|评价人：/)
 }
 assert.match(await render({conclusionLabel:'正式通过',conclusion:'pass',score:7}),/正式通过/)
 assert.match(await render({state:'draft',recommendation:'reserve'}),/草稿/)
})
test('stored and model-generated text is escaped and long content is never truncated',async()=>{
 const content='<script>alert(1)</script>\n'+'完整评价'.repeat(300)
 const html=await render({content,evaluationDetails:{...details,communication:'<img src=x onerror=alert(1)>'}})
 assert.doesNotMatch(html,/<script>|<img/)
 assert.match(html,/&lt;script&gt;/);assert.match(html,/&lt;img/)
 assert.ok(html.includes('完整评价'.repeat(300)))
})

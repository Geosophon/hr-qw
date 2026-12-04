import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url),cache=new Map()
function load(file){
 if(cache.has(file))return cache.get(file)
 let source=fs.readFileSync(file,'utf8')
 if(file.endsWith('.vue'))source=compileScript(parse(source,{filename:file}).descriptor,{id:file,inlineTemplate:true}).content
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}}
 new Function('require','exports','module',js)(name=>{
  const target=name.startsWith('@/')?fileURLToPath(new URL('../src/'+name.slice(2),import.meta.url))
   :name.startsWith('@native/')?fileURLToPath(new URL('../../hr-mobile/src/native/'+name.slice(8),import.meta.url))
   :name.startsWith('.')?path.resolve(path.dirname(file),name):undefined
  return target?load(target+(path.extname(target)?'':'.ts')):require(name)
 },mod.exports,mod)
 cache.set(file,mod.exports);return mod.exports
}
const Context=load(fileURLToPath(new URL('../src/views/interviewers/InterviewTaskContext.vue',import.meta.url))).default
async function render(record){const app=createSSRApp({render:()=>h(Context,{record})});app.component('el-empty',{props:['description'],render(){return h('p',this.description)}});app.component('el-tag',{render(){return h('span',this.$slots.default?.())}});app.component('el-button',{render(){return h('button',this.$slots.default?.())}});return renderToString(app)}
test('context sections follow requested order and render closed summaries with complete expandable details',async()=>{
 const html=await render({job:{title:'应用研发'},ai:[{id:'s',kind:'screen',state:'succeeded',report:{recommendation:'recommend_pass',score:86,summary:'符合基本要求。需要进一步核对经历。',strengths:['项目相关'],gaps:['规模待核实']}},{id:'r',kind:'recommend',state:'succeeded',report:{selection:{state:'applied',mode:'manual',jobTitle:'应用研发'},rankings:[{jobId:'j',jobTitle:'应用研发',score:90,summary:'匹配研发经验',strengths:['交付经验'],missing:['在职状态']}]}}],events:[{id:'review',eventType:'human_screen',payload:{decision:'pass'},reason:'已人工核实经历',founderName:'复核人'}],screeningScore:{finalScore:88},interviewRecords:[{id:'i',roundLabel:'初面',mode:'human',state:'completed',resultId:'result',conclusionLabel:'下一轮面试',content:'第一句结论。完整第二段评价。',score:85,evaluationDetails:{communication:'表达清晰'}}]})
 assert.ok(html.indexOf('aria-label="面试过程"')<html.indexOf('aria-label="初筛结论"'))
 assert.ok(html.indexOf('aria-label="初筛结论"')<html.indexOf('aria-label="推荐职位情况"'))
 for(const text of ['下一轮面试','8.5','完整第二段评价','表达清晰','审核通过','已人工核实经历','最终得分：88 / 100','项目相关','规模待核实','已人工选择：应用研发','匹配研发经验','交付经验','在职状态'])assert.ok(html.includes(text),text)
 assert.doesNotMatch(html,/<details[^>]*\bopen\b|选择此岗位并重新初筛|<input|<textarea/)
 assert.ok((html.match(/<summary>/g)||[]).length>=4)
})
test('latest unfinished screen never exposes an older or partial conclusion, and draft interviews have no official result',async()=>{
 const html=await render({ai:[{id:'new',kind:'screen',state:'failed',report:{summary:'不应展示的未完成报告'}},{id:'old',kind:'screen',state:'succeeded',report:{summary:'不应展示的旧结论'}}],events:[{eventType:'human_screen',payload:{decision:'pass'},reason:'旧复核'},{eventType:'screen_requested'}],interviewRecords:[{id:'i',state:'confirmed',content:'不应展示的草稿评价'}]})
 assert.match(html,/初筛未完成/);assert.match(html,/暂无正式结论/);assert.match(html,/暂无职位推荐记录/)
 assert.doesNotMatch(html,/不应展示|旧复核|审核通过/)
})
test('empty and missing context are distinguished, and stored text is escaped',async()=>{
 const empty=await render({ai:[],interviewRecords:[]})
 assert.match(empty,/暂无面试记录/);assert.match(empty,/尚无初筛结论/);assert.match(empty,/暂无职位推荐记录/)
 assert.match(await render({}),/资料尚未加载/)
 const html=await render({ai:[{id:'r',kind:'recommend',state:'succeeded',report:{rankings:[{jobId:'j',jobTitle:'<img src=x>',summary:'<script>alert(1)</script>'}]}}],interviewRecords:[]})
 assert.doesNotMatch(html,/<img|<script/);assert.match(html,/&lt;img/);assert.match(html,/&lt;script/)
})

const NativeContext=load(fileURLToPath(new URL('../../hr-mobile/src/native/features/InterviewTaskContext.vue',import.meta.url))).default
test('native mobile summaries retain full details and hide incomplete screening reports',async()=>{
 const renderNative=record=>renderToString(createSSRApp({render:()=>h(NativeContext,{record})}))
 const html=await renderNative({job:{title:'研发岗位'},ai:[{id:'s',kind:'screen',state:'succeeded',report:{summary:'初筛摘要',missing:['核实经历']}},{id:'r',kind:'recommend',state:'succeeded',report:{rankings:[{jobTitle:'研发岗位',score:90,summary:'推荐完整依据'}]}}],interviewRecords:[{id:'i',state:'completed',roundLabel:'初面',resultId:'x',conclusionLabel:'下一轮面试',content:'面试完整评价',score:85,evaluationDetails:{communication:'表达清晰'}}]})
 for(const text of ['面试过程','初筛结论','推荐职位情况','面试完整评价','8.5','表达清晰','推荐完整依据','核实经历'])assert.ok(html.includes(text),text)
 assert.doesNotMatch(html,/<details[^>]*\bopen\b/)
 const unfinished=await renderNative({ai:[{id:'new',kind:'screen',state:'failed',report:{summary:'不能展示的旧报告'}}],interviewRecords:[]})
 assert.doesNotMatch(unfinished,/不能展示的旧报告/)
})

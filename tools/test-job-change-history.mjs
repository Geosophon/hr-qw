import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'

const require=createRequire(import.meta.url)
const {descriptor}=parse(fs.readFileSync(new URL('../src/views/recruitment/applications/JobChangeHistory.vue',import.meta.url),'utf8'))
const compiled=compileScript(descriptor,{id:'job-change-history-test',inlineTemplate:true})
const js=ts.transpileModule(compiled.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const mod={exports:{}}
new Function('require','exports','module',js)(require,mod.exports,mod)
async function render(props){
  const app=createSSRApp({render:()=>h(mod.exports.default,props)})
  for(const name of ['el-tag','el-empty'])app.component(name,{setup:(_,{slots,attrs})=>()=>h('span',attrs,slots.default?.())})
  return renderToString(app)
}
const first={id:'1',eventType:'recommended_job_selected',foundTime:'2026-10-19T01:00:00Z',founderName:'招聘同事',reason:'人工选择推荐岗位，重新初筛',payload:{executionId:'9007199254740993',selectionMode:'manual',previousJobId:'10',previousJobTitle:'原职位',previousJobVersionId:'100',jobId:'20',jobTitle:'新职位',jobVersionId:'200',screenExecutionId:'9007199254740999'}}

test('shows immutable before and after titles, versions, actor, Shanghai time and task references',async()=>{
  const html=await render({events:[first]})
  for(const text of ['原职位 → 新职位','人工选择','招聘同事','09:00:00','发布版本：100','发布版本：200','9007199254740993','9007199254740999',first.reason])assert.ok(html.includes(text),text)
})
test('keeps every change newest first and distinguishes automatic and same-job selections',async()=>{
  const second={...first,id:'2',payload:{...first.payload,selectionMode:'auto',previousJobId:'20',previousJobTitle:'新职位',jobTitle:'当前职位',selectedBy:{name:'推荐发起人'}}}
  const events=[first,{id:'ignored',eventType:'screen_requested'},second]
  const html=await render({events})
  assert.ok(html.indexOf('新职位 → 当前职位')<html.indexOf('原职位 → 新职位'))
  for(const text of ['（2次）','自动选择','发起人：推荐发起人','重新选择当前职位并重新初筛'])assert.ok(html.includes(text),text)
  assert.equal(events[0],first)
})
test('legacy records resolve titles only from their associated recommendation and otherwise show exact IDs',async()=>{
  const legacy={...first,payload:{executionId:'old',selectionMode:'manual',previousJobId:'9007199254740993',jobId:'9007199254740994'}}
  const records=[{id:'different',kind:'recommend',report:{rankings:[{jobId:'9007199254740993',jobTitle:'无关推荐中的职位名'}]}},{id:'old',kind:'recommend',report:{rankings:[{jobId:'9007199254740994',jobTitle:'历史目标职位'}]}}]
  const html=await render({events:[legacy],records})
  assert.ok(html.includes('职位（ID：9007199254740993） → 历史目标职位'))
  assert.ok(!html.includes('无关推荐中的职位名'))
})
test('uses stored job snapshots and escapes historical text',async()=>{
  const event={...first,payload:{selectionMode:'auto',previousJobSnapshot:{title:'<script>before</script>'},jobSnapshot:{title:'快照中的职位'}}}
  const html=await render({events:[event]})
  assert.ok(html.includes('&lt;script&gt;before&lt;/script&gt; → 快照中的职位'))
  assert.ok(!html.includes('<script>'))
})
test('unapplied recommendations and other events do not become job changes',async()=>{
  const html=await render({events:[{eventType:'submitted'}],records:[{kind:'recommend',report:{selection:{state:'manual_required'}}}]})
  assert.ok(html.includes('暂无职位变更记录'))
  assert.ok(!html.includes('class="job-change"'))
})
test('direct manual selection shows stored job changes without a recommendation execution',async()=>{
 const event={...first,reason:'人工直接选择岗位，重新初筛',payload:{...first.payload,source:'direct',executionId:null}}
 const html=await render({events:[event],records:[]})
 for(const text of ['原职位 → 新职位','人工选择',event.reason,'9007199254740999'])assert.ok(html.includes(text),text)
 assert.ok(!html.includes('关联推荐'))
})

test('rejected progress and immutable job details can be inspected after another selection',async()=>{
 const event={...first,payload:{...first.payload,previousState:'closed',previousRoundNo:2,previousJobSnapshot:{title:'原职位',location:'上海',responsibilities:'原岗位职责',requirements:'原岗位要求'},jobSnapshot:{title:'新职位',responsibilities:'新岗位职责',requirements:'新岗位要求'}}}
 const html=await render({events:[event]})
 for(const text of ['变更前进度','已拒绝/关闭','第2轮面试','查看变更前后职位资料','原岗位职责','原岗位要求','新岗位职责','新岗位要求','上海'])assert.ok(html.includes(text),text)
})

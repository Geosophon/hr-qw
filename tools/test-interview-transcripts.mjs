import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
const {descriptor}=parse(fs.readFileSync(new URL('../src/views/recruitment/InterviewTranscripts.vue',import.meta.url),'utf8'))
const compiled=ts.transpileModule(compileScript(descriptor,{id:'interview-transcripts-test',inlineTemplate:true}).content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const mod={exports:{}}
new Function('require','exports','module',compiled)(require,mod.exports,mod)
const render=records=>renderToString(createSSRApp({render:()=>h(mod.exports.default,{records})}))
test('record view preserves imported and pasted text and exposes prior generation versions',async()=>{
  const pasted='面试官：介绍一下项目\n应聘者：'+ '完整回答'.repeat(2000)
  const imported='# 面试会议转写\n面试官：如何排查慢查询？\n应聘者：先查看执行计划。'
  const html=await render([{id:'2',interviewerName:'面试官甲',foundTime:'2026-10-21T06:00:00Z',transcript:pasted},{id:'1',interviewerName:'面试官乙',foundTime:'2026-10-20T06:00:00Z',transcript:imported}])
  for(const text of [pasted,imported,'面试官甲','面试官乙','面试文字转写记录'])assert.ok(html.includes(text),text.slice(0,30))
  assert.equal((html.match(/<details\b/g)||[]).length,2)
  assert.equal((html.match(/<details[^>]*\bopen/g)||[]).length,1)
  assert.doesNotMatch(html,/<(?:textarea|input|button)\b/)
})
test('stored transcript markup is rendered as escaped text',async()=>{
  const html=await render([{id:'1',transcript:'<script>alert(1)</script>\n<img src=x onerror=alert(1)>'}])
  assert.doesNotMatch(html,/<script|<img/)
  assert.match(html,/&lt;script&gt;/)
  assert.match(html,/&lt;img/)
})
test('missing historical inputs show a clear empty state without inventing a transcript',async()=>{
  for(const records of [undefined,[]]){
    const html=await render(records)
    assert.match(html,/暂无已保存的文字转写记录/)
    assert.match(html,/提交 AI 评价时保存/)
    assert.doesNotMatch(html,/<pre\b/)
  }
})

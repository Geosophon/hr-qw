import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
const require=createRequire(import.meta.url)
const base=new URL('../src/views/recruitment/applications/',import.meta.url)
const source=fs.readFileSync(new URL('screeningScores.ts',base),'utf8')
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
function moduleFor(source,loader=require){const mod={exports:{}};new Function('require','exports','module',transpile(source))(loader,mod.exports,mod);return mod.exports}
const scores=moduleFor(source)
test('optional adjustment preserves existing score and zero is a valid new score',()=>{
 assert.deepEqual(scores.adjustmentInput(scores.emptyAdjustment()),{})
 assert.equal(scores.adjustmentError(scores.emptyAdjustment(),80),undefined)
 const form={enabled:true,score:0,reason:'  经核对相关经验不符合岗位  '}
 assert.equal(scores.adjustmentError(form,80),undefined)
 assert.deepEqual(scores.adjustmentInput(form),{score:0,scoreReason:'经核对相关经验不符合岗位'})
 assert.equal(scores.adjustmentError({...form,score:100},80),undefined)
})
test('validates range precision required reason and unchanged score',()=>{
 for(const score of [undefined,null,NaN,Infinity,-1,101,80.01])assert.match(scores.adjustmentError({enabled:true,score,reason:'依据'},50),/评分须/)
 assert.match(scores.adjustmentError({enabled:true,score:80,reason:'依据'},'80.0'),/相同/)
 assert.match(scores.adjustmentError({enabled:true,score:80,reason:'  '},50),/填写改分理由/)
 assert.match(scores.adjustmentError({enabled:true,score:80,reason:'字'.repeat(2001)},50),/最多2000/)
})
const filename=new URL('ScreeningScorePanel.vue',base)
const {descriptor}=parse(fs.readFileSync(filename,'utf8'))
const compiled=compileScript(descriptor,{id:'screening-score-panel-test',inlineTemplate:true})
const Panel=moduleFor(compiled.content,id=>id==='@skzz/libs-base'?{useDataService:()=>({})}:id==='./ScoreAdjustmentFields.vue'?{default:{render:()=>null}}:id==='./screeningScores'?scores:require(id)).default
async function render(scoring){const app=createSSRApp({render:()=>h(Panel,{record:{id:'1',revision:2,screeningScore:scoring},menu:'applicationList'})});app.component('zz-button',{props:['btn'],render(){return h('button',this.btn.label)}});app.component('el-button',{render(){return h('button',this.$slots.default?.())}});return renderToString(app)}
test('detail displays original final score and complete escaped history',async()=>{
 const html=await render({initialScore:80,finalScore:0,canAdjust:true,history:[{id:'10',payload:{initialScore:80,previousScore:80,score:0},reason:'<script>内部核对</script>',founderName:'复核员',foundTime:'2026-10-21T01:00:00Z'}]})
 for(const text of ['初筛分：80','最终得分：0','80 → 0 分','调整评分','复核员','2026','内部核对'])assert.ok(html.includes(text),text)
 assert.doesNotMatch(html,/<script>/)
})
test('arranged interview hides adjustment entry and missing scores remain empty',async()=>{
 const html=await render({initialScore:null,finalScore:null,canAdjust:false,lockedReason:'已安排面试，评分已锁定',history:[]})
 for(const text of ['初筛分：—','最终得分：—','已安排面试，评分已锁定','暂无改分记录'])assert.ok(html.includes(text),text)
 assert.doesNotMatch(html,/调整评分/)
})

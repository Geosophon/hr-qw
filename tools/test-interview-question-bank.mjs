import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRenderer,h} from 'vue'
import ts from 'typescript'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),tick=()=>new Promise(resolve=>setImmediate(resolve))
const renderer=createRenderer({createElement:()=>({}),createText:()=>({}),createComment:()=>({}),insert(){},remove(){},setText(){},setElementText(){},parentNode(){return null},nextSibling(){return null},patchProp(){}})
for(const [name,file] of [['PC','../src/domain/interviewQuestionBank.ts'],['mobile','../../hr-mobile/src/native/domain/interviewQuestionBank.ts']]){
 const mod={exports:{}};new Function('require','exports','module',ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(require,mod.exports,mod)
 test(name+' filters with historical job IDs, paginates and reads answers only through detail',async()=>{
  const requests=[];let vm
  const app=renderer.createApp({setup(){vm=mod.exports.useInterviewQuestionBank(async(action,input)=>{requests.push({action,...input});if(action==='jobs')return [{value:'closed-job',label:'已停招职位'}];if(action==='detail')return {id:input.id,job:{id:'closed-job',title:'已停招职位'},text:'题干',reference:'完整答案'};return {rows:[{id:String(input.page),job:{id:input.jobId||'job',title:'职位'}}],total:40}});return()=>h('div')}});app.mount({});await tick()
  try{vm.condition.value={jobId:'closed-job',difficulty:'hard',dimension:'practice',keyword:'锁'};await vm.load(true);assert.equal(requests.at(-1).jobId,'closed-job');assert.equal(vm.jobs.value[0].label,'已停招职位');await vm.more();assert.deepEqual(vm.rows.value.map(q=>q.id),['1','2']);await vm.detail(vm.rows.value[0]);assert.equal(vm.record.value.reference,'完整答案');assert.ok(requests.every(r=>['list','jobs','detail'].includes(r.action)))}finally{app.unmount()}
 })
}

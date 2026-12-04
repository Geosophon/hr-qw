import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {createRenderer,h} from 'vue'
const require=createRequire(import.meta.url)
export function loadDomain(url){const source=fs.readFileSync(url,'utf8'),mod={exports:{}};new Function('require','exports','module',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(require,mod.exports,mod);return mod.exports}
const renderer=createRenderer({createElement:()=>({}),createText:()=>({}),createComment:()=>({}),insert(){},remove(){},setText(){},setElementText(){},parentNode(){return null},nextSibling(){return null},patchProp(){}})
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const q=(id,text)=>({id,job:{id:'job-1',title:'研发职位'},text,reference:'参考答案',dimension:'professional',difficulty:'medium',seconds:120})
for(const [name,path] of [['PC','../src/domain/interviewQuestions.ts'],['mobile','../../hr-mobile/src/native/domain/interviewQuestions.ts']]){
 const domain=loadDomain(new URL(path,import.meta.url))
 test(name+' preserves edited answers and job through new batches, selection and confirmation retry',async()=>{
  let controller,fail=true,generateCount=0
  const requests=[];let server={draftId:'draft',revision:0,draftRevision:1,editable:true,durationMinutes:30,questions:[],data:{config:{count:2,difficulty:'medium',requirements:'核实项目'},candidates:[q('a','问题A'),q('b','问题B')],basket:[]},progress:{state:'idle'}}
  const request=async(action,extra={})=>{extra=JSON.parse(JSON.stringify(extra));requests.push({action,...structuredClone(extra)});if(action==='workspace')return structuredClone(server)
   if(action==='saveDraft'){assert.equal(extra.expectedDraftRevision,server.draftRevision);server={...server,draftRevision:server.draftRevision+1,data:structuredClone(extra.data)};return structuredClone(server)}
   if(action==='generate'){generateCount++;server={...server,draftRevision:server.draftRevision+1,progress:{state:'queued',callId:'call'}};return server.progress}
   if(action==='status'){server={...server,draftRevision:server.draftRevision+1,data:{...server.data,candidates:[q('c','新的一批')]},progress:{state:'succeeded',callId:'call'}};return server.progress}
   if(action==='confirm'){if(fail){fail=false;throw new Error('响应丢失')}server={...server,revision:1,questions:domain.selectedQuestions(server.data.basket,extra.selectedIds)};return {revision:server.revision,questions:structuredClone(server.questions)}}
  }
  const app=renderer.createApp({setup(){controller=domain.useInterviewQuestions(request);return()=>h('div')}});app.mount({});await tick()
  try{
   controller.candidates.value[0].reference='人工修改后的答案';controller.edit();controller.choose(controller.candidates.value[0]);controller.choose(controller.candidates.value[1]);assert.equal(controller.basket.value.length,2)
   controller.candidates.value[0].reference='选用后继续改候选，不应覆盖篮内答案';controller.selected.value=['a']
   await controller.generate();assert.equal(generateCount,1);assert.equal(controller.basket.value[0].reference,'人工修改后的答案');assert.equal(controller.basket.value[0].job.id,'job-1');assert.equal(controller.active.value,true)
   await controller.refresh();assert.equal(controller.candidates.value[0].id,'c');assert.deepEqual(controller.basket.value.map(q=>q.id),['a','b']);assert.deepEqual(controller.selected.value,['a'])
   controller.choose(controller.candidates.value[0]);controller.move(2,-1);controller.selected.value=['c','a'];controller.setMinutes(controller.basket.value[0],1.5);assert.equal(controller.basket.value[0].seconds,90);assert.equal(domain.questionMinutes(90),1.5);await controller.confirm();assert.match(controller.error.value,/响应丢失/);assert.equal(controller.basket.value.length,3);assert.equal(controller.candidates.value.length,1)
   await controller.confirm();const confirmations=requests.filter(r=>r.action==='confirm');assert.equal(confirmations.length,2);assert.equal(confirmations[0].requestKey,confirmations[1].requestKey);assert.deepEqual(confirmations[1].selectedIds,['a','c']);assert.equal(controller.work.value.questions[0].reference,'人工修改后的答案');assert.deepEqual(controller.work.value.questions.map(q=>q.job.id),['job-1','job-1'])
   assert.deepEqual(controller.candidates.value,[]);assert.deepEqual(server.data.candidates,[]);assert.equal(controller.dirty.value,false);assert.equal(controller.basket.value.length,3)
   await controller.load();assert.deepEqual(controller.candidates.value,[]);assert.equal(controller.work.value.questions.length,2)
   await controller.generate();await controller.refresh();assert.equal(controller.candidates.value.length,1);assert.equal(controller.work.value.questions.length,2)
  }finally{app.unmount()}
 })
 test(name+' preserves confirmed questions when retiring candidates fails and can retry saving',async()=>{
  let controller,failSave=true
  let server={draftId:'draft',revision:0,draftRevision:1,editable:true,durationMinutes:30,questions:[],data:{config:{count:1,difficulty:'medium',requirements:''},candidates:[q('a','问题A')],basket:[q('a','问题A')]},progress:{state:'idle'}}
  const request=async(action,extra={})=>{
   if(action==='workspace')return structuredClone(server)
   if(action==='confirm'){server={...server,revision:1,questions:structuredClone(server.data.basket)};return {revision:1,questions:structuredClone(server.questions)}}
   if(action==='saveDraft'){assert.equal(extra.expectedDraftRevision,server.draftRevision);if(failSave){failSave=false;throw new Error('草稿写入失败')}server={...server,draftRevision:2,data:structuredClone(JSON.parse(JSON.stringify(extra.data)))};return structuredClone(server)}
  }
  const app=renderer.createApp({setup(){controller=domain.useInterviewQuestions(request);return()=>h('div')}});app.mount({});await tick()
  try{
   await controller.confirm();assert.equal(controller.work.value.questions.length,1);assert.equal(controller.work.value.revision,1);assert.deepEqual(controller.candidates.value,[]);assert.equal(controller.dirty.value,true);assert.match(controller.error.value,/已确认.*保存草稿/);assert.match(controller.notice.value,/已确认/)
   await controller.saveDraft();assert.equal(controller.dirty.value,false);assert.deepEqual(server.data.candidates,[]);await controller.load();assert.equal(controller.work.value.questions.length,1);assert.deepEqual(controller.candidates.value,[])
  }finally{app.unmount()}
 })
 test(name+' bounds reorder operations and filters unknown selection IDs',()=>{
  const rows=[q('a','A'),q('b','B')];domain.moveQuestion(rows,0,-1);assert.deepEqual(rows.map(q=>q.id),['a','b']);domain.moveQuestion(rows,0,1);assert.deepEqual(rows.map(q=>q.id),['b','a']);assert.equal(domain.selectedQuestions(rows,['unknown']).length,0)
 })
}

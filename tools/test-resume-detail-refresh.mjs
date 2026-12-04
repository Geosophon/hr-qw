import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ref,watch,effectScope} from 'vue'
import ts from 'typescript'

const sources=['../src/views/recruitment/RecruitmentBoard.vue','../../hr-mobile/src/native/logic/views/recruitment/RecruitmentBoard.state.js']
function harness(path){
 const source=readFileSync(new URL(path,import.meta.url),'utf8')
 const snippet=source.slice(source.indexOf('const detailRefreshing'),source.indexOf('async function action('))
 const code=ts.transpileModule(snippet,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
 const detail=ref({id:'1',state:'resume_pending',snapshot:{resumeText:''}}),detailOpen=ref(false),props={kind:'applications'}
 const timers=new Map(),requests=[],errors=[],cleanup=[];let timerId=0
 const service={button:()=>({query:()=>new Promise((resolve,reject)=>requests.push({resolve,reject}))})}
 const scope=effectScope()
 scope.run(()=>new Function('ref','watch','onBeforeUnmount','setInterval','clearInterval','detail','detailOpen','props','service','payload','ElMessage',code)(
  ref,watch,fn=>cleanup.push(fn),(fn,ms)=>{assert.equal(ms,2000);timers.set(++timerId,fn);return timerId},id=>timers.delete(id),detail,detailOpen,props,service,value=>value,{error:message=>errors.push(message)}))
 return {detail,detailOpen,timers,requests,errors,settle:()=>new Promise(resolve=>setImmediate(resolve)),tick(){for(const fn of timers.values())fn()},dispose(){cleanup.forEach(fn=>fn());scope.stop()}}
}
for(const source of sources){
 test(`${source}: completion refreshes the open snapshot and stops polling`,async()=>{
  const h=harness(source)
  try{
   assert.equal(h.timers.size,0);h.detailOpen.value=true;assert.equal(h.timers.size,1)
   h.tick();h.tick();assert.equal(h.requests.length,1,'requests must not overlap')
   h.requests[0].resolve({id:'1',state:'screening_pending',snapshot:{resumeText:'已解析简历',resumeData:{baseInfo:{name:'合成候选人'}}}})
   await h.settle()
   assert.equal(h.detail.value.snapshot.resumeText,'已解析简历')
   assert.equal(h.detail.value.snapshot.resumeData.baseInfo.name,'合成候选人')
   assert.equal(h.timers.size,0)
  }finally{h.dispose()}
 })
 test(`${source}: closing, switching and unmounting stop polling and ignore stale results`,async()=>{
  const h=harness(source)
  try{
   h.detailOpen.value=true;h.tick();h.detailOpen.value=false;assert.equal(h.timers.size,0)
   h.requests[0].resolve({id:'1',state:'screening_pending'});await h.settle()
   assert.equal(h.detail.value.state,'resume_pending')
   h.detailOpen.value=true;h.tick();h.detail.value={id:'2',state:'resume_pending'}
   h.requests[1].resolve({id:'1',state:'screening_pending'});await h.settle()
   assert.equal(h.detail.value.id,'2');assert.equal(h.timers.size,1)
   h.dispose();assert.equal(h.timers.size,0)
  }finally{h.dispose()}
 })
 test(`${source}: transient failure retries quietly; manual processing stops polling`,async()=>{
  const h=harness(source)
  try{
   h.detailOpen.value=true;h.tick();h.requests[0].reject(new Error('temporary failure'));await h.settle()
   assert.deepEqual(h.errors,[]);assert.equal(h.timers.size,1)
   h.tick();h.requests[1].resolve({id:'1',state:'resume_manual'});await h.settle()
   assert.equal(h.timers.size,0)
  }finally{h.dispose()}
 })
}

import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {effectScope,reactive,ref} from 'vue'
const require=createRequire(import.meta.url)
const read=file=>fs.readFileSync(new URL(file,import.meta.url),'utf8')
function planner(client){
 const calls=[],pending=[]
 const service={button:()=>({query:input=>{calls.push(input['schedule.applications']);return new Promise((resolve,reject)=>pending.push({resolve:body=>resolve({'schedule.applications':{data:body}}),reject}))}})}
 const resolve=name=>name==='vue'?{...require('vue'),onBeforeUnmount(){}}:name==='@vueuse/core'?{useWindowSize:()=>({width:ref(1024)})}:name==='@skzz/libs-base'?{dataset:(r,key)=>r[key],useDataService:()=>service}:name==='@native/services/client'?{useDataService:()=>service}:{}
 let source=read(client==='pc'?'../src/views/interviewers/SchedulingPanel.vue':'../../hr-mobile/src/native/logic/views/interviewers/SchedulingPanel.state.js')
 if(client==='pc')source=source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]+'\nreturn {loadCandidates,candidates,total,candidatePage,candidatePageSize,keyword,stage,error}'
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}},scope=effectScope()
 const vm=scope.run(()=>reactive(client==='pc'?new Function('require','exports','module','defineProps','defineEmits',code)(resolve,mod.exports,mod,()=>({open:false}),()=>()=>{}):(new Function('require','exports','module',code)(resolve,mod.exports,mod),mod.exports.useBusinessState({open:false}))))
 return {vm,calls,pending,stop:()=>scope.stop()}
}
for(const client of ['pc','mobile']){
 test(`${client}: default page size, server totals and filter reset use one paginated result`,async()=>{
  const {vm,calls,pending,stop}=planner(client)
  try{
   let request=vm.loadCandidates()
   assert.deepEqual(calls.at(-1),{page:1,pageSize:10,keyword:''})
   pending.at(-1).resolve({rows:[{id:'1'}],total:'113'});await request
   assert.equal(vm.total,113);assert.deepEqual(vm.candidates,[{id:'1'}])
   for(const size of [10,20,30,50,100]){
    vm.candidatePage=3;vm.candidatePageSize=size;vm.keyword='合成';vm.stage='waiting_interview:2'
    request=vm.loadCandidates(true)
    assert.deepEqual(calls.at(-1),{page:1,pageSize:size,keyword:'合成',state:'waiting_interview',roundNo:2})
    pending.at(-1).resolve({rows:[],total:0});await request
    assert.equal(vm.candidatePage,1);assert.equal(vm.total,0)
   }
   vm.candidatePage=2;request=vm.loadCandidates()
   assert.equal(calls.at(-1).page,2);pending.at(-1).resolve({rows:[],total:113});await request
   assert.equal(vm.total,113)
  }finally{stop()}
 })
 test(`${client}: stale search cannot overwrite current rows and count; failures clear stale count`,async()=>{
  const {vm,pending,stop}=planner(client)
  try{
   const old=vm.loadCandidates();vm.keyword='新查询';const current=vm.loadCandidates(true)
   pending[1].resolve({rows:[{id:'new'}],total:1});await current
   pending[0].resolve({rows:[{id:'old'}],total:113});await old
   assert.equal(vm.total,1);assert.equal(vm.candidates[0].id,'new')
   const failed=vm.loadCandidates();pending.at(-1).reject(new Error('查询失败'));await failed
   assert.equal(vm.total,0);assert.deepEqual(vm.candidates,[])
  }finally{stop()}
 })
}

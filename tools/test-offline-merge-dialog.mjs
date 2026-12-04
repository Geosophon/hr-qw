import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createRenderer,nextTick} from 'vue'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'

const require=createRequire(import.meta.url)
const {descriptor}=parse(fs.readFileSync(new URL('../src/views/recruitment/applications/OfflineMergeDialog.vue',import.meta.url),'utf8'))
const compiled=compileScript(descriptor,{id:'offline-merge-dialog-test'})
const js=ts.transpileModule(compiled.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const preview=()=>({requestKey:'synthetic-merge',records:[{id:'1',expectedRevision:1},{id:'2',expectedRevision:1}],pages:[{assetId:'a',fileName:'a.png'},{assetId:'b',fileName:'b.png'}],resumes:[{id:'1',jobTitle:'主职位'},{id:'2',jobTitle:'其他职位'}]})
const settle=async()=>{await Promise.resolve();await nextTick();await Promise.resolve()}
function mount(query=async input=>input.action==='mergePreview'?preview():{id:'1'}){
 const requests=[],messages=[],mod={exports:{}}
 const resolve=id=>{
  if(id==='@skzz/libs-base')return {dataset:(response,key)=>response[key],useDataService:()=>({button:()=>({query:async payload=>{const input=payload['offline.prepare'];requests.push(input);return {'offline.prepare':{data:await query(input)}}}})})}
  if(id==='element-plus')return {ElMessage:Object.fromEntries(['info','success','error'].map(key=>[key,value=>messages.push(value)]))}
  if(id.endsWith('.vue'))return {}
  return require(id)
 }
 new Function('require','exports','module',js)(resolve,mod.exports,mod)
 const Component=mod.exports.default
 let vm
 const renderer=createRenderer({createComment:()=>({}),insert:()=>{},remove:()=>{},parentNode:()=>null,nextSibling:()=>null})
 const app=renderer.createApp({props:Component.props,emits:Component.emits,setup(props,context){vm=Component.setup(props,context);return ()=>null}},{modelValue:true,records:[{id:'1',title:'主职位'},{id:'2',title:'其他职位'}]})
 app.mount({})
 return {get vm(){return vm},requests,messages,close:()=>app.unmount()}
}

test('an already open dialog loads its preview immediately, including after remount',async()=>{
 const h=mount()
 try{await settle();assert.equal(h.requests[0].action,'mergePreview');assert.equal(h.vm.pages.value.length,2);assert.equal(h.vm.loading.value,false);assert.equal(h.vm.canMerge.value,false);assert.match(h.vm.pendingReason.value,/主简历/)}finally{h.close()}
})

test('failed or missing previews block submission with feedback and allow retry',async()=>{
 let fail=true
 const h=mount(async()=>{if(fail)throw new Error('合成预览失败');return preview()})
 try{
  await settle();h.vm.primaryOfflineId.value='1';h.vm.confirmed.value=true
  assert.equal(h.vm.canMerge.value,false)
  await h.vm.merge()
  assert.match(h.messages.at(-1),/重新检查/)
  assert.equal(h.requests.some(input=>input.action==='merge'),false)
  fail=false;await h.vm.load();assert.equal(h.vm.pages.value.length,2);assert.equal(h.vm.error.value,'')
 }finally{h.close()}
})

test('requires a primary and page confirmation, resets confirmation on reorder, and submits once',async()=>{
 let finish
 const h=mount(async input=>input.action==='mergePreview'?preview():new Promise(resolve=>{finish=resolve}))
 try{
  await settle();await h.vm.merge();assert.match(h.messages.at(-1),/主简历/)
  h.vm.primaryOfflineId.value='2';await h.vm.merge();assert.match(h.messages.at(-1),/勾选/)
  h.vm.confirmed.value=true;h.vm.move(0,1);assert.equal(h.vm.confirmed.value,false)
  h.vm.confirmed.value=true;assert.equal(h.vm.canMerge.value,true)
  const first=h.vm.merge();await h.vm.merge()
  const sent=h.requests.filter(input=>input.action==='merge')
  assert.equal(sent.length,1);assert.equal(sent[0].primaryOfflineId,'2');assert.deepEqual(sent[0].assetIds,['b','a'])
  assert.equal(h.vm.canMerge.value,false)
  finish({id:'2'});await first;assert.equal(h.vm.saving.value,false)
 }finally{h.close()}
})

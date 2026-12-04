import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createRenderer,nextTick} from 'vue'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
const {descriptor}=parse(fs.readFileSync(new URL('../src/components/resume/ResumePageOrder.vue',import.meta.url),'utf8'))
const code=ts.transpileModule(compileScript(descriptor,{id:'resume-page-order-test'}).content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const preview=()=>({offlineId:'9007199254740993',assetId:'root',expectedRevision:4,expectedApplicationRevision:7,pages:[{assetId:'a',fileName:'a.png'},{assetId:'b',fileName:'b.png'}]})
const settle=async()=>{await nextTick();await Promise.resolve();await nextTick()}
function mount(query=async()=>preview()){
 const requests=[],messages=[],events=[],mod={exports:{}}
 new Function('require','exports','module',code)(id=>{
  if(id==='@skzz/libs-base')return {dataset:(result,key)=>result[key],useDataService:()=>({button:()=>({query:async payload=>{const input=payload['offline.prepare'];requests.push(input);return {'offline.prepare':{data:await query(input)}}}})})}
  if(id==='element-plus')return {ElMessage:{info:value=>messages.push(value),success:value=>messages.push(value)}}
  if(id.endsWith('.vue'))return {}
  return require(id)
 },mod.exports,mod)
 const Component=mod.exports.default;let vm
 const renderer=createRenderer({createComment:()=>({}),insert:()=>{},remove:()=>{},parentNode:()=>null,nextSibling:()=>null})
 const app=renderer.createApp({props:Component.props,setup(props,context){vm=Component.setup(props,{...context,emit:event=>events.push(event)});return ()=>null}},{order:{offlineId:'9007199254740993',expectedRevision:1}})
 app.mount({});return {get vm(){return vm},requests,messages,events,close:()=>app.unmount()}
}
test('loads the latest manifest and requires an actual change plus fresh confirmation',async()=>{
 const h=mount()
 try{
  h.vm.open.value=true;await settle()
  assert.equal(h.requests[0].offlineId,'9007199254740993');assert.equal(h.vm.manifest.value.expectedRevision,4)
  assert.equal(h.vm.canSave.value,false)
  h.vm.confirmed.value=true;h.vm.move(0,1)
  assert.equal(h.vm.confirmed.value,false);assert.equal(h.vm.canSave.value,false)
  h.vm.confirmed.value=true;assert.equal(h.vm.canSave.value,true)
  h.vm.move(1,0);assert.equal(h.vm.dirty.value,false)
 }finally{h.close()}
})
test('sends exact page IDs and source revisions only once while saving',async()=>{
 let finish
 const h=mount(async input=>input.action==='pageOrderPreview'?preview():new Promise(resolve=>{finish=resolve}))
 try{
  h.vm.open.value=true;await settle();h.vm.move(0,1);h.vm.confirmed.value=true
  const first=h.vm.save();await h.vm.save()
  const sent=h.requests.filter(input=>input.action==='reorderPages')
  assert.equal(sent.length,1);assert.deepEqual(sent[0].assetIds,['b','a']);assert.equal(sent[0].expectedRevision,4);assert.equal(sent[0].expectedApplicationRevision,7)
  finish({id:'9007199254740993'});await first;assert.equal(h.vm.open.value,false);assert.ok(h.events.includes('saved'))
 }finally{h.close()}
})
test('failed preview and abandoned requests cannot enable an empty or stale save',async()=>{
 let fail=true,finish
 const h=mount(async()=>{if(fail)throw new Error('合成页序错误');return new Promise(resolve=>{finish=resolve})})
 try{
  h.vm.open.value=true;await settle();assert.match(h.vm.error.value,/合成页序错误/);assert.equal(h.vm.canSave.value,false)
  await h.vm.save();assert.equal(h.requests.length,1);assert.ok(h.messages.length)
  fail=false;const loading=h.vm.load();h.vm.open.value=false;await nextTick();finish(preview());await loading
  assert.equal(h.vm.manifest.value,undefined);assert.equal(h.vm.canSave.value,false)
 }finally{h.close()}
})

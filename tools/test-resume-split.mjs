import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createRenderer,nextTick} from 'vue'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
const {descriptor}=parse(fs.readFileSync(new URL('../src/components/resume/ResumeSplitDialog.vue',import.meta.url),'utf8'))
const code=ts.transpileModule(compileScript(descriptor,{id:'resume-split-test'}).content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const preview=()=>({offlineId:'9007199254740993',assetId:'original',expectedRevision:4,expectedApplicationRevision:7,parseId:'parse',parseRevision:3,requestKey:'stable-key',pages:[{key:'a',assetId:'a',fileName:'a.png'},{key:'b',assetId:'b',fileName:'b.png'},{key:'c',assetId:'c',fileName:'c.png'}],files:[]})
const settle=async()=>{await nextTick();await Promise.resolve();await nextTick()}
function mount(query=async()=>preview()){
 const requests=[],messages=[],events=[],mod={exports:{}}
 new Function('require','exports','module',code)(id=>{
  if(id==='@skzz/libs-base')return {dataset:(result,key)=>result[key],useDataService:()=>({button:()=>({query:async payload=>{const key=payload['offline.prepare']?'offline.prepare':'offline.detail',input=payload[key];requests.push(input);return {[key]:{data:await query(input)}}}})})}
  if(id==='element-plus')return {ElMessage:{info:value=>messages.push(value),success:value=>messages.push(value)}}
  if(id.includes('domain/resumePreview'))return {resumePreviewFiles:record=>record.pages||[]}
  if(id.endsWith('.vue'))return {}
  return require(id)
 },mod.exports,mod)
 const Component=mod.exports.default;let vm
 const renderer=createRenderer({createComment:()=>({}),insert:()=>{},remove:()=>{},parentNode:()=>null,nextSibling:()=>null})
 const app=renderer.createApp({props:Component.props,setup(props,context){vm=Component.setup(props,{...context,emit:(...args)=>events.push(args)});return ()=>null}},{split:{offlineId:'9007199254740993'}})
 app.mount({});return {get vm(){return vm},requests,messages,events,close:()=>app.unmount()}
}
test('requires nonempty groups and fresh confirmation after grouping and ordering',async()=>{
 const h=mount();try{
  h.vm.open.value=true;await settle();h.vm.confirmed.value=true;assert.equal(h.vm.canSave.value,false)
  h.vm.assign('b',2);assert.equal(h.vm.confirmed.value,false);h.vm.confirmed.value=true;assert.equal(h.vm.canSave.value,true)
  h.vm.move(2,0);assert.deepEqual(h.vm.groups.value,[['c','a'],['b']]);assert.equal(h.vm.confirmed.value,false)
  h.vm.eachPage();assert.deepEqual(h.vm.groups.value,[['c'],['a'],['b']]);h.vm.removeGroup(2);assert.deepEqual(h.vm.groups.value,[['c','a'],['b']])
 }finally{h.close()}
})
test('sends source revisions exact groups and stable retry key only once while saving',async()=>{
 let finish;const h=mount(async input=>input.action==='splitPreview'?preview():new Promise(resolve=>{finish=resolve}))
 try{
  h.vm.open.value=true;await settle();h.vm.assign('b',2);h.vm.move(2,0);h.vm.confirmed.value=true
  const pending=h.vm.save();await h.vm.save();const sent=h.requests.filter(input=>input.action==='split')
  assert.equal(sent.length,1);assert.deepEqual(sent[0].groups,[['c','a'],['b']]);assert.equal(sent[0].expectedRevision,4);assert.equal(sent[0].expectedApplicationRevision,7);assert.equal(sent[0].parseRevision,3);assert.equal(sent[0].requestKey,'stable-key');assert.equal(sent[0].offlineId,'9007199254740993')
  finish({count:2,ids:['9007199254740993','9007199254740994']});await pending
  assert.equal(h.vm.open.value,false);assert.deepEqual(h.events,[['saved',['9007199254740993','9007199254740994']]])
 }finally{h.close()}
})
test('failed save keeps exact request and abandoned or failed previews cannot save',async()=>{
 let failSave=true;const h=mount(async input=>{if(input.action==='splitPreview')return preview();if(failSave)throw new Error('合成冲突');return {count:2,ids:['1','2']}})
 try{
  h.vm.open.value=true;await settle();h.vm.assign('c',2);h.vm.confirmed.value=true;await h.vm.save();assert.match(h.vm.error.value,/合成冲突/);assert.equal(h.vm.open.value,true)
  failSave=false;await h.vm.save();assert.deepEqual(h.requests[1],h.requests[2])
 }finally{h.close()}
 let finish;const abandoned=mount(async()=>new Promise(resolve=>{finish=resolve}))
 try{abandoned.vm.open.value=true;await settle();abandoned.vm.open.value=false;await nextTick();finish(preview());await settle();assert.equal(abandoned.vm.manifest.value,undefined);assert.equal(abandoned.vm.canSave.value,false)}finally{abandoned.close()}
 const failed=mount(async()=>{throw new Error('已有面试历史')})
 try{failed.vm.open.value=true;await settle();assert.match(failed.vm.error.value,/已有面试历史/);await failed.vm.save();assert.equal(failed.requests.length,1)}finally{failed.close()}
})

test('duplicate conflicts require explicit choices and new confirmation before reusing an existing intake',async()=>{
 const conflicts=[{group:1,keepOriginal:true,matches:[{offlineId:'other-first'}]},{group:2,keepOriginal:false,matches:[{offlineId:'9007199254740995',assetId:'existing-asset',expectedRevision:6,canReuse:true}]}]
 const h=mount(async input=>input.action==='splitPreview'?preview():input.duplicateChoices?{count:2,ids:['9007199254740993','9007199254740995'],reusedIds:['9007199254740995']}:{needsResolution:true,conflicts})
 try{
  h.vm.open.value=true;await settle();h.vm.assign('b',2);h.vm.confirmed.value=true;await h.vm.save()
  assert.equal(h.vm.open.value,true);assert.equal(h.events.length,0);assert.equal(h.vm.error.value,'');assert.equal(h.vm.confirmed.value,false)
  h.vm.confirmed.value=true;assert.equal(h.vm.canSave.value,false)
  h.vm.chooseDuplicate(1,'keep');h.vm.chooseDuplicate(2,'9007199254740995');assert.equal(h.vm.confirmed.value,false)
  h.vm.confirmed.value=true;assert.equal(h.vm.canSave.value,true);await h.vm.save()
  assert.deepEqual(h.requests[2].duplicateChoices,[{group:1,keepOriginal:true},{group:2,offlineId:'9007199254740995',assetId:'existing-asset',expectedRevision:6}])
  assert.deepEqual(h.events,[['saved',['9007199254740993','9007199254740995']]])
  assert.match(h.messages.at(-1),/复用1条已有收录/)
 }finally{h.close()}
})
test('changing groups or order invalidates duplicate choices and restricted conflicts cannot be reused',async()=>{
 const conflicts=[{group:2,keepOriginal:false,restricted:true,matches:[]}]
 const h=mount(async input=>input.action==='splitPreview'?preview():{needsResolution:true,conflicts})
 try{
  h.vm.open.value=true;await settle();h.vm.assign('b',2);h.vm.confirmed.value=true;await h.vm.save()
  h.vm.chooseDuplicate(2,'forged');h.vm.confirmed.value=true;assert.equal(h.vm.canSave.value,false)
  h.vm.move(2,0);assert.deepEqual(h.vm.conflicts.value,[]);assert.deepEqual(h.vm.duplicateSelections.value,{});assert.equal(h.vm.confirmed.value,false)
 }finally{h.close()}
})

test('viewing a different existing intake ignores an older detail response',async()=>{
 const pending=new Map(),h=mount(async input=>input.action==='splitPreview'?preview():new Promise(resolve=>pending.set(input.id,resolve)))
 try{
  h.vm.open.value=true;await settle()
  const old=h.vm.viewExisting('first'),latest=h.vm.viewExisting('second')
  pending.get('second')({id:'second',fileName:'second.png'});await latest
  pending.get('first')({id:'first',fileName:'first.png'});await old
  assert.equal(h.vm.existing.value.id,'second');assert.equal(h.vm.viewLoading.value,false)
 }finally{h.close()}
})

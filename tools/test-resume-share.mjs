import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import {ref,watch,nextTick,effectScope} from 'vue'
const source=fs.readFileSync(new URL('../src/domain/resumeShare.ts',import.meta.url),'utf8').replace(/^import .*from ['"].*['"]\s*$/gm,'')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function setup(fixture){const api={};const service=menu=>({button:button=>({query:input=>fixture(menu,button,input),exec:input=>fixture(menu,button,input)})});new Function('ref','watch','dataset','useDataService','exports',js)(ref,watch,(r,k)=>r[k],service,api);const scope=effectScope();let vm;scope.run(()=>{vm=api.useResumeShare({menu:'applicationList',sourceId:'123'})});return {vm,stop:()=>scope.stop()}}
function normal(_,__,input){return Promise.resolve(Object.fromEntries(Object.keys(input).map(key=>[key,{data:key==='resumeShare.preview'?{html:'<p>masked</p>',snapshotHash:'hash'}:key==='resumeShare.recipients'?{rows:[],total:0}:key==='resumeShare.mine'?{rows:[],total:0}:{id:'created',active:true,notifications:[]}}])))}
test('preview never creates a share and repeat confirmation keeps the idempotency key after uncertain result',async()=>{const sends=[];const fixture=async(m,b,input)=>{if(input['resumeShare.create']){sends.push(input['resumeShare.create']);throw Error('发送结果待核查')}return normal(m,b,input)};const {vm,stop}=setup(fixture);try{await vm.open();assert.equal(sends.length,0);vm.selected.value=['one'];await nextTick();await vm.send();await vm.send();assert.equal(sends.length,2);assert.equal(sends[0].requestKey,sends[1].requestKey);assert.equal(sends[0].expectedSnapshotHash,'hash');assert.deepEqual(sends[0].recipientIds,['one']);assert.ok(vm.error.value.includes('核对'))}finally{stop()}})
test('late responses from a closed share do not refill a new dialog',async()=>{let release;let pending=true;const {vm,stop}=setup((m,b,input)=>input['resumeShare.preview']&&pending?new Promise(resolve=>{release=resolve}):normal(m,b,input));try{const first=vm.open();await nextTick();vm.opened.value=false;await nextTick();pending=false;await vm.open();assert.equal(vm.preview.value.html,'<p>masked</p>');release({'resumeShare.preview':{data:{html:'old',snapshotHash:'old'}}});await first;assert.equal(vm.preview.value.html,'<p>masked</p>')}finally{stop()}})
test('double taps cannot create concurrent requests and revoke uses authenticated management endpoint',async()=>{let release;const calls=[];const {vm,stop}=setup((m,b,input)=>{calls.push({m,b,input});if(input['resumeShare.create'])return new Promise(resolve=>release=resolve);return normal(m,b,input)});try{await vm.open();vm.selected.value=['one'];await nextTick();const send=vm.send();await vm.send();assert.equal(calls.filter(c=>c.input['resumeShare.create']).length,1);release({'resumeShare.create':{data:{id:'created',active:true,notifications:[]}}});await send;await vm.revoke({id:'created'});assert.ok(calls.some(c=>c.m==='resumeShareView'&&c.b==='revoke'&&c.input['resumeShare.revoke'].id==='created'));assert.equal(vm.result.value,undefined);const firstKey=calls.find(c=>c.input['resumeShare.create']).input['resumeShare.create'].requestKey;const again=vm.send();const latest=calls.filter(c=>c.input['resumeShare.create']).at(-1).input['resumeShare.create'];assert.notEqual(latest.requestKey,firstKey);release({'resumeShare.create':{data:{id:'next',active:true,notifications:[]}}});await again}finally{stop()}})

test('remote recipient search preserves selected labels and paginates within the current keyword',async()=>{
 const requests=[]
 const one={value:'one',label:'李同事',disabled:false},two={value:'two',label:'王同事',disabled:false},three={value:'three',label:'王二',disabled:false}
 const {vm,stop}=setup((m,b,input)=>{
  const query=input['resumeShare.recipients']
  if(!query)return normal(m,b,input)
  requests.push({...query})
  return Promise.resolve({'resumeShare.recipients':{data:query.search==='王'?{rows:query.page===1?[two]:[three],total:2}:{rows:[one,two],total:3}}})
 })
 try{
  await vm.open();vm.selected.value=['one'];await nextTick()
  await vm.searchRecipients('王');assert.equal(requests.at(-1).page,1);assert.equal(requests.at(-1).search,'王')
  assert.deepEqual(vm.selected.value,['one']);assert.ok(vm.options.value.some(row=>row.value==='one'&&row.label==='李同事'))
  await vm.moreOptions();assert.equal(requests.at(-1).page,2);assert.equal(requests.at(-1).search,'王')
  assert.deepEqual(vm.options.value.map(row=>row.value),['one','two','three'])
  const count=requests.length;await vm.moreOptions();assert.equal(requests.length,count)
 }finally{stop()}
})
test('late recipient searches cannot replace newer dropdown results',async()=>{
 let release
 const {vm,stop}=setup((m,b,input)=>{
  const query=input['resumeShare.recipients']
  if(query?.search==='慢')return new Promise(resolve=>release=resolve)
  if(query?.search==='快')return Promise.resolve({'resumeShare.recipients':{data:{rows:[{value:'new',label:'新结果',disabled:false}],total:1}}})
  return normal(m,b,input)
 })
 try{
  await vm.open();const old=vm.searchRecipients('慢');await vm.searchRecipients('快')
  release({'resumeShare.recipients':{data:{rows:[{value:'old',label:'旧结果',disabled:false}],total:1}}});await old
  assert.deepEqual(vm.options.value.map(row=>row.value),['new'])
 }finally{stop()}
})

test('history refresh does not replace preview or change an uncertain send request',async()=>{
 const sends=[];let previews=0
 const {vm,stop}=setup((m,b,input)=>{if(input['resumeShare.preview'])previews++;if(input['resumeShare.create']){sends.push(input['resumeShare.create']);throw Error('timeout')}return normal(m,b,input)})
 try{await vm.open();vm.selected.value=['one'];await nextTick();await vm.send();await vm.refresh();await vm.send();assert.equal(previews,1);assert.equal(sends[0].requestKey,sends[1].requestKey)}finally{stop()}
})
test('resend targets one recipient and reuses its request key after an uncertain response',async()=>{
 const calls=[];let release;let shouldFail=true
 const notice={id:'notice',recipientId:'one',recipientName:'李同事',state:'failed'}
 const row={id:'share',active:true,notifications:[notice]}
 const {vm,stop}=setup((m,b,input)=>{if(input['resumeShare.resend']){calls.push({m,b,input});if(shouldFail)return Promise.reject(Error('timeout'));return new Promise(resolve=>release=resolve)}return normal(m,b,input)})
 try{
  await vm.open();assert.equal(vm.canResend(row,notice),true)
  assert.equal(vm.canResend({...row,active:false},notice),false)
  assert.equal(vm.canResend({...row,notifications:[notice,{...notice,id:'pending',state:'pending'}]},notice),false)
  for(const state of ['pending','running','retry_wait','cancelled'])assert.equal(vm.canResend(row,{...notice,state}),false)
  await vm.resend(row,notice);shouldFail=false;const pending=vm.resend(row,notice);await vm.resend(row,notice)
  assert.equal(calls.length,2);assert.equal(calls[0].m,'applicationList');assert.equal(calls[0].b,'shareResume')
  const first=calls[0].input['resumeShare.resend'],second=calls[1].input['resumeShare.resend']
  assert.equal(first.id,'share');assert.equal(first.noticeId,'notice');assert.equal(first.sourceId,'123');assert.equal(first.requestKey,second.requestKey)
  release({'resumeShare.resend':{data:row}});await pending;assert.equal(vm.error.value,'')
 }finally{stop()}
})

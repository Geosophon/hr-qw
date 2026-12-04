import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
const read=path=>readFile(new URL(path,import.meta.url),'utf8')
const runtime='data:text/javascript;base64,'+Buffer.from(`export const ref=value=>({value});export const computed=get=>({get value(){return get()}});export const mounted=[];export const onMounted=callback=>mounted.push(callback);export const onBeforeUnmount=()=>{};export const onActivated=()=>{};export const onDeactivated=()=>{};`).toString('base64')
const source=await read('../src/domain/aiDigest.ts')
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace(/from ['"]vue['"]/,`from '${runtime}'`)
const {useAiDigest}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const {mounted}=await import(runtime)
const settings=()=>({revision:1,wecomEnabled:true,categories:[{code:'models',name:'模型',count:3,prompt:'原文事实'}],recipientIds:['1'],recipients:[{value:'1',label:'刘辉'}]})
test('collection finishes before sending the prepared digest',async()=>{
 const calls=[];let state='generating';let categories
 const vm=useAiDigest(async(action,input)=>{calls.push({action,input:structuredClone(input)});if(action==='settings'||action==='saveSettings')return settings();if(action==='recipients')return [{value:'1',label:'刘辉'}];if(action==='list')return {datas:[],pageInfo:{count:0}};if(action==='collect'){categories=structuredClone(input.categories);return {id:'42',state:'queued'}};if(action==='progress')return {id:'42',state,categories,items:[]};return {id:'42',state:'published'}})
 await vm.openSettings();assert.equal(vm.settingsLoaded.value,true);assert.equal(vm.canSend.value,false)
 await vm.send();assert.equal(calls.filter(c=>c.action==='sendNow').length,0)
 vm.form.value.categories[0].prompt='当前尚未保存的提示词';await vm.collect()
 assert.equal(calls.find(c=>c.action==='collect').input.categories[0].prompt,'当前尚未保存的提示词')
 assert.equal(vm.collecting.value,true);assert.equal(vm.canSend.value,false);await vm.send()
 assert.equal(calls.filter(c=>c.action==='sendNow').length,0)
 state='ready';await vm.refreshDraft();assert.equal(vm.canSend.value,true)
 vm.form.value.categories[0].count=4;assert.equal(vm.canSend.value,false)
 vm.form.value.categories[0].count=3;vm.form.value.recipientIds=['2'];await vm.send()
 assert.deepEqual(calls.find(c=>c.action==='sendNow').input,{id:'42',recipientIds:['2']})
 assert.equal(vm.canSend.value,false)
})
test('unknown collection submit result reuses its request key',async()=>{
 const keys=[];let reject=true
 const vm=useAiDigest(async(action,input)=>{if(action==='settings')return settings();if(action==='recipients')return [];if(action==='list')return {datas:[]};if(action==='progress')return {id:'1',state:'failed'};if(action==='collect'){keys.push(input.requestKey);if(reject){reject=false;throw Error('网络中断')}return {id:'1',state:'queued'}}})
 await vm.openSettings();await vm.collect();await vm.collect();await vm.collect()
 assert.equal(keys[0],keys[1]);assert.notEqual(keys[1],keys[2])
})
test('zero total prevents collection and recipients can be selected later',async()=>{
 let submitted=0;const vm=useAiDigest(async action=>{if(action==='settings')return settings();if(action==='recipients')return [];if(action==='collect'){submitted++;return {id:'1',state:'queued'}};if(action==='progress')return {id:'1',state:'generating'};if(action==='list')return {datas:[]}})
 await vm.openSettings();vm.form.value.categories[0].count=0;await vm.collect();assert.equal(submitted,0);assert.match(vm.settingsError.value,/总数/)
 vm.form.value.categories[0].count=1;vm.form.value.recipientIds=[];await vm.collect();assert.equal(submitted,1);assert.equal(vm.canSend.value,false)
})
test('reopening settings restores a ready digest',async()=>{
 const vm=useAiDigest(async action=>{if(action==='settings')return {...settings(),pendingDigestId:'42'};if(action==='progress')return {id:'42',state:'ready',categories:settings().categories,items:[{title:'已总结'}]};return []})
 await vm.openSettings();assert.equal(vm.draft.value.items[0].title,'已总结');assert.equal(vm.canSend.value,true)
})
test('disabled WeCom allows collection and summary while sending stays disabled',async()=>{
 const actions=[]
 const vm=useAiDigest(async action=>{actions.push(action);if(action==='settings')return {...settings(),wecomEnabled:false};if(action==='recipients')return [];if(action==='collect')return {id:'42',state:'queued'};if(action==='progress')return {id:'42',state:'ready',categories:settings().categories,items:[{title:'已总结'}]};if(action==='list')return {datas:[]}})
 await vm.openSettings();await vm.collect()
 assert.equal(vm.draft.value.state,'ready');assert.equal(vm.draft.value.items[0].title,'已总结');assert.equal(vm.canSend.value,false)
 await vm.send();assert.equal(actions.includes('sendNow'),false)
 vm.form.value.wecomEnabled=true;assert.equal(vm.canSend.value,true)
})
test('automatic list refresh can be paused while manual refresh remains available',async context=>{
 const timers=new Map(),actions=[]
 context.mock.method(globalThis,'setInterval',(callback,delay)=>{timers.set(delay,callback);return delay})
 const mountIndex=mounted.length
 const vm=useAiDigest(async action=>{actions.push(action);return {datas:[{id:'1',state:'generating'}],pageInfo:{count:1}}})
 mounted[mountIndex]();await Promise.resolve()
 assert.equal(vm.autoRefresh.value,true);assert.equal(actions.length,1)
 vm.autoRefresh.value=false;timers.get(10000)();assert.equal(actions.length,1)
 await vm.load();assert.equal(actions.length,2)
 vm.autoRefresh.value=true;timers.get(10000)();await Promise.resolve();assert.equal(actions.length,3)
})
test('stale list results do not replace a newer request',async()=>{
 const pending=[];const vm=useAiDigest(()=>new Promise(resolve=>pending.push(resolve)))
 const first=vm.load(),second=vm.load();pending[1]({datas:[{id:'new'}],pageInfo:{count:1}});await second;pending[0]({datas:[{id:'old'}]});await first
 assert.equal(vm.rows.value[0].id,'new')
})
test('menu settings entry, fixed detail links and backend mapping agree',async()=>{
 const page=await read('../src/views/settings/ai-digests/index.vue'),detail=await read('../src/views/settings/ai-digests/Detail.vue'),routes=await read('../src/router/index.ts')
 assert.match(page,/Constant\.RequireAllConfig/);assert.match(page,/buttonId:'settings',label:'设置'/);assert.match(page,/保存设置/);assert.match(page,/采集并总结/);assert.match(page,/vm\.canSend/);assert.match(page,/v-model="vm\.autoRefresh"/);assert.match(page,/category\.prompt/);assert.match(page,/category\.count/)
 assert.match(routes,/ai-digests\/:digestId/);assert.match(detail,/aiDigest\.receivedDetail/);assert.doesNotMatch(detail,/v-html/);assert.match(detail,/record\.settingsSnapshot/);assert.match(detail,/record\.calls/);assert.match(detail,/AgentCallRecord/);assert.doesNotMatch(detail,/v-model|saveSettings|sendNow/)
})

test('data-only refresh preserves backend columns and filter configuration',async()=>{
 let count=0;const columns=[{field:'title',title:'快递标题'}],filters=[{formItems:[{model:'keyword'}]}]
 const vm=useAiDigest(async()=>++count===1?{datas:[{id:'1'}],columns,conditionFormConfig:filters,pageInfo:{count:1}}:{datas:[{id:'2'}],columns:undefined,conditionFormConfig:undefined,pageInfo:{count:1}})
 await vm.load();await vm.load();assert.deepEqual(vm.data.value.columns,columns);assert.deepEqual(vm.data.value.conditionFormConfig,filters);assert.equal(vm.rows.value[0].id,'2')
})

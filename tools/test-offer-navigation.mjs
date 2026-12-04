import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import {ref,computed,reactive,watch,nextTick} from 'vue'

// Exercise the page's real lifecycle and async detail loader without an external account.
const source=fs.readFileSync(new URL('../src/views/recruitment/offers/index.vue',import.meta.url),'utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .+$/gm,'')
const hooks={}
const route=reactive({path:'/recruitment/offers',query:{offerId:'9007199254740993'}})
const pending=[]
const errors=[]
const service={button:button=>({query:params=>{
  if(button==='detail')return new Promise((resolve,reject)=>pending.push({id:params['offer.detail'].id,resolve:value=>resolve({'offer.detail':value}),reject}))
  return Promise.resolve({'offer.list':{rows:[],columns:[]},'offer.options':{jobs:[],owners:[],canTemplates:false}})
}})}
globalThis.offerNavigationRuntime={ref,computed,watch,route,service,hooks,errors}
const setup=`
const {ref,computed,watch,route:testRoute,service:testService,hooks,errors}=globalThis.offerNavigationRuntime
const defineOptions=()=>{},provide=()=>{},refreshBusinessKey=Symbol()
const onMounted=fn=>hooks.mounted=fn,onActivated=fn=>hooks.activated=fn,onDeactivated=fn=>hooks.deactivated=fn
const useRoute=()=>testRoute,useDataService=()=>testService,useWindowSize=()=>({width:ref(1280)})
const FormConfig={fromRows:()=>({modify(){}})},Constant={RequireAllConfig:1}
const dataset=(value,key)=>value[key],resolveDataset=dataset
const ElMessage={error:value=>errors.push(value)}
${source}
export const pageState={detail,detailOpen,busy}
`
const js=ts.transpileModule(setup,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const {pageState:state}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`).catch(error=>{throw new Error(error.message)})

test('Offer deep links open large string ids independently of the list and reject stale detail responses',async()=>{
  const mounting=hooks.mounted()
  await nextTick();await new Promise(resolve=>setImmediate(resolve))
  assert.equal(pending[0].id,'9007199254740993')
  pending.shift().resolve({id:'9007199254740993',state:'draft'})
  await mounting
  assert.equal(state.detailOpen.value,true)
  assert.equal(state.detail.value.id,'9007199254740993')

  route.query.offerId='9007199254740994';await nextTick()
  assert.equal(state.detailOpen.value,false,'Do not leave a different offer visible while loading')
  route.query.offerId='9007199254740995';await nextTick()
  const older=pending.shift(),newer=pending.shift()
  newer.resolve({id:newer.id});await new Promise(resolve=>setImmediate(resolve))
  older.resolve({id:older.id});await new Promise(resolve=>setImmediate(resolve))
  assert.equal(state.detail.value.id,newer.id)
  assert.equal(state.detailOpen.value,true)

  hooks.deactivated();route.path='/dashboard';await nextTick()
  assert.equal(state.detailOpen.value,false)
  route.path='/recruitment/offers';hooks.activated();await nextTick()
  assert.ok(pending.length>0,'Reactivating the same linked offer must reopen and refresh its details')
  for(const request of pending.splice(0))request.resolve({id:request.id})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(state.detailOpen.value,true)
  assert.equal(state.detail.value.id,'9007199254740995')

  route.query.offerId='11';await nextTick()
  const superseded=pending.shift()
  route.query.offerId='bad';await nextTick()
  superseded.resolve({id:'11'});await new Promise(resolve=>setImmediate(resolve))
  assert.equal(state.detailOpen.value,false,'An invalid new link must invalidate an older pending response')
  hooks.deactivated()
  for(const id of ['1&redirect=evil','9223372036854775808',['1','2'],'-1']){
    route.query.offerId=id;await nextTick()
    assert.equal(pending.length,0)
    assert.equal(state.detailOpen.value,false)
  }
  assert.equal(errors.length,5)

  route.query.offerId='12';await nextTick()
  pending.shift().reject(new Error('无权访问此Offer'))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(state.detailOpen.value,false)
  assert.equal(errors.at(-1),'无权访问此Offer')
})

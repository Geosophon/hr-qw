import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createSSRApp,defineComponent,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
const filename=new URL('../src/views/recruitment/offers/OfferListActions.vue',import.meta.url)
const {descriptor}=parse(fs.readFileSync(filename,'utf8'))
const compiled=compileScript(descriptor,{id:'offer-list-action-test',inlineTemplate:true})
const js=ts.transpileModule(compiled.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const mod={exports:{}}
new Function('require','exports','module',js)(require,mod.exports,mod)
const Actions=mod.exports.default
async function render(row){
 const buttons=[],opened=[]
 const app=createSSRApp({render:()=>h(Actions,{row,onOpen:value=>opened.push(value)})})
 app.component('zz-button',defineComponent({props:['btn','handler','menuId'],setup(props){buttons.push(props);return()=>h('button',{'data-button':props.btn.buttonId},props.btn.label)}}))
 const html=await renderToString(app)
 return {html,buttons,opened}
}
test('pending approver gets a distinct approval entry that only opens the selected Offer',async()=>{
 const row={id:'9007199254740993',canApprove:true}
 const {html,buttons,opened}=await render(row)
 assert.match(html,/详情/);assert.match(html,/审批/)
 assert.deepEqual(buttons.map(button=>button.btn.buttonId),['detail','approve'])
 assert.equal(buttons[1].menuId,'offerList','Retain the platform approval-button permission gate')
 assert.equal(opened.length,0,'Rendering the action must not perform approval')
 buttons[1].handler()
 assert.equal(opened[0],row,'Approval opens the exact selected row without a state-changing request')
})
test('non-approvers and old backend responses keep details but hide the approval entry',async()=>{
 for(const row of [{id:'1',canApprove:false},{id:'2'},{id:'3',canApprove:null},{id:'4',canApprove:'true'}]){
  const {html,buttons,opened}=await render(row)
  assert.match(html,/详情/);assert.doesNotMatch(html,/审批/);assert.equal(buttons.length,1)
  buttons[0].handler();assert.equal(opened[0],row)
 }
})

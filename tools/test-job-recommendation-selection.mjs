import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createSSRApp,createRenderer,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'

const require=createRequire(import.meta.url)
const filename=new URL('../src/views/recruitment/applications/JobRecommendationResults.vue',import.meta.url)
const {descriptor}=parse(fs.readFileSync(filename,'utf8'))
const compiled=compileScript(descriptor,{id:'recommendation-selection-test',inlineTemplate:true})
const js=ts.transpileModule(compiled.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const mod={exports:{}}
new Function('require','exports','module',js)(require,mod.exports,mod)
const Results=mod.exports.default
const job={jobId:'20',jobTitle:'新岗位',score:86,summary:'匹配项目经验'}
const record={id:'10',kind:'recommend',state:'succeeded',sourceRevision:3,selectionMode:'manual',report:{rankings:[job],selection:{mode:'manual',state:'awaiting_selection'}}}
function app(props){
 const result=createSSRApp({render:()=>h(Results,props)})
 for(const name of ['el-button','el-tag','el-empty'])result.component(name,{setup:(_,{slots,attrs})=>()=>h(name==='el-button'?'button':'span',attrs,slots.default?.())})
 return result
}
const render=props=>renderToString(app(props))

test('current manual recommendation offers selection and historical or applied results do not',async()=>{
 assert.match(await render({records:[record],revision:3,selectable:true}),/选择此岗位并重新初筛/)
 for(const props of [{revision:4,selectable:true},{revision:3,selectable:false}])assert.doesNotMatch(await render({records:[record],...props}),/选择此岗位并重新初筛/)
 const applied={...record,report:{...record.report,selection:{mode:'auto',state:'applied',jobTitle:'新岗位'}}}
 const html=await render({records:[applied],revision:3,selectable:true})
 assert.match(html,/已自动选择：新岗位，已替换当前岗位并提交重新初筛/)
 assert.doesNotMatch(html,/选择此岗位并重新初筛/)
})
test('automatic processing and manual fallback explain the next step',async()=>{
 assert.match(await render({records:[{...record,state:'running',selectionMode:'auto'}]}),/完成后自动替换当前岗位并重新初筛/)
 const fallback={...record,report:{...record.report,selection:{mode:'auto',state:'manual_required',message:'推荐缺少可靠匹配评分，请人工选择岗位'}}}
 const html=await render({records:[fallback],revision:3,selectable:true,busy:true})
 assert.match(html,/推荐缺少可靠匹配评分，请人工选择岗位/)
 assert.match(html,/<button[^>]*disabled/)
})
test('selection emits the exact recommendation and job displayed to the reviewer',()=>{
 const buttons=[]
 const renderer=createRenderer({
  createElement:tag=>{const node={tag,children:[],props:{}};if(tag==='button')buttons.push(node);return node},
  createText:text=>({text}),createComment:text=>({text}),setText:(node,text)=>{node.text=text},
  setElementText:(node,text)=>{node.text=text},patchProp:(node,key,old,value)=>{node.props[key]=value},
  insert:(child,parent)=>{parent.children.push(child)},remove:()=>{},parentNode:()=>null,nextSibling:()=>null
 })
 let selection
 const instance=renderer.createApp({render:()=>h(Results,{records:[record],revision:3,selectable:true,onSelect:(...args)=>{selection=args}})})
 for(const name of ['el-button','el-tag','el-empty'])instance.component(name,{setup:(_,{slots,attrs})=>()=>h(name==='el-button'?'button':'span',attrs,slots.default?.())})
 instance.mount({children:[]})
 assert.equal(buttons.length,1)
 buttons[0].props.onClick()
 assert.deepEqual(selection,[record,job])
 instance.unmount()
})

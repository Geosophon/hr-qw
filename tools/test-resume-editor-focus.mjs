import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
import {reactive} from 'vue'

const require=createRequire(import.meta.url)
const source=fs.readFileSync(new URL('../src/components/resume/ResumeValueEditor.vue',import.meta.url),'utf8')
const {descriptor}=parse(source)
const script=compileScript(descriptor,{id:'resume-editor-focus-test'})
const domain=ts.transpileModule(fs.readFileSync(new URL('../src/domain/resumeData.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText
const moduleUrl=source=>`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const js=ts.transpileModule(script.content,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
 .replaceAll("from 'vue'",`from '${pathToFileURL(require.resolve('vue')).href}'`)
 .replaceAll("from '../../domain/resumeData'",`from '${moduleUrl(domain)}'`)
const {default:Editor}=await import(moduleUrl(js))
function editor(value,seed){
 const props=reactive({modelValue:value,seed,path:'jobIntent'})
 const state=Editor.setup(props,{expose(){},emit(){}})
 return {props,keys:state.keys}
}

test('first edits of missing fields keep their displayed position',()=>{
 const {props,keys}=editor({targetPosition:'开发',salaryMin:11,salaryMax:11,salaryUnit:'k'}, {targetJob:'',location:'',salaryMin:null,salaryMax:null,availability:''})
 const original=[...keys.value]
 for(const [key,value] of [['location','杭'],['availability','随'],['targetJob','工']]){
  props.modelValue={...props.modelValue,[key]:value}
  assert.deepEqual(keys.value,original,`${key} moved on its first edit`)
  props.modelValue={...props.modelValue,[key]:`${value}续填`}
  assert.deepEqual(keys.value,original)
  props.modelValue={...props.modelValue,[key]:''}
  assert.deepEqual(keys.value,original)
 }
})
test('updates still add and remove fields and honor aliases',()=>{
 const {props,keys}=editor({position:'开发',city:'杭州'}, {targetJob:'',location:'',availability:''})
 assert.deepEqual(keys.value,['position','city','availability'])
 props.modelValue={...props.modelValue,notes:'新增'}
 assert.deepEqual(keys.value,['position','city','availability','notes'])
 props.modelValue={position:'开发'}
 assert.deepEqual(keys.value,['position','availability','location'])
})

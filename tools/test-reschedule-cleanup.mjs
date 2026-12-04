import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'

const require=createRequire(import.meta.url)
function component(name){
 const filename=new URL(`../src/views/recruitment/${name}.vue`,import.meta.url)
 const {descriptor}=parse(fs.readFileSync(filename,'utf8'))
 const source=compileScript(descriptor,{id:name,inlineTemplate:true}).content
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 const mod={exports:{}}
 new Function('require','exports','module',js)(id=>{
  if(id==='./RescheduleCleanupStatus.vue')return {default:component('RescheduleCleanupStatus')}
  if(id==='./MeetingText.vue')return {default:component('MeetingText')}
  if(id==='./RtcChannelPanel.vue')return {default:()=>null}
  if(id==='@element-plus/icons-vue')return {CopyDocument:()=>null}
  if(id==='@skzz/libs-base')return {dataset:()=>undefined,useDataService:()=>({}),useMenuStore:()=>({buttons:{}})}
  if(id==='element-plus')return {ElMessage:{}}
  return require(id)
 },mod.exports,mod)
 return mod.exports.default
}
const Status=component('RescheduleCleanupStatus'),Panel=component('MeetingPanel')
const previous={appointmentId:'9007199254740993',state:'replaced',meetingState:'cancelled',calendarState:'cancelled'}
const renderStatus=changes=>renderToString(createSSRApp(Status,{previous:{...previous,...changes}}))
test('meeting and calendar cancellation results remain independent',async()=>{
 const output=await renderStatus({calendarState:'pending'})
 assert.match(output,/原会议：已取消/);assert.match(output,/原日程：等待撤销/)
 assert.match(output,/新会议生成后，仍需预览并确认发送/)
})
test('failed, unknown and manual cancellations require attention',async()=>{
 for(const [meetingState,expected] of [['unknown',/原会议：取消结果或原会议创建结果待核查/],['manual',/原会议：需由原创建人取消外部会议/],['needs_attention',/原会议：取消失败或待处理/]]){
  const output=await renderStatus({meetingState,calendarState:'unknown'})
  assert.match(output,expected);assert.match(output,/原日程：外部结果待核查/)
 }
})
test('no previous schedule does not show a cancellation panel',async()=>{
 const output=await renderToString(createSSRApp(Status,{}))
 assert.doesNotMatch(output,/原安排撤销状态/)
})
test('replaced and cancelled appointments cannot display a join link',async()=>{
 for(const state of ['confirmed','replaced','cancelled']){
  const app=createSSRApp(Panel,{appointment:{id:'1',state,mode:'human',meetingUrl:'https://work.weixin.qq.com/webapp/tm/OLD_SYNTHETIC'}})
  app.directive('loading',{})
  for(const name of ['el-alert','el-button','el-input','el-radio-button','el-radio-group','el-checkbox','el-tooltip'])app.component(name,{props:['title'],setup:(props,{slots})=>()=>h('div',[props.title,slots.default?.()])})
  const output=await renderToString(app)
  if(state==='confirmed')assert.match(output,/<a\b[^>]*href="https:\/\/work.weixin.qq.com/)
  else{assert.doesNotMatch(output,/<a\b/);assert.match(output,/本安排已作废/)}
 }
})

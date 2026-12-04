import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8')
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText
const moduleAt=async path=>import(`data:text/javascript;base64,${Buffer.from(transpile(read(path))).toString('base64')}`)
for(const [name,board,directory] of [
 ['PC','../src/views/recruitment/RecruitmentBoard.vue','../src/views/recruitment/applications/'],
 ['手机','../../hr-mobile/src/native/logic/views/recruitment/RecruitmentBoard.state.js','../../hr-mobile/src/native/logic/views/recruitment/applications/'],
]){
 const {canRecommendJobs}=await moduleAt(directory+'jobRecommendationState.ts')
 const {orderApplicationActions}=await moduleAt(directory+'applicationActions.ts')
 const source=read(board)
 const allowedSource=source.slice(source.indexOf('function allowed('),source.indexOf('const operations'))
 const allowed=new Function('props','canRecommendJobs','bindingCodeEnabled','canGenerateBindingCode',transpile(allowedSource)+'\nreturn allowed')({kind:'applications'},canRecommendJobs,{value:true},()=>false)

 test(name+'：查看意愿和职位推荐在所有阶段及初筛状态下使用相同条件',()=>{
  const stages=['screening_pending','screening_manual','waiting_first','first_manual_pending','waiting_second','waiting_interview','interview_confirming','interview_scheduled','interview_active','interview_evaluation','first_scheduled','first_active','first_evaluation','first_review','second_scheduled','second_evaluation','interview_passed','decision_pending','offer_pending','offer_sent','offer_accepted','offer_declined','offer_expired','offer_revoked','hired','not_hired','closed','withdrawn','resume_pending','resume_manual']
  for(const state of stages)for(const screenState of [undefined,'pending','running','retry_wait','unknown','succeeded','failed'])for(const latestConclusion of [undefined,'reserve','hire'])for(const interestCount of [0,2]){
   const row={state,screenState,latestConclusion,interestCount}
   const expected=canRecommendJobs(state,screenState,undefined,latestConclusion)
   assert.equal(allowed({buttonId:'interests'},row),expected,JSON.stringify(row))
   assert.equal(allowed({buttonId:'recommend'},row),expected,JSON.stringify(row))
  }
  assert.equal(allowed({buttonId:'interests'},{state:'decision_pending',latestConclusion:'reserve',interestCount:0}),true)
  assert.equal(allowed({buttonId:'interests'},{state:'waiting_interview',ai:[{kind:'screen',state:'running'}],interestCount:3}),false)
 })

 test(name+'：按用户顺序排列，隐藏按钮不占前面的操作位置，保留其他操作及配置',()=>{
  const ids=['recommend','close','interests','createOffer','arrangeInterview','audit','screen','detail','offerDetail']
  const entries=ids.map(buttonId=>({btn:{buttonId},handler:()=>{}}))
  const sorted=orderApplicationActions(entries)
  assert.deepEqual(sorted.map(e=>e.btn.buttonId),['detail','screen','audit','arrangeInterview','createOffer','interests','recommend','close','offerDetail'])
  assert.deepEqual(entries.map(e=>e.btn.buttonId),ids,'Do not mutate the returned dataset configuration')
  assert.equal(sorted[0],entries[7],'Keep original configured handlers and definitions')
  const row={state:'waiting_interview',canSchedule:true,interestCount:0}
  const visible=sorted.filter(entry=>allowed({...entry.btn,isHiddenButton:entry.btn.buttonId==='arrangeInterview'},row))
  assert.deepEqual(visible.map(e=>e.btn.buttonId),['detail','interests','recommend','close'])
  for(const entry of sorted)assert.equal(allowed({...entry.btn,isHiddenButton:true},row),false)
 })

 test(name+'：零意愿时仍读取并打开空列表，不触发安排面试',async()=>{
  const start=source.indexOf('async function showInterests(')
  const end=source.indexOf('async function chooseInterviewer(',start)
  const busy={value:false},application={value:null},people={value:null},choose={value:true},open={value:false},calls=[]
  const service={button:button=>({query:async input=>{calls.push({button,input});return {'interviewInterest.people':[]}}})}
  const unexpected=()=>assert.fail('Viewing wishes must not schedule an interview or fail')
  const show=new Function('busy','service','payload','interestApplication','interestPeople','interestChoose','interestOpen','chooseInterviewer','ElMessage','load',transpile(source.slice(start,end))+'\nreturn showInterests')(
   busy,service,(response,key)=>response[key],application,people,choose,open,unexpected,{error:unexpected},unexpected)
  const row={id:'9007199254740993',state:'waiting_interview',interestCount:0}
  await show(row)
  assert.deepEqual(calls,[{button:'interests',input:{'interviewInterest.people':{id:row.id}}}])
  assert.equal(open.value,true);assert.equal(choose.value,false);assert.equal(application.value,row)
  assert.deepEqual(people.value,[]);assert.equal(busy.value,false)
 })
}

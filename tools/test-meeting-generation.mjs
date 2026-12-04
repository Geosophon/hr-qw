import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {createRenderer,h,nextTick,reactive} from 'vue'
import {parse,compileScript} from 'vue/compiler-sfc'
import ts from 'typescript'
const require=createRequire(import.meta.url)
const {descriptor}=parse(fs.readFileSync(new URL('../src/views/recruitment/MeetingPanel.vue',import.meta.url),'utf8'))
const js=ts.transpileModule(compileScript(descriptor,{id:'meeting-test',inlineTemplate:true}).content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const {descriptor:linkDescriptor}=parse(fs.readFileSync(new URL('../src/views/recruitment/MeetingText.vue',import.meta.url),'utf8'))
const linkJs=ts.transpileModule(compileScript(linkDescriptor,{id:'meeting-link-test',inlineTemplate:true}).content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const {descriptor:rtcDescriptor}=parse(fs.readFileSync(new URL('../src/views/recruitment/RtcChannelPanel.vue',import.meta.url),'utf8'))
const rtcJs=ts.transpileModule(compileScript(rtcDescriptor,{id:'rtc-channel-test',inlineTemplate:true}).content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const node=(type,text='')=>({type,text,props:{},children:[],parent:null})
const renderer=createRenderer({
 createElement:node,createText:text=>node('text',text),createComment:text=>node('comment',text),
 setText:(n,text)=>{n.text=text},setElementText:(n,text)=>{n.text=text;n.children=[]},
 patchProp:(n,key,old,value)=>{n.props[key]=value},parentNode:n=>n.parent,
 nextSibling:n=>n.parent?.children[n.parent.children.indexOf(n)+1]||null,
 insert(n,parent,anchor){if(n.parent)n.parent.children.splice(n.parent.children.indexOf(n),1);n.parent=parent;const index=anchor?parent.children.indexOf(anchor):-1;if(index<0)parent.children.push(n);else parent.children.splice(index,0,n)},
 remove(n){if(n.parent)n.parent.children.splice(n.parent.children.indexOf(n),1)},
})
const text=n=>n.type==='comment'?'':[n.text,...n.children.map(text)].join('')
const all=n=>[n,...n.children.flatMap(all)]
async function settle(){for(let i=0;i<8;i++){await Promise.resolve();await nextTick()}}
const meetingButtons=['meeting','autoMeeting','meetingPreview','confirmMeetingSend','meetingReconcile']
function mount(state='pending',options={}){
 const timers=new Map(),delays=[],calls=[],messages=[],errors=[],copied=[],props=reactive({appointment:{id:'synthetic-1',revision:1,state:'confirmed',mode:'human'}})
 Object.assign(props.appointment,options.appointment||{})
 if(options.setup)props.appointment.meetingSetup=options.setup
 if(options.task)props.appointment.meetingTask=options.task
 let timerId=0,refreshes=0
 const service={button:name=>({
  async exec(input,headers){calls.push({name,input,headers});if(options.failure)throw headers?.skipErrorMessage?new Error(options.failure):'error';return {data:{state,errorMessage:options.taskError}}},
  async query(){calls.push({name});return {data:{id:'preview-1',sendState:'awaiting_confirmation',content:{employeeName:'合成面试官',calendar:{schedule:{summary:'面试',reminders:{remind_before_event_secs:900}}},message:'合成通知',...options.previewContent}}}},
 })}
 const mod={exports:{}}
 const linkMod={exports:{}}
 const rtcMod={exports:{}}
 const mockedRequire=id=>{
  if(id==='@skzz/libs-base')return {dataset:value=>value,useDataService:()=>service,useMenuStore:()=>({buttons:{appointmentList:(options.buttons??meetingButtons).map(buttonId=>({buttonId}))}})}
  if(id==='element-plus')return {ElMessage:{success:message=>messages.push(message),error:message=>errors.push(message)}}
  if(id==='@element-plus/icons-vue')return {CopyDocument:()=>null}
  if(['./RescheduleCleanupStatus.vue','./MeetingArrangementRecipients.vue','./MeetingArrangementHistory.vue'].includes(id))return {default:()=>null}
  if(id==='./RtcChannelPanel.vue')return rtcMod.exports
  if(id==='./MeetingText.vue')return linkMod.exports
  return require(id)
 }
 new Function('require','exports','module',rtcJs)(mockedRequire,rtcMod.exports,rtcMod)
 new Function('require','exports','module','navigator',linkJs)(mockedRequire,linkMod.exports,linkMod,{clipboard:{async writeText(value){if(options.copyFailure)throw new Error('clipboard denied');copied.push(value)}}})
 new Function('require','exports','module','setTimeout','clearTimeout',js)(mockedRequire,mod.exports,mod,(callback,delay)=>{delays.push(delay);timers.set(++timerId,callback);return timerId},id=>timers.delete(id))
 const app=renderer.createApp({setup:()=>()=>h(mod.exports.default,{...props,onChanged:()=>refreshes++})})
 app.directive('loading',{})
 for(const name of ['el-button','el-input','el-radio-group','el-radio-button','el-checkbox','el-select','el-option'])app.component(name,{setup:(_,ctx)=>()=>h(name==='el-button'?'button':'div',ctx.attrs,ctx.slots.default?.())})
 app.component('el-alert',{props:['title','description'],setup:p=>()=>h('div',p.title+' '+(p.description||''))})
 app.component('el-tooltip',{props:['content'],setup:(p,ctx)=>()=>h('span',{'data-tooltip':p.content},ctx.slots.default?.())})
 const root=node('root');app.mount(root)
 return {app,root,props,timers,delays,calls,messages,errors,copied,get refreshes(){return refreshes},async click(label){const button=all(root).find(n=>n.type==='button'&&text(n)===label);assert.ok(button,`missing button ${label}`);await button.props.onClick();await settle()},async tick(){const pending=[...timers.values()];timers.clear();for(const callback of pending)callback();await settle()}}
}
test('preview shows named links and copies their full addresses without modifying or sending the content',async()=>{
 const meetingUrl='https://work.weixin.qq.com/webapp/tm/SYNTHETIC_LONG_MEETING',entry='https://example.invalid/hr/hr-qw/#/my-interview/tasks'
 const message=`面试会议已准备\n职位：合成岗位\n进入会议：\n${meetingUrl}\n查看面试任务：\n${entry}`
 const view=mount('pending',{previewContent:{meetingUrl,entry,message,calendar:{schedule:{summary:'人工初面 · 合成岗位',description:`HR日程关联:synthetic\n会议链接：${meetingUrl}\n登录查看面试任务：${entry}`,reminders:{remind_before_event_secs:900}}}}})
 try{
  view.props.appointment={...view.props.appointment,meetingUrl,meetingTask:{provider:'wecom',state:'ready'}}
  await settle()
  assert.doesNotMatch(text(view.root),/https:\/\//)
  assert.match(text(view.root),/职位：合成岗位/)
  const links=all(view.root).filter(n=>n.type==='a')
  assert.equal(links.filter(n=>text(n)==='进入会议'&&n.props.href===meetingUrl).length,4)
  assert.equal(links.filter(n=>text(n)==='查看面试任务'&&n.props.href===entry).length,2)
  assert.ok(links.every(n=>n.props.target==='_blank'&&n.props.rel==='noopener noreferrer'))
  const buttons=all(view.root).filter(n=>n.type==='button'&&n.props['aria-label']?.startsWith('复制'))
  assert.equal(buttons.length,6)
  assert.ok(buttons.every(n=>n.parent.props['data-tooltip']==='复制链接'))
  await buttons.find(n=>n.props['aria-label']==='复制进入会议链接').props.onClick()
  await buttons.find(n=>n.props['aria-label']==='复制查看面试任务链接').props.onClick()
  assert.deepEqual(view.copied,[meetingUrl,entry])
  assert.equal(view.calls.filter(c=>c.name==='confirmMeetingSend').length,0)
  assert.deepEqual(view.messages,['链接已复制','链接已复制'])
 }finally{view.app.unmount()}
})
test('HTTP meeting links on localhost LAN and domains remain clickable',async()=>{
 for(const meetingUrl of ['http://localhost:1239/hr/#/live-interview/1','http://192.168.250.22:1239/hr/#/live-interview/1','http://hr.example.test/hr/#/live-interview/1']){
  const view=mount()
  try{
   view.props.appointment={...view.props.appointment,meetingUrl,meetingTask:{provider:'livekit',state:'ready'}}
   await settle()
   assert.ok(all(view.root).some(n=>n.type==='a'&&n.props.href===meetingUrl&&text(n)==='进入会议'))
   assert.equal(view.calls.filter(c=>c.name==='confirmMeetingSend').length,0)
  }finally{view.app.unmount()}
 }
})
test('clipboard rejection reports failure and never pretends the link was copied',async()=>{
 const view=mount('pending',{copyFailure:true})
 try{
  view.props.appointment={...view.props.appointment,meetingUrl:'https://work.weixin.qq.com/webapp/tm/SYNTHETIC'}
  await settle()
  await all(view.root).find(n=>n.type==='button'&&n.props['aria-label']==='复制进入会议链接').props.onClick()
  assert.deepEqual(view.copied,[]);assert.deepEqual(view.messages,[])
  assert.match(view.errors[0],/复制失败/)
 }finally{view.app.unmount()}
})
test('inactive appointments and unsafe URL schemes never become clickable meeting links',async()=>{
 for(const [state,meetingUrl] of [['replaced','https://work.weixin.qq.com/webapp/tm/SYNTHETIC'],['confirmed','javascript:alert(1)'],['confirmed','https://secret@example.invalid/meeting']]){
  const view=mount()
  try{
   view.props.appointment={...view.props.appointment,state,meetingUrl}
   await settle()
   assert.equal(all(view.root).filter(n=>n.type==='a').length,0)
  }finally{view.app.unmount()}
 }
})
test('known receipt is automatically checked with dynamic progress then preview, without HR binding or sending',async()=>{
 const task={provider:'wecom',state:'unknown',title:'合成姓名 · 管培生 · 第1轮面试',externalMeetingId:'existing_123',autoRecovery:{active:true,nextAt:'2026-10-21T05:00:00Z'}}
 const view=mount('pending',{task,buttons:['meetingPreview','confirmMeetingSend']})
 try{
  await settle()
  assert.match(text(view.root),/系统正在自动核查并绑定/)
  assert.match(text(view.root),/会议主题：合成姓名 · 管培生 · 第1轮面试/)
  assert.match(text(view.root),/下次核查时间/)
  assert.ok(!all(view.root).some(n=>n.type==='button'&&['核查并绑定','自动生成会议链接'].includes(text(n))))
  assert.equal(view.delays.at(-1),2000)
  await view.tick();assert.equal(view.refreshes,1)
  view.props.appointment={...view.props.appointment,meetingTask:{...task,state:'running'}}
  await settle();assert.match(text(view.root),/自动任务：正在自动核查/)
  assert.doesNotMatch(text(view.root),/正在生成会议链接/)
  view.props.appointment={...view.props.appointment,meetingUrl:'https://example.invalid/synthetic',meetingTask:{...task,state:'ready',autoRecovery:{active:false}}}
  await settle()
  assert.match(text(view.root),/请确认待发送内容/)
  assert.doesNotMatch(text(view.root),/系统正在自动核查并绑定/)
  assert.deepEqual(view.calls.map(c=>c.name),['meetingPreview'])
  assert.equal(view.timers.size,0)
 }finally{view.app.unmount()}
})
test('manual recovery is reserved for missing receipts, legacy tasks or automatic recovery that stopped',async()=>{
 for(const task of [
  {provider:'wecom',state:'unknown',autoRecovery:{active:false}},
  {provider:'wecom',state:'unknown',externalMeetingId:'existing_123',autoRecovery:{active:false,failures:6}},
  {provider:'tencent',state:'unknown'},
 ]){
  const view=mount('pending',{task})
  try{
   await settle()
   assert.ok(all(view.root).some(n=>n.type==='button'&&text(n)==='核查并绑定'))
   assert.equal(view.timers.size,0)
   assert.equal(view.calls.length,0)
  }finally{view.app.unmount()}
 }
})
test('closing the automatic recovery panel stops refreshes',async()=>{
 const view=mount('pending',{task:{provider:'wecom',state:'unknown',externalMeetingId:'existing_123',autoRecovery:{active:true}}})
 await settle();assert.equal(view.timers.size,1)
 view.app.unmount();assert.equal(view.timers.size,0)
 await view.tick();assert.equal(view.refreshes,0)
})
test('generation stays visible, polls to preview and requires explicit send',async()=>{
 const view=mount()
 try{
  await view.click('自动生成会议链接')
  assert.match(text(view.root),/正在生成会议链接/)
  await view.click('正在生成会议链接')
  assert.equal(view.calls.filter(c=>c.name==='autoMeeting').length,1)
  assert.equal(view.refreshes,1)
  await view.tick();assert.equal(view.refreshes,2)
  view.props.appointment={...view.props.appointment,meetingTask:{provider:'wecom',state:'running'}}
  await settle();assert.match(text(view.root),/正在生成会议链接/)
  view.props.appointment={...view.props.appointment,meetingUrl:'https://example.invalid/synthetic',meetingTask:{provider:'wecom',state:'ready'}}
  await settle()
  assert.doesNotMatch(text(view.root),/正在生成会议链接/)
  assert.match(text(view.root),/请确认待发送内容/)
  assert.match(text(view.root),/确认发送/)
  assert.equal(view.calls.filter(c=>c.name==='meetingPreview').length,1)
  assert.equal(view.calls.filter(c=>c.name==='confirmMeetingSend').length,0)
  assert.equal(view.timers.size,0)
 }finally{view.app.unmount()}
})
test('HR reminder preview separates the organizer calendar from interviewer meeting notifications',async()=>{
 const calendarEntry='https://example.invalid/hr/#/recruitment/appointments'
 const view=mount('pending',{previewContent:{calendarPurpose:'hr_reminder',calendarRecipient:{employeeName:'合成安排HR'},calendarEntry,employees:[{employeeName:'面试官甲'},{employeeName:'面试官乙'}],calendar:{schedule:{summary:'HR面试跟进提醒 · 合成岗位',description:`HR日程关联:synthetic\n仅用于提醒 HR 跟进本次面试，无需参加会议。\n查看面试安排：${calendarEntry}`,reminders:{remind_before_event_secs:900}}}}})
 try{
  view.props.appointment={...view.props.appointment,meetingUrl:'https://work.weixin.qq.com/webapp/tm/SYNTHETIC_MEETING',meetingTask:{provider:'wecom',state:'ready'}}
  await settle()
  assert.match(text(view.root),/HR 提醒日程/)
  assert.match(text(view.root),/日程接收人：合成安排HR（安排 HR）/)
  assert.match(text(view.root),/通知收件人：面试官甲、面试官乙（面试官）/)
  assert.match(text(view.root),/开始前 15 分钟/)
  assert.doesNotMatch(text(view.root),/面试官在企微中处理邀请|https:\/\//)
  assert.ok(all(view.root).some(n=>n.type==='a'&&text(n)==='查看面试安排'&&n.props.href===calendarEntry))
  assert.equal(view.calls.filter(c=>c.name==='confirmMeetingSend').length,0)
 }finally{view.app.unmount()}
})
test('blocked generation reports a problem without a success toast',async()=>{
 const view=mount('blocked')
 try{await view.click('自动生成会议链接');assert.match(text(view.root),/会议未能开始生成/);assert.doesNotMatch(text(view.root),/正在生成会议链接/);assert.deepEqual(view.messages,[]);assert.equal(view.timers.size,0)}finally{view.app.unmount()}
})
test('current setup reports the runtime switch and prevents a pointless create request',async()=>{
 const reason='自动会议服务未启用，请在运行服务设置 HR_MEETING_ENABLED=true 后重启服务'
 const view=mount('pending',{setup:{ready:false,errorMessage:reason}})
 try{assert.match(text(view.root),/HR_MEETING_ENABLED=true/);await view.click('自动生成会议链接');assert.equal(view.calls.length,0);assert.equal(view.timers.size,0)}finally{view.app.unmount()}
})
test('a newly blocked task displays its specific reason returned by the server',async()=>{
 const view=mount('blocked',{taskError:'请先在企微连接中启用业务 API 能力'})
 try{await view.click('自动生成会议链接');assert.match(text(view.root),/请先在企微连接中启用业务 API 能力/);assert.doesNotMatch(text(view.root),/会议未能开始生成/)}finally{view.app.unmount()}
})
test('manual meeting permission does not expose automatic generation or query its preview',async()=>{
 const view=mount('pending',{buttons:['meeting']})
 try{
  await settle()
  assert.match(text(view.root),/当前账号未获自动生成会议权限/)
  assert.ok(all(view.root).some(n=>n.type==='button'&&text(n)==='保存会议链接'))
  assert.ok(!all(view.root).some(n=>n.type==='button'&&text(n)==='自动生成会议链接'))
  view.props.appointment={...view.props.appointment,meetingUrl:'https://example.invalid/synthetic',meetingTask:{provider:'wecom',state:'ready'}}
  await settle()
  assert.equal(view.calls.length,0)
  assert.match(text(view.root),/当前账号未获会议发送预览权限/)
 }finally{view.app.unmount()}
})
test('permission failures remain visible inside the modal instead of a generic save failure',async()=>{
 const view=mount('pending',{failure:'当前操作没有权限'})
 try{await view.click('自动生成会议链接');assert.match(text(view.root),/当前操作没有权限/);assert.doesNotMatch(text(view.root),/会议链接未保存/);assert.equal(view.timers.size,0)}finally{view.app.unmount()}
})
test('task failure replaces progress and closing the panel stops polling',async()=>{
 const view=mount()
 await view.click('自动生成会议链接')
 view.props.appointment={...view.props.appointment,meetingTask:{provider:'wecom',state:'failed',errorMessage:'合成权限错误'}}
 await settle();assert.doesNotMatch(text(view.root),/正在生成会议链接/);assert.match(text(view.root),/合成权限错误/);assert.equal(view.timers.size,0)
 view.props.appointment={...view.props.appointment,meetingTask:{provider:'wecom',state:'running'}}
 await settle();assert.equal(view.timers.size,1)
 view.app.unmount();assert.equal(view.timers.size,0)
})
test('meeting dialog is modal and refreshes its appointment without closing',()=>{
 const board=fs.readFileSync(new URL('../src/views/recruitment/RecruitmentBoard.vue',import.meta.url),'utf8')
 const dialog=board.match(/<el-dialog v-model="meetingOpen"[\s\S]*?<\/el-dialog>/)?.[0]
 assert.ok(dialog)
 for(const attribute of [':modal="true"',':close-on-click-modal="false"',':close-on-press-escape="false"','append-to-body','@changed="refreshMeeting"','@closed="load()"'])assert.ok(dialog.includes(attribute),attribute)
 assert.doesNotMatch(dialog,/@changed="[^"]*meetingOpen=false/)
 assert.match(board,/meetingAppointment\.value=record/)
})

test('adjusted provider reservation is visible without changing the approved calendar or sending',async()=>{
 const view=mount('pending',{previewContent:{externalMeetingWindow:{adjusted:true,startAt:'2026-10-21T03:52:53Z',endAt:'2026-10-21T04:33:00Z'}}})
 try{
  view.props.appointment={...view.props.appointment,meetingUrl:'https://example.invalid/synthetic',meetingTask:{provider:'wecom',state:'ready'}}
  await settle()
  assert.match(text(view.root),/外部会议时间已调整/)
  assert.match(text(view.root),/11:52:53/)
  assert.match(text(view.root),/12:33:00/)
  assert.match(text(view.root),/面试与日程仍保留原确认时间/)
  assert.equal(view.calls.filter(c=>c.name==='confirmMeetingSend').length,0)
 }finally{view.app.unmount()}
})

test('historical appointment explains the manual link requirement and blocks automatic creation',async()=>{
 const view=mount('pending',{setup:{ready:false,errorMessage:'历史会议只能手动粘贴会议链接'}})
 try{
  await view.click('自动生成会议链接')
  assert.match(text(view.root),/历史会议只能手动粘贴会议链接/)
  assert.equal(view.calls.length,0)
  assert.equal(view.timers.size,0)
 }finally{view.app.unmount()}
})

test('LiveKit is an additional explicitly authorized action and cannot replace the default on render',async()=>{
 const view=mount('pending',{buttons:[...meetingButtons,'rtcCreate']})
 try{await settle();assert.match(text(view.root),/准备系统视频面试/);assert.equal(view.calls.filter(c=>c.name==='rtcCreate').length,0);await view.click('准备系统视频面试');assert.equal(view.calls.filter(c=>c.name==='rtcCreate').length,1);assert.deepEqual(view.calls.find(c=>c.name==='rtcCreate').input,{'rtcMeeting.create':{appointmentId:'synthetic-1',expectedRevision:1}})}finally{view.app.unmount()}
})

test('physical interview defaults to the first company address and sends only after HR confirms the edited address',async()=>{
 const view=mount('pending',{appointment:{companyAddresses:['合成公司地址甲','合成公司地址乙']}})
 try{
  const type=all(view.root).find(n=>n.props['aria-label']==='面试方式')
  type.props['onUpdate:modelValue']('offline');await settle()
  const field=all(view.root).find(n=>n.props['aria-label']==='面试地址')
  assert.equal(field.props.modelValue,'合成公司地址甲');assert.equal(view.calls.length,0)
  field.props['onUpdate:modelValue']('修改后的合成面试室');await settle()
  await view.click('确认并发送线下安排')
  assert.deepEqual(view.calls.map(c=>c.name),['meeting'])
  const sent=view.calls[0].input['recruitment.meeting']
  assert.match(sent.requestId,/^[0-9a-f-]{36}$/);assert.deepEqual(sent.ccEmployeeIds,[])
  const {requestId,ccEmployeeIds,...arrangement}=sent
  assert.deepEqual(arrangement,{id:'synthetic-1',expectedRevision:1,meetingMode:'offline',meetingAddress:'修改后的合成面试室',verified:true})
  assert.ok(view.messages.some(m=>m.includes('申请详情')))
 }finally{view.app.unmount()}
})
test('reopening an offline arrangement uses its saved address rather than the changed company default',async()=>{
 const view=mount('pending',{appointment:{meetingMode:'offline',meetingAddress:'上次确认地址',companyAddresses:['新的公司默认地址']}})
 try{
  assert.equal(all(view.root).find(n=>n.props['aria-label']==='面试地址').props.modelValue,'上次确认地址')
  assert.ok(!text(view.root).includes('自动生成会议链接'));assert.equal(view.calls.length,0)
 }finally{view.app.unmount()}
})
test('empty address and missing meeting permission never dispatch an offline arrangement',async()=>{
 for(const options of [{appointment:{meetingMode:'offline'}},{appointment:{meetingMode:'offline',meetingAddress:'地址'},buttons:[]}]){
  const view=mount('pending',options)
  try{await view.click('确认并发送线下安排');assert.equal(view.calls.length,0);assert.ok(text(view.root).match(/请填写面试地址|未获会议安排权限/))}finally{view.app.unmount()}
 }
})

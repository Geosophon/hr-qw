<script setup lang="ts">
import {computed,onBeforeUnmount,ref,watch} from 'vue'
import {dataset,useDataService,useMenuStore,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import RescheduleCleanupStatus from './RescheduleCleanupStatus.vue'
import MeetingText from './MeetingText.vue'
import MeetingArrangementRecipients from './MeetingArrangementRecipients.vue'
import MeetingArrangementHistory from './MeetingArrangementHistory.vue'
import RtcChannelPanel from './RtcChannelPanel.vue'
const props=defineProps<{appointment:Row}>(),emit=defineEmits<{changed:[]}>(),service=useDataService('appointmentList')
const menus=useMenuStore(),requestOptions={skipErrorMessage:true}
const permissions=computed(()=>new Set((menus.buttons?.appointmentList||[]).map(button=>button.buttonId)))
function allowed(button:string){return permissions.value.has(button)}
const copies=ref<string[]>((props.appointment.arrangementCopies||[]).map(String))
let sendSignature='',sendId=''
function sendMeta(){const signature=JSON.stringify([props.appointment.id,props.appointment.revision,address.value,link.value,copies.value]);if(signature!==sendSignature){sendSignature=signature;sendId=crypto.randomUUID()}return {requestId:sendId,ccEmployeeIds:copies.value}}
watch(()=>props.appointment.id,()=>{copies.value=(props.appointment.arrangementCopies||[]).map(String);sendSignature=''})
const editing=ref(false),mode=ref(allowed('autoMeeting')?'auto':'manual'),link=ref(''),verified=ref(false),externalId=ref(''),busy=ref(false),error=ref('')
watch(()=>allowed('autoMeeting'),canGenerate=>{if(!canGenerate&&mode.value==='auto')mode.value='manual'})
const arrangementType=ref(props.appointment.meetingMode==='offline'?'offline':'online')
const address=ref(String(props.appointment.meetingAddress||props.appointment.companyAddresses?.[0]||''))
watch(()=>props.appointment.id,()=>{arrangementType.value=props.appointment.meetingMode==='offline'?'offline':'online';address.value=String(props.appointment.meetingAddress||props.appointment.companyAddresses?.[0]||'')})
const localSubmitted=ref(''),localAutoSubmitted=ref('')
function submissionKey(kind:string,value:unknown){return JSON.stringify([props.appointment.id,props.appointment.startAt,props.appointment.endAt,props.appointment.participantRevision,kind,String(value||'').trim()])}
const persistedKey=computed(()=>submissionKey(props.appointment.meetingMode==='offline'?'offline':'manual',props.appointment.meetingMode==='offline'?props.appointment.meetingAddress:props.appointment.meetingInvitation||props.appointment.meetingUrl))
const hasSubmission=computed(()=>!!localSubmitted.value||!!localAutoSubmitted.value||!!props.appointment.arrangementLastSendId||props.appointment.arrangementSubmitted===true||props.appointment.meetingTask?.sendState==='submitted')
const offlineSubmitted=computed(()=>{const key=submissionKey('offline',address.value);return localSubmitted.value===key||props.appointment.arrangementSubmitted===true&&persistedKey.value===key})
const manualSubmitted=computed(()=>{const key=submissionKey('manual',link.value.trim()||props.appointment.meetingInvitation||props.appointment.meetingUrl);return localSubmitted.value===key||props.appointment.arrangementSubmitted===true&&persistedKey.value===key})
const automaticSubmitted=computed(()=>preview.value?.sendState==='submitted'||props.appointment.meetingTask?.sendState==='submitted'||localAutoSubmitted.value===submissionKey('auto',props.appointment.meetingTask?.id))
watch(()=>props.appointment.id,()=>{localSubmitted.value='';localAutoSubmitted.value=''})
async function saveOffline(){
  if(busy.value||generating.value||checking.value||offlineSubmitted.value)return
  error.value=''
  if(!allowed('meeting')){error.value='当前账号未获会议安排权限';return}
  if(!address.value.trim()){error.value='请填写面试地址';return}
  busy.value=true
  try{await service.button('meeting').exec({'recruitment.meeting':{id:props.appointment.id,expectedRevision:props.appointment.revision,meetingMode:'offline',meetingAddress:address.value.trim(),verified:true,...sendMeta()}},requestOptions);localSubmitted.value=submissionKey('offline',address.value);ElMessage.success('线下面试安排已确认，应聘人可在申请详情查看，通知已提交');sendSignature='';preview.value=undefined;emit('changed')}
  catch(e:any){error.value=e.message||'线下安排未保存'}finally{busy.value=false}
}
const preview=ref<Row>(),previewVisible=ref(true),previewBusy=ref(false)
const generationQueued=ref(false)
const generating=computed(()=>generationQueued.value||['pending','running'].includes(props.appointment.meetingTask?.state))
const checking=computed(()=>props.appointment.meetingTask?.autoRecovery?.active===true)
const setupError=computed(()=>props.appointment.meetingProvider!=='livekit'&&props.appointment.meetingSetup?.ready===false?String(props.appointment.meetingSetup.errorMessage||'自动会议配置未就绪，请联系管理员核查'):'')
const content=computed(()=>preview.value?.content),schedule=computed(()=>content.value?.calendar?.schedule)
const hrReminder=computed(()=>content.value?.calendarPurpose==='hr_reminder')
function windowTime(value:unknown){const date=new Date(String(value));return Number.isFinite(date.getTime())?date.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'待核查'}
const cleanupPending=computed(()=>props.appointment.previousArrangement?.meetingState==='pending'||['pending','running'].includes(props.appointment.previousArrangement?.calendarState))
const labels:Record<string,string>={pending:'等待执行',running:'处理中',ready:'已生成',blocked:'待配置或处理',failed:'失败',unknown:'外部结果待核查',cancelled:'已取消',synced:'已同步',accepted:'渠道已受理',accepted_after_cancel:'业务变化后受理，待核查',succeeded:'站内可见'}
let timer:ReturnType<typeof setTimeout>|undefined
let disposed=false,requestVersion=0
function stopPoll(){if(timer)clearTimeout(timer);timer=undefined}
function poll(){stopPoll();if(disposed)return;timer=setTimeout(()=>{if(!disposed){emit('changed');if(cleanupPending.value||generating.value||checking.value||preview.value?.sendState==='submitted'){if(preview.value?.sendState==='submitted')void loadPreview();poll()}}},checking.value?2000:4000)}
watch(()=>props.appointment.id,()=>{requestVersion++;link.value='';verified.value=false;error.value='';mode.value=allowed('autoMeeting')?'auto':'manual';editing.value=false;preview.value=undefined;previewVisible.value=true;generationQueued.value=false})
watch(()=>[props.appointment,props.appointment.id,props.appointment.revision,props.appointment.meetingTask?.state,props.appointment.meetingTask?.sendState,checking.value,cleanupPending.value],()=>{
  stopPoll()
  if(props.appointment.meetingTask)generationQueued.value=false
  if(cleanupPending.value||generating.value||checking.value)poll()
  if(props.appointment.meetingMode!=='offline'&&['wecom','livekit'].includes(props.appointment.meetingTask?.provider)&&props.appointment.meetingTask?.state==='ready'&&props.appointment.state==='confirmed')void loadPreview()
},{immediate:true})
onBeforeUnmount(()=>{disposed=true;requestVersion++;stopPoll()})
async function loadPreview(){
  if(previewBusy.value||disposed||!allowed('meetingPreview'))return
  const version=requestVersion,id=props.appointment.id
  previewBusy.value=true
  try{
    const response=await service.button('meetingPreview').query({'recruitment.meetingPreview':{id,ccEmployeeIds:copies.value}},requestOptions)
    if(disposed||version!==requestVersion||id!==props.appointment.id)return
    error.value='';const value:any=dataset(response,'recruitment.meetingPreview');preview.value=value?.data??value
    const outstanding=preview.value?.sendState==='submitted'&&([preview.value?.calendar?.state,...(preview.value?.notifications||[]).map((item:Row)=>item.state)].some(state=>['pending','running'].includes(state)))
    if(outstanding||cleanupPending.value)poll();else if(!['pending','running'].includes(props.appointment.meetingTask?.state))stopPoll()
  }catch(e:any){if(!disposed&&version===requestVersion)error.value=e.message||'发送预览未读取'}finally{previewBusy.value=false}
}
async function save(){if(busy.value||generating.value||mode.value==='manual'&&manualSubmitted.value)return;busy.value=true;error.value='';try{
  if(!allowed(mode.value==='auto'?'autoMeeting':'meeting'))throw new Error(mode.value==='auto'?'当前账号未获自动生成会议权限，请联系管理员授权':'当前账号未获保存会议链接权限，请联系管理员授权')
  if(mode.value==='auto'&&setupError.value)throw new Error(setupError.value)
  if(mode.value==='auto'){
    const response=await service.button('autoMeeting').exec({'recruitment.autoMeeting':{id:props.appointment.id,expectedRevision:props.appointment.revision}},requestOptions)
    const result:any=dataset(response,'recruitment.autoMeeting'),value=result?.data??result,state=value?.state
    generationQueued.value=['pending','running'].includes(state)
    if(generationQueued.value)poll()
    if(state==='blocked')error.value=value?.errorMessage||'会议未能开始生成，请查看下方任务原因，处理配置或权限后重试。'
  }
  else{if(!link.value.trim()||!verified.value)throw new Error('请粘贴会议邀请或链接，并确认已核实');await service.button('meeting').exec({'recruitment.meeting':{id:props.appointment.id,expectedRevision:props.appointment.revision,meetingUrl:link.value.trim(),verified:true,...sendMeta()}},requestOptions)}
  if(mode.value==='manual')localSubmitted.value=submissionKey('manual',link.value);sendSignature='';previewVisible.value=true;editing.value=false;if(mode.value==='manual')ElMessage.success('会议链接已保存');emit('changed')
}catch(e:any){error.value=e.message||'会议链接未保存'}finally{busy.value=false}}
function copiesChanged(){requestVersion++;if(preview.value&&preview.value.sendState!=='submitted')preview.value={...preview.value,stale:true}}
async function confirmSend(){
  if(!preview.value||busy.value||automaticSubmitted.value||preview.value.stale)return
  if(!allowed('confirmMeetingSend')){error.value='当前账号未获确认发送会议权限，请联系管理员授权';return}
  busy.value=true;error.value=''
  try{await service.button('confirmMeetingSend').exec({'recruitment.confirmMeetingSend':{id:preview.value.id,expectedRevision:preview.value.appointmentRevision,previewRevision:preview.value.previewRevision,requestId:sendMeta().requestId}},requestOptions);localAutoSubmitted.value=submissionKey('auto',props.appointment.meetingTask?.id);sendSignature='';ElMessage.success('已确认发送，请查看日程和通知处理状态');await loadPreview();emit('changed')}
  catch(e:any){error.value=e.message||'未确认发送，请刷新预览后重试'}finally{busy.value=false}
}
function editInvitation(){link.value=String(props.appointment.meetingInvitation||props.appointment.meetingUrl||'');mode.value='manual';verified.value=false;error.value='';editing.value=true}
async function reconcile(){if(!allowed('meetingReconcile')){error.value='当前账号未获核查会议权限，请联系管理员授权';return}const id=externalId.value.trim()||props.appointment.meetingTask?.externalMeetingId;if(!id)return;busy.value=true;error.value='';try{await service.button('meetingReconcile').exec({'recruitment.meetingReconcile':{id:props.appointment.meetingTask.id,externalId:id}},requestOptions);emit('changed')}catch(e:any){error.value=e.message||'会议核查未完成'}finally{busy.value=false}}
</script>
<template>
  <section v-loading="busy" class="meeting-panel">
    <h3>会议安排</h3>
    <el-radio-group v-model="arrangementType" aria-label="面试方式" :disabled="busy"><el-radio-button value="offline">线下</el-radio-button><el-radio-button value="online">线上</el-radio-button></el-radio-group>
    <section v-if="arrangementType==='offline'" class="meeting-preview">
      <h4>线下面试地址</h4>
      <el-select v-if="appointment.companyAddresses?.length" v-model="address" placeholder="选择公司地址" aria-label="选择公司地址" style="width:100%"><el-option v-for="item in appointment.companyAddresses" :key="item" :label="item" :value="item"/></el-select>
      <p v-else class="meeting-hint">公司介绍尚未发布地址，可直接填写本次面试地址。</p>
      <el-input v-model="address" type="textarea" :autosize="{minRows:3,maxRows:6}" maxlength="1000" show-word-limit aria-label="面试地址" placeholder="填写详细面试地址，可修改所选公司地址" style="margin:12px 0"/>
      <p class="meeting-hint">确认后通知应聘人，地址将显示在其申请详情中。</p>
      <el-alert v-if="error" :title="error" type="error" :closable="false"/>
      <p v-if="generating||checking" class="meeting-hint">线上会议正在创建或核查，请完成后再切换线下。</p>
      <MeetingArrangementRecipients v-model="copies" :appointment="appointment" :disabled="busy" @update:model-value="copiesChanged"/>
      <el-button v-if="appointment.state==='confirmed'&&appointment.mode==='human'" type="primary" :loading="busy" :disabled="!allowed('meeting')||!address.trim()||generating||checking||offlineSubmitted" @click="saveOffline">{{offlineSubmitted?'已提交发送':hasSubmission?'确认并发送更新后的安排':'确认并发送线下安排'}}</el-button>
    </section>
    <template v-else><RtcChannelPanel :appointment="appointment" @changed="emit('changed')"/>
    <p v-if="appointment.meetingTask?.title">会议主题：{{appointment.meetingTask.title}}</p>
    <RescheduleCleanupStatus :previous="appointment.previousArrangement"/>
    <el-alert v-if="['replaced','cancelled'].includes(appointment.state)" title="本安排已作废，请以最新面试安排和会议邀请为准。" type="warning" :closable="false"/>
    <MeetingText v-if="appointment.meetingProvider!=='livekit'&&appointment.meetingUrl&&appointment.state==='confirmed'" :text="appointment.meetingUrl" :meeting-url="appointment.meetingUrl"/>
    <section v-if="appointment.meetingUrl&&!editing" class="meeting-invitation">
      <h4>会议邀请</h4><p class="meeting-invitation-text"><MeetingText :text="appointment.meetingInvitation||appointment.meetingUrl" :meeting-url="appointment.state==='confirmed'?appointment.meetingUrl:undefined"/></p>
      <el-button v-if="appointment.state==='confirmed'&&appointment.mode==='human'&&appointment.meetingState==='manual_ready'" link type="primary" @click="editInvitation">{{appointment.meetingInvitation?'修改邀请文字':'补充邀请文字'}}</el-button>
    </section>
    <p v-if="appointment.meetingTask">{{appointment.meetingTask.operation==='cancel'?'原会议取消任务':'自动任务'}}：{{checking?(appointment.meetingTask.state==='running'?'正在自动核查':'等待自动核查'):appointment.meetingTask.operation==='cancel'&&appointment.meetingTask.state==='ready'?'已取消':labels[appointment.meetingTask.state]||appointment.meetingTask.state}}<template v-if="appointment.meetingTask.errorMessage&&(!setupError||appointment.meetingTask.state==='unknown')"> · {{appointment.meetingTask.errorMessage}}</template></p>
    <el-alert v-if="setupError&&mode==='auto'" :title="setupError" type="warning" :closable="false"/>
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <el-alert v-if="checking" title="会议已创建，系统正在自动核查并绑定" description="此窗口会自动更新进度，核查完成后显示会议链接和发送预览。无需手动绑定，也不会重复创建会议。" type="info" show-icon :closable="false"/>
    <p v-if="checking&&appointment.meetingTask.state==='unknown'&&appointment.meetingTask.autoRecovery.nextAt" class="meeting-hint">下次核查时间：{{windowTime(appointment.meetingTask.autoRecovery.nextAt)}}（北京时间）</p>
    <el-alert v-if="generating&&!checking" title="正在生成会议链接，请稍候…" description="此窗口会自动更新；会议管理员和参会人均为面试官，企微可能直接发出会议邀请。HR 提醒日程和面试官通知在确认发送后处理。" type="info" show-icon :closable="false"/>
    <section v-if="preview&&appointment.state==='confirmed'" v-loading="previewBusy" class="meeting-preview">
      <template v-if="previewVisible">
        <h4>{{preview.sendState==='submitted'?'已确认发送的内容':'请确认待发送内容'}}</h4>
        <el-alert v-if="preview.stale" title="预约、权限或收件人已变化，旧发送内容需核查。" type="warning" :closable="false"/>
        <el-button link type="primary" :disabled="previewBusy||busy" @click="loadPreview">刷新预览与状态</el-button>
        <el-alert v-if="content?.externalMeetingWindow?.adjusted" title="外部会议时间已调整" :description="`会议：${windowTime(content.externalMeetingWindow.startAt)} — ${windowTime(content.externalMeetingWindow.endAt)}（北京时间）。面试与日程仍保留原确认时间。`" type="warning" :closable="false"/>
        <h5>{{hrReminder?'HR 提醒日程':'企业微信日程邀请'}}</h5>
        <p v-if="hrReminder">日程接收人：{{content?.calendarRecipient?.employeeName}}（安排 HR）；仅提醒跟进，无需参加会议。</p>
        <p>{{schedule?.summary}}</p>
        <p class="meeting-invitation-text"><MeetingText :text="String(schedule?.description||'').split('\n').slice(1).join('\n')" :meeting-url="hrReminder?undefined:content?.meetingUrl" :task-url="content?.calendarEntry||content?.entry" :task-label="hrReminder?'查看面试安排':undefined"/></p>
        <p>日程提醒：开始前 {{Number(schedule?.reminders?.remind_before_event_secs)/60}} 分钟。{{hrReminder?'仅向安排 HR 同步此提醒日程。':'面试官在企微中处理邀请。'}}</p>
        <p v-if="content?.copies?.length">抄送人：{{content.copies.map((person:Row)=>person.employeeName).join('、')}}；通知和日程标题追加“-抄送”。</p><h5>企业微信通知及站内通知</h5><p>通知收件人：{{(content?.employees||[{employeeName:content?.employeeName}]).map((person:Row)=>person.employeeName).join('、')}}（面试官）</p><p class="meeting-invitation-text"><MeetingText :text="content?.message" :meeting-url="content?.meetingUrl" :task-url="content?.entry"/></p>
        <p class="meeting-hint">后续按已有面试提醒时间发送提醒；会议链接可以直接打开官方入会入口。</p>
        <MeetingArrangementRecipients v-model="copies" :appointment="appointment" :disabled="busy" @update:model-value="copiesChanged"/>
        <template v-if="preview.sendState==='submitted'">
          <p>日程：{{labels[preview.calendar?.state]||preview.calendar?.state||'待登记'}}<template v-if="preview.calendar?.errorMessage"> · {{preview.calendar.errorMessage}}</template></p>
          <p v-for="notice in preview.notifications||[]" :key="notice.id">{{notice.channel==='wecom'?'企微通知':'站内通知'}}：{{labels[notice.state]||notice.state}}<template v-if="notice.errorMessage"> · {{notice.errorMessage}}</template></p>
          <p class="meeting-hint">渠道受理不代表送达，{{hrReminder?'日程同步不代表 HR 已查看提醒。':'日程同步不代表面试官已接受。'}}</p>
        </template>
        <div v-else class="meeting-actions"><el-button @click="previewVisible=false">暂不发送</el-button><el-button type="primary" :disabled="busy||previewBusy||preview.stale||automaticSubmitted||!allowed('confirmMeetingSend')" @click="confirmSend">{{automaticSubmitted?'已提交发送':'确认发送'}}</el-button><p v-if="!allowed('confirmMeetingSend')" class="meeting-hint">当前账号未获确认发送会议权限，请联系管理员授权。</p></div>
      </template>
      <el-button v-else type="primary" plain @click="previewVisible=true;loadPreview()">查看待发送内容</el-button>
    </section>
    <template v-else-if="['wecom','livekit'].includes(appointment.meetingTask?.provider)&&appointment.meetingTask?.state==='ready'&&appointment.state==='confirmed'">
      <el-button v-if="allowed('meetingPreview')" plain :loading="previewBusy" @click="loadPreview">查看发送预览</el-button>
      <el-alert v-else title="当前账号未获会议发送预览权限，请联系管理员授权。" type="warning" :closable="false"/>
    </template>
    <template v-if="appointment.meetingProvider!=='livekit'&&!checking&&appointment.state==='confirmed'&&appointment.mode==='human'&&(!appointment.meetingUrl||editing)">
      <template v-if="appointment.meetingTask?.state==='unknown'">
        <p>请从{{appointment.meetingTask.provider==='livekit'?'系统视频服务':appointment.meetingTask.provider==='wecom'?'企业微信':'腾讯会议'}}后台核查对应会议：{{appointment.meetingTask.requestMarker}}</p>
        <el-input v-if="appointment.meetingTask.provider!=='livekit'" v-model="externalId" :placeholder="appointment.meetingTask.externalMeetingId||'外部会议ID'"/><el-button :disabled="!allowed('meetingReconcile')" @click="reconcile">核查并绑定</el-button><p v-if="!allowed('meetingReconcile')" class="meeting-hint">当前账号未获核查会议权限，请联系管理员授权。</p>
      </template>
      <template v-else>
        <el-alert v-if="!allowed('autoMeeting')" title="当前账号未获自动生成会议权限，请联系管理员授权；可先使用外部手动生成后粘贴。" type="warning" :closable="false"/>
        <el-radio-group v-if="!editing" v-model="mode"><el-radio-button value="auto" :disabled="!allowed('autoMeeting')">自动生成</el-radio-button><el-radio-button value="manual" :disabled="!allowed('meeting')">外部手动生成后粘贴</el-radio-button></el-radio-group>
        <el-input v-if="mode==='manual'" v-model="link" type="textarea" :autosize="{minRows:5,maxRows:10}" maxlength="10000" show-word-limit aria-label="会议邀请文字或链接" placeholder="粘贴完整腾讯会议或企业微信会议邀请，系统会自动提取会议链接" style="margin:12px 0"/>
        <p v-else>未超过确认的面试结束时间，即可生成企业微信会议，会议管理员和参会人均为面试官。安排 HR 无需参会，另收提醒日程；HR 日程和面试官通知仍需预览并确认发送。</p>
        <p v-if="mode==='auto'" class="meeting-hint">已开始的面试按当前时间＋5分钟创建外部会议；若新开始时间达到原结束时间，按原面试时长顺延会议结束。面试与系统日程保留原确认时间。历史会议只能手动粘贴会议链接。</p>
        <MeetingArrangementRecipients v-if="mode==='manual'" v-model="copies" :appointment="appointment" :disabled="busy" @update:model-value="copiesChanged"/>
        <div class="meeting-actions"><el-checkbox v-if="mode==='manual'" v-model="verified">已核实时间、链接及参与权限</el-checkbox><el-button type="primary" :loading="generating" :disabled="generating||mode==='manual'&&manualSubmitted||!allowed(mode==='auto'?'autoMeeting':'meeting')||mode==='auto'&&!!setupError" @click="save">{{generating?'正在生成会议链接':mode==='auto'?'自动生成会议链接':manualSubmitted?'已提交发送':hasSubmission?'确认并发送更新后的安排':'保存会议链接'}}</el-button></div>
      </template>
    </template>
    </template>
    <MeetingArrangementRecipients v-if="appointment.state==='confirmed'&&appointment.mode==='human'&&appointment.meetingUrl&&!editing&&!['wecom','livekit'].includes(appointment.meetingProvider)&&arrangementType==='online'" v-model="copies" :appointment="appointment" :disabled="busy" @update:model-value="copiesChanged"/>
    <MeetingArrangementHistory :appointment="appointment" :copies="copies" :preview-revision="preview?.previewRevision" @changed="emit('changed')"/>
  </section>
</template>
<style scoped>
.meeting-invitation-text{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8;margin:12px 0}
.meeting-preview{margin:16px 0;padding:16px;background:var(--el-fill-color-light);border-radius:8px}
.meeting-preview h5{font-size:14px;margin:20px 0 8px}
.meeting-hint{color:var(--el-text-color-secondary);font-size:13px;line-height:1.6}
.meeting-actions{display:flex;align-items:center;justify-content:flex-end;gap:16px;flex-wrap:wrap}
.meeting-actions :deep(.el-checkbox){height:auto;margin-right:auto;min-width:0}
.meeting-actions :deep(.el-checkbox__label){white-space:normal;line-height:1.5}
.meeting-actions>.el-button{flex-shrink:0}
</style>

<script setup lang="ts">
import 'dayjs/locale/zh-cn'
import {interviewTime} from '@/domain/interviewTime'
import {computed,nextTick,onBeforeUnmount,ref,watch} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import InterestPicker from './InterestPicker.vue'
import ResumeWorkspace from '@/components/resume/ResumeWorkspace.vue'
import ResumeDataEditor from '@/components/resume/ResumeDataEditor.vue'
import {normalizeResumeData} from '../../domain/resumeData'
import {useWindowSize} from '@vueuse/core'
import {schedulingRange,minuteDate,interviewDuration,manualSelections,canSendHistoricalRange,confirmationDeadline,initialManualStarts,nextManualStart} from './schedulingRange'
const {width}=useWindowSize()
const props=defineProps<{open?:boolean;lookup?:Row;appointment?:Row;entryContext?:Row}>()
const emit=defineEmits<{"update:open":[value:boolean];changed:[]}>()
const service=useDataService('appointmentList'),dialog=ref(false),busy=ref(false),error=ref(''),preview=ref<Row>(),applicationId=ref(''),interviewerId=ref(''),range=ref<[Date,Date]>([new Date(),new Date()]),reason=ref(''),page=ref(1)
const selectedEmployeeName=ref('')
const interestOpen=ref(false),interestLoading=ref(false),ignoreInterests=ref(true)
let interestRequest=0
const interestPeople=computed<Row[]>(()=>preview.value?.interestPeople??chosen.value?.interestPeople??[])
const selectedProfile=computed(()=>preview.value?.profiles?.find((person:Row)=>String(person.id)===String(interviewerId.value)))
const confirmationExpiresAt=ref<Date|null>(null)
const durationMinutes=ref<number|null>(30),timeSource=ref('matched'),manualSlots=ref<{key:number;start:Date|null}[]>([])
let nextSlotKey=0
const historicalRange=computed(()=>canSendHistoricalRange(range.value,durationMinutes.value))
const canOffer=computed(()=>!interestLoading.value&&!interestOpen.value&&!!applicationId.value&&(mode.value==='digital'||!!preview.value&&!!interviewerId.value&&(timeSource.value==='manual'?manualSlots.value.length>0:!!preview.value.total||historicalRange.value)))
function addManualSlot(){try{const start=nextManualStart(manualSlots.value,range.value?.[0]??undefined,preview.value?.interviewerAvailability,durationMinutes.value);manualSlots.value.push({key:++nextSlotKey,start});error.value=start?'':'暂无符合面试官设置的可用默认时段，请手动填写开始时间'}catch(e){error.value=e instanceof Error?e.message:'默认时段生成失败'}}
function manualEnd(start:Date|null){return start?interviewTime(start.getTime()+(durationMinutes.value??30)*60000):'—'}
watch(timeSource,source=>{
 if(source!=='manual'||manualSlots.value.length)return
 try{
  manualSlots.value=initialManualStarts(range.value?.[0]??minuteDate(),durationMinutes.value,preview.value?.interviewerAvailability).map(start=>({key:++nextSlotKey,start}))
  if(!manualSlots.value.length){addManualSlot();return}
  error.value=''
 }catch(e){error.value=e instanceof Error?e.message:'默认时段生成失败，请调整开始时间和面试时长'}
})
const resumeOpen=ref(false),resume=ref<Row>()
const picker=ref(false),candidates=ref<Row[]>([]),total=ref(0),candidatePage=ref(1),candidatePageSize=ref(10),keyword=ref(''),stage=ref(''),chosen=ref<Row>(),mode=ref('digital'),digitalSlots=ref<{range:[Date,Date]|null}[]>([{range:null}])
const stages=[['全部可安排简历',''],['待初面','waiting_interview:1'],['初面通过','interview_passed:1'],['待二面','waiting_interview:2'],['二面通过','interview_passed:2'],['待三面','waiting_interview:3'],['三面通过','interview_passed:3'],['待后续面试','waiting_interview']]

const educationLabels:Record<string,string>={any:'未说明',high_school:'高中',college:'大专',bachelor:'本科',master:'硕士',doctor:'博士'}
function round(n:any){return ({1:'初面',2:'二面',3:'三面'} as Record<string,string>)[String(n)]||`第${n}轮面试`}
function value(res:any,key:string){const d:any=dataset(res,key);return d?.data??d}
function stamp(raw:any){return raw?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(raw)):'—'}
let candidateRequest=0
onBeforeUnmount(()=>{candidateRequest++;interestRequest++})
async function loadCandidates(reset=false){
 if(reset)candidatePage.value=1
 const request=++candidateRequest
 busy.value=true;error.value=''
 try{
  const [state,n]=stage.value.split(':')
  const result=value(await service.button('applications').query({'schedule.applications':{page:candidatePage.value,pageSize:candidatePageSize.value,keyword:keyword.value,...(state?{state}:{}),...(n?{roundNo:Number(n)}:{})}}),'schedule.applications')
  if(request!==candidateRequest)return
  candidates.value=result.rows||[];total.value=Number(result.total||0)
 }catch(e:any){if(request!==candidateRequest)return;candidates.value=[];total.value=0;error.value=e.message||'简历读取失败'}
 finally{if(request===candidateRequest)busy.value=false}
}
async function open(){interestRequest++;interestOpen.value=false;interestLoading.value=false;ignoreInterests.value=true;applicationId.value=String(props.appointment?.applicationRecordId||'');chosen.value=props.appointment?{candidateName:props.appointment.candidateName,title:props.appointment.title,nextRoundNo:props.appointment.roundNo}:undefined;interviewerId.value='';preview.value=undefined;reason.value='';confirmationExpiresAt.value=null;mode.value=props.appointment?.mode||'digital';digitalSlots.value=[{range:null}];durationMinutes.value=30;timeSource.value='matched';manualSlots.value=[];range.value=[minuteDate(),minuteDate(Date.now()+7*86400000)];page.value=1;dialog.value=true;error.value='';if(props.entryContext&&!props.appointment){
 mode.value='human';await nextTick()
 chosen.value={...props.entryContext};applicationId.value=String(props.entryContext.id);interviewerId.value=String(props.entryContext.interviewerId||'');selectedEmployeeName.value=String(props.entryContext.employeeName||'');ignoreInterests.value=props.entryContext.ignoreInterests??!props.entryContext.interviewerId;picker.value=false
 }else if(!props.appointment){selectedEmployeeName.value='';picker.value=true;loadCandidates(true)}else{try{const d=value(await service.button('detail').query({'recruitment.appointmentDetail':{id:props.appointment.id}}),'recruitment.appointmentDetail');chosen.value={...chosen.value,revision:d.applicationRevision}}catch(e:any){error.value=e.message}}}
function slotBound(index:number,bound:0|1,value:Date|null){const current=digitalSlots.value[index].range;digitalSlots.value[index].range=[bound===0?value:current?.[0],bound===1?value:current?.[1]] as [Date,Date]}
async function select(app:Row){selectedEmployeeName.value='';chosen.value=app;applicationId.value=String(app.id);interviewerId.value='';preview.value=undefined;picker.value=false;ignoreInterests.value=true;interestOpen.value=false;await loadInterests()}
async function loadInterests(){
 const id=applicationId.value,request=++interestRequest;interestLoading.value=true;preview.value=undefined;error.value=''
 try{
  const entry=value(await service.button('plan').query({'schedule.entryContext':{applicationRecordId:id}}),'schedule.entryContext')
  if(request!==interestRequest||id!==applicationId.value||!dialog.value)return
  chosen.value={...chosen.value,...entry};interestOpen.value=!!entry.interestPeople?.length
 }catch(e:any){if(request===interestRequest){error.value=e.message||'面试意愿读取失败，请重试';chosen.value=undefined;applicationId.value=''}}finally{if(request===interestRequest)interestLoading.value=false}
}
function chooseInterested(person?:Row){
 interestOpen.value=false;ignoreInterests.value=!person;preview.value=undefined
 if(person)mode.value='human'
 interviewerId.value=person?String(person.interviewerId):'';selectedEmployeeName.value=String(person?.employeeName||'')
}
function changeCandidate(){picker.value=true;loadCandidates(true)}
watch(()=>props.open,v=>{if(v)open()},{immediate:true})
watch(dialog,v=>{if(!v){interestRequest++;interestOpen.value=false;interestLoading.value=false}emit('update:open',v)})
watch(mode,()=>{preview.value=undefined;interviewerId.value='';selectedEmployeeName.value=''},{flush:'sync'})
watch([range,durationMinutes],()=>{preview.value=undefined;error.value='';page.value=1},{deep:true,flush:'sync'})
async function match(reset=true){if(interestLoading.value||interestOpen.value)return;preview.value=undefined;if(!applicationId.value||!range.value?.[0]||!range.value?.[1]){error.value='请选择简历和时间范围';return}if(reset)page.value=1;busy.value=true;error.value='';const selectedRange=range.value.map(date=>date.getTime()),selectedPerson=interviewerId.value,selectedDuration=durationMinutes.value,selectedApplication=applicationId.value,selectedMode=mode.value,selectedIgnore=ignoreInterests.value,selectedInterestRequest=interestRequest;try{const bounds=schedulingRange(range.value);const duration=interviewDuration(durationMinutes.value);const result=value(await service.button('preview').query({'schedule.preview':{applicationId:applicationId.value,ignoreInterests:ignoreInterests.value,...(props.appointment?{parentAppointmentId:props.appointment.id}:{}),...bounds,durationMinutes:duration,page:page.value,pageSize:100,...(interviewerId.value?{interviewerId:interviewerId.value}:{})}}),'schedule.preview');if(selectedInterestRequest!==interestRequest||selectedIgnore!==ignoreInterests.value||selectedApplication!==applicationId.value||selectedMode!==mode.value||!dialog.value||!range.value||selectedRange.some((time,index)=>time!==range.value[index]?.getTime())||selectedPerson!==interviewerId.value||selectedDuration!==durationMinutes.value)return;preview.value=result;if(!interviewerId.value)interviewerId.value=preview.value?.recommendedInterviewerId||''}catch(e:any){error.value=e.message||'时段生成失败'}finally{busy.value=false}}
async function offer(){if(!applicationId.value)return;busy.value=true;error.value='';try{
 const expiresAt=confirmationDeadline(confirmationExpiresAt.value)
 if(mode.value==='digital'){
  if(digitalSlots.value.some(s=>!s.range?.[0]||!s.range?.[1]))throw new Error('请填写每个备选时段的开始和结束时间')
  await service.button('digitalOffer').exec({'schedule.digitalOffer':{applicationId:applicationId.value,expectedRevision:chosen.value?.revision,...(props.appointment?{parentAppointmentId:props.appointment.id,expectedRevision:chosen.value?.revision}:{}),slots:digitalSlots.value.map(s=>({startAt:s.range![0].toISOString(),endAt:s.range![1].toISOString()})),reason:reason.value,...(expiresAt?{expiresAt}:{})}})
 }else{
  if(!preview.value||!interviewerId.value)throw new Error('请先匹配并选择面试官');if(timeSource.value==='matched'&&!preview.value.total&&!historicalRange.value)throw new Error('没有可用时段，请调整范围或自己填写时段')
  const duration=interviewDuration(durationMinutes.value);const manual=timeSource.value==='manual'?manualSelections(manualSlots.value,duration):undefined
  const profile=(preview.value.profiles||[]).find((p:Row)=>String(p.id)===String(interviewerId.value))
  await service.button('offer').exec({'schedule.offer':{applicationId:applicationId.value,expectedRevision:preview.value.applicationRevision,...(props.appointment?{parentAppointmentId:props.appointment.id}:{}),interviewerId:interviewerId.value,interviewerRevision:profile?.revision,from:preview.value.from,to:preview.value.to,durationMinutes:duration,...(manual?{manualSlots:manual}:{}),reason:reason.value,...(expiresAt?{expiresAt}:{})}})
 }
 ElMessage.success(mode.value==='digital'?'备选时段已发送，等待应聘者确认':'排期方案已发送，等待面试官确认');dialog.value=false;emit('changed');window.dispatchEvent(new Event('hr:refresh-page'))
}catch(e:any){error.value=e.message||'方案未提交'}finally{busy.value=false}}
</script>
<template>
 <el-dialog v-model="dialog" :title="appointment?'面试改期':'新建面试'" width="min(960px,96vw)" :close-on-click-modal="false" v-loading="busy||interestLoading" fullscreen class="hr-content-dialog">
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <el-alert v-if="appointment" title="改期仍需应聘者确认，新方案确认前保留原有效安排。" type="info" :closable="false"/>
  <div class="proposal-heading"><p v-if="chosen"><strong>{{chosen.candidateName}} · {{chosen.title}}</strong><br/>本次安排：{{round(chosen.nextRoundNo)}}</p><p v-else>请先选择简历</p><el-button v-if="!appointment" @click="changeCandidate">{{chosen?'重新选择简历':'选择简历'}}</el-button></div>
  <el-form v-if="applicationId" label-position="top" :disabled="busy||interestLoading||interestOpen">
   <p v-if="!appointment&&interestPeople.length">面试意愿：{{interestPeople.map((person:Row)=>person.employeeName).join('、')}} <el-button link type="primary" @click="loadInterests()">选择意向面试官</el-button></p>
   <el-form-item label="面试方式"><el-radio-group v-model="mode" :disabled="!!appointment"><el-radio-button value="digital">数字人</el-radio-button><el-radio-button value="human">人工</el-radio-button></el-radio-group></el-form-item>
   <template v-if="mode==='digital'"><p>选择多个备选时间段，发给应聘者选择一个确认。时间按北京时间显示。</p><div v-for="(slot,index) in digitalSlots" :key="index" class="digital-slot"><div v-if="width<=720" class="proposal-range"><el-date-picker :model-value="slot.range?.[0]" type="datetime" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" placeholder="开始时间" style="width:100%" @update:model-value="slotBound(index,0,$event)"/><el-date-picker :model-value="slot.range?.[1]" type="datetime" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" placeholder="结束时间" style="width:100%" @update:model-value="slotBound(index,1,$event)"/></div><el-date-picker v-else v-model="slot.range" type="datetimerange" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" start-placeholder="开始时间" end-placeholder="结束时间" style="width:100%"/><el-button v-if="digitalSlots.length>1" link type="danger" @click="digitalSlots.splice(index,1)">移除</el-button></div><el-button :disabled="digitalSlots.length>=12" plain @click="digitalSlots.push({range:null})">添加备选时段</el-button></template>
   <template v-else>
    <p>{{ignoreInterests?'按可用时间匹配面试官。':'已选择意向面试官，可继续匹配其可用时间。'}}</p>
    <p v-for="person in interestPeople.filter((person:Row)=>person.unavailableReason)" :key="String(person.employeeId)">{{person.employeeName}}：{{person.unavailableReason}}</p>
    <el-alert v-if="preview&&!ignoreInterests&&interestPeople.length&&!preview.recommendedInterviewerId" title="有意愿的面试官暂不符合本轮安排条件，请处理上述原因或手动选择其他面试官。" type="warning" :closable="false"/>
    <el-alert v-if="selectedProfile&&interestPeople.length&&!selectedProfile.interested" title="当前选择的面试官未表达面试意愿。" type="info" :closable="false"/>
    <el-form-item label="候选时间范围（最多30天）">
     <div v-if="width<=720" class="proposal-range"><el-date-picker v-model="range[0]" type="datetime" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" placeholder="开始时间" style="width:100%"/><el-date-picker v-model="range[1]" type="datetime" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" placeholder="结束时间" style="width:100%"/></div>
     <el-date-picker v-else v-model="range" type="datetimerange" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" start-placeholder="开始时间" end-placeholder="结束时间" style="width:100%"/>
    </el-form-item>
    <el-form-item label="面试时长（分钟）"><el-input-number v-model="durationMinutes" :min="1" :max="43200" :precision="0" :step="5" placeholder="默认30分钟" aria-label="面试时长（分钟）"/><span class="duration-hint">不填写时按30分钟安排</span></el-form-item>
    <el-button type="primary" plain @click="match()">匹配面试官和可用范围</el-button>
    <p v-if="interviewerId">已选面试官：{{preview?.profiles?.find((person:Row)=>String(person.id)===interviewerId)?.employeeName||selectedEmployeeName||'已选择'}} <el-button link type="primary" @click="interviewerId='';selectedEmployeeName='';match()">重新匹配面试官</el-button></p><p>默认从现在开始，可选择过去时间补录面试；时间按北京时间显示。</p>
    <template v-if="preview">
     <el-form-item label="面试官"><el-select v-model="interviewerId" @change="match()" style="width:100%"><el-option v-for="person in preview.profiles" :key="person.id" :label="person.employeeName+(person.interested?' · 有面试意愿':'')+' · 空闲'+person.availableCount+'段'" :value="person.id"/></el-select></el-form-item>
     <el-form-item label="时段填写方式"><el-radio-group v-model="timeSource"><el-radio-button value="matched">使用匹配范围</el-radio-button><el-radio-button value="manual">都不选，自己填写时段</el-radio-button></el-radio-group></el-form-item>
     <template v-if="timeSource==='matched'">
      <p>面试官先确定具体时段，再发给应聘者确认。</p>
      <div class="proposal-times"><span v-for="slot in preview.slots" :key="slot.startAt">{{interviewTime(slot.startAt)}} — {{interviewTime(slot.endAt)}}</span></div>
      <el-empty v-if="!preview.total" :description="historicalRange?'历史范围未匹配到空闲时段，可按填写的范围发送给面试官确认':'没有匹配时段，可调整范围或自己填写时段'"/>
      <el-pagination v-if="preview.total>100" v-model:current-page="page" :total="preview.total" :page-size="100" layout="prev,pager,next" @current-change="match(false)"/>
     </template>
     <template v-else>
      <p>填写具体开始时间，结束时间按面试时长计算；提交后由面试官确认。</p>
      <article v-for="(slot,index) in manualSlots" :key="slot.key" class="manual-slot">
       <el-form-item :label="'手动时段 '+(index+1)"><el-date-picker v-model="slot.start" type="datetime" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" :aria-label="'手动时段'+(index+1)+'开始时间'" placeholder="开始时间"/><span>结束：{{manualEnd(slot.start)}}</span><el-button link type="danger" @click="manualSlots.splice(index,1)">删除</el-button></el-form-item>
      </article>
      <el-button :disabled="manualSlots.length>=12" plain @click="addManualSlot">添加手动时段</el-button>
     </template>
    </template>
   </template>
   <el-form-item label="确认截止时间"><el-date-picker v-model="confirmationExpiresAt" type="datetime" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" placeholder="不填写默认24小时" aria-label="确认截止时间"/><p class="duration-hint">手动选择的截止时间在面试官确认后保持不变；数字人须至少早于首个面试时段2分钟。</p></el-form-item>
   <el-form-item label="安排说明"><el-input v-model="reason" type="textarea" :rows="2" maxlength="1000"/></el-form-item>
  </el-form><template #footer><el-button @click="dialog=false">取消</el-button><el-button type="primary" :disabled="!canOffer" :loading="busy" @click="offer">{{mode==='digital'?'发送给应聘者选择':'发送给面试官确认'}}</el-button></template>
 </el-dialog>
 <InterestPicker :open="interestOpen" :people="interestPeople" choose @update:open="v=>{if(!v)chooseInterested()}" @select="chooseInterested"/>
 <el-dialog v-model="picker" title="选择简历" width="min(1000px,96vw)" :close-on-click-modal="false" append-to-body><el-alert v-if="error" :title="error" type="error" :closable="false"/><div class="candidate-filters"><el-input v-model="keyword" clearable placeholder="姓名或职位" @keyup.enter="loadCandidates(true)"/><el-select v-model="stage" placeholder="全部可安排简历" aria-label="投递状态" @change="loadCandidates(true)"><el-option v-for="item in stages" :key="item[1]" :label="item[0]" :value="item[1]"/></el-select><el-button @click="loadCandidates(true)">查询</el-button></div><el-table :data="candidates" v-loading="busy"><el-table-column prop="candidateName" label="候选人"/><el-table-column prop="title" label="投递职位"/><el-table-column prop="stateLabel" label="投递状态"/><el-table-column label="面试意愿"><template #default="{row}">{{(row.interestPeople||[]).map((person:Row)=>person.employeeName).join('、')||'暂无'}}</template></el-table-column><el-table-column label="简历信息"><template #default="{row}">{{educationLabels[row.profile?.education]||row.profile?.education||'未说明'}} · {{row.profile?.major||'未说明'}}</template></el-table-column><el-table-column label="操作" width="170"><template #default="{row}"><el-button link @click="resume=row;resumeOpen=true">查看简历</el-button><el-button type="primary" link :disabled="row.hasActive" @click="select(row)">{{row.hasActive?'已有安排':'选择'}}</el-button></template></el-table-column></el-table><el-pagination v-model:current-page="candidatePage" :total="total" v-model:page-size="candidatePageSize" :page-sizes="[10,20,30,50,100]" layout="total,sizes,prev,pager,next" @change="loadCandidates()" @size-change="candidatePage=1"/></el-dialog>
 <el-dialog v-model="resumeOpen" title="投递简历" append-to-body class="hr-content-dialog resume-workspace-dialog" destroy-on-close fullscreen><ResumeWorkspace v-if="resume&&resumeOpen" :record="resume"><template #heading><h3>{{resume.candidateName}} · {{resume.title}}</h3></template><ResumeDataEditor v-if="resume.resumeData" :model-value="normalizeResumeData(resume.resumeData)" disabled/><p v-else style="white-space:pre-wrap;line-height:1.8">{{resume.resumeText||'暂无简历文字'}}</p></ResumeWorkspace></el-dialog>
</template>
<style scoped>.proposal-range{display:grid;gap:10px;width:100%}.proposal-panel{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:16px}.proposal-heading{display:flex;justify-content:space-between;align-items:center}.proposal-panel>p{font-size:13px;color:#94a3b8;line-height:1.7}.proposal-item{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:12px 0;border-top:1px solid #f1f5f9}.proposal-item small{display:block;margin-top:6px;color:#64748b}.proposal-times{max-height:240px;overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px}.proposal-times span{font-size:13px;border:1px solid #e2e8f0;border-radius:8px;padding:10px}@media(max-width:720px){.proposal-times{grid-template-columns:1fr}.proposal-item{align-items:flex-start;flex-direction:column}}</style>

<style scoped>.digital-slot{display:flex;gap:8px;margin-bottom:12px}.candidate-filters{display:flex;gap:12px;margin-bottom:16px}@media(max-width:720px){.candidate-filters{flex-wrap:wrap}.digital-slot{display:block}}</style>

<style scoped>.duration-hint{margin-left:12px;color:var(--el-text-color-secondary)}.manual-slot{margin:12px 0;padding:12px;border:1px solid #e2e8f0;border-radius:8px}.manual-slot :deep(.el-date-editor){width:260px;max-width:100%}.manual-slot :deep(.el-form-item){margin-bottom:0}.manual-slot :deep(.el-form-item__content){gap:12px}</style>

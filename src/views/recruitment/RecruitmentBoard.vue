<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import InterviewParticipants from '../interviewers/InterviewParticipants.vue'
import ResumeShare from '@/components/resume/ResumeShare.vue'
import MergedApplicationHistory from './applications/MergedApplicationHistory.vue'
import OfflinePanel from './applications/OfflinePanel.vue'
import ApplicationSort from './applications/ApplicationSort.vue'
import { canGenerateBindingCode } from './applications/offlineIntakeState'
import { screeningStageLabel } from './applications/screeningStage'
import AgentCallsPanel from '@/components/ai/AgentCallsPanel.vue'
import ScreeningCalls from './applications/ScreeningCalls.vue'
import ScreeningConclusion from './applications/ScreeningConclusion.vue'
import ScreeningHighlights from './applications/ScreeningHighlights.vue'
import ApplicationReferralPanel from './applications/ApplicationReferralPanel.vue'
import ScreeningScorePanel from './applications/ScreeningScorePanel.vue'
import ScoreAdjustmentFields from './applications/ScoreAdjustmentFields.vue'
import {emptyAdjustment,adjustmentError,adjustmentInput} from './applications/screeningScores'
import {canRecommendJobs} from './applications/jobRecommendationState'
import {orderApplicationActions} from './applications/applicationActions'
import JobRecommendationPanel from './applications/JobRecommendationPanel.vue'
import JobRecommendationResults from './applications/JobRecommendationResults.vue'
import JobChangeHistory from './applications/JobChangeHistory.vue'
import ConclusionSummary from './applications/ConclusionSummary.vue'
import {scrollToConclusion} from './applications/conclusionSummary'
import ResumeWorkspace from '@/components/resume/ResumeWorkspace.vue'
import ResumeDataEditor from '@/components/resume/ResumeDataEditor.vue'
import { normalizeResumeData } from '../../domain/resumeData'
import OfflineHistoryList from './applications/OfflineHistoryList.vue'
import {computed,nextTick,onMounted,onActivated,onBeforeUnmount,provide,ref,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {useWindowSize} from '@vueuse/core'
import {FormConfig} from '@skzz/components-base'
import {Constant,resolveDataset,dataset as rawDataset,useDataService,useMenuStore,type Dataset,type Row} from '@skzz/libs-base'
import {ElMessage,ElMessageBox} from 'element-plus'
import axios from 'axios'
import RecordCards from './RecordCards.vue'
import InterviewRecords from './InterviewRecords.vue'
import InterviewEvaluationForm from './InterviewEvaluationForm.vue'
import EvaluationCopyPanel from './EvaluationCopyPanel.vue'
import InterviewEvaluationReport from './InterviewEvaluationReport.vue'
import {evaluationForm,evaluationError} from './evaluationTemplate'
import ScheduleDetails from './ScheduleDetails.vue'
import OfflineConfirmationPanel from './OfflineConfirmationPanel.vue'
import MeetingPanel from './MeetingPanel.vue'
import AppointmentReminder from './AppointmentReminder.vue'
import AppointmentActions from './AppointmentActions.vue'
import InterestPicker from '@/views/interviewers/InterestPicker.vue'
import {scheduleEntry,consumedScheduleQuery} from '@/domain/scheduleEntry'
import SchedulingPanel from '@/views/interviewers/SchedulingPanel.vue'
import {refreshBusinessKey} from '@/components/platform/presentation'
const recommendationOpen=ref(false),recommendationApplication=ref<Row>()
function openRecommendation(row:Row){if(!canRecommendJobs(row.state,row.screenState,row.ai,row.latestConclusion))return;recommendationApplication.value=row;recommendationOpen.value=true}
function recommendationChanged(updated?:Row){load();if(detailOpen.value)refreshDetail();if(updated&&modal.value&&currentButton.value.buttonId==='audit'&&String(selected.value.id)===String(updated.id)&&String(selected.value.revision)!==String(updated.revision))modal.value=false}
const plannerOpen=ref(false),plannerAppointment=ref<Row>(),plannerEntry=ref<Row>()
const interestOpen=ref(false),interestPeople=ref<Row[]>([]),interestChoose=ref(false),interestApplication=ref<Row>()
const offlineOpen=ref(false),applicationView=ref('applications'),offlineRefresh=ref(0),offlineCount=ref<number>()
const offlinePanel=ref<InstanceType<typeof OfflinePanel>>(),offlineHistory=ref<InstanceType<typeof OfflineHistoryList>>()
function offlineChanged(){offlineRefresh.value++;load()}
function offlineRecorded(){applicationView.value='offline';offlineRefresh.value++}
function offlineSubmitted(){applicationView.value='offline';offlineChanged();nextTick(()=>offlineHistory.value?.showLatest())}
function openOfflineReview(row:Row){offlinePanel.value?.openDetail(row)}
function openMailIntake(){const id=String(route.query.offlineId||'');if(props.kind==='applications'&&/^\d+$/.test(id)){applicationView.value='offline';nextTick(()=>offlinePanel.value?.openDetail({id}))}}
const aiGenerating=ref(false)
const props=defineProps<{kind:string}>(),route=useRoute(),router=useRouter(),menu=String(route.meta.menuId),service=useDataService(menu),{width}=useWindowSize()
watch(()=>route.query.offlineId,openMailIntake)
const data=ref<Dataset>({}),condition=ref<Row>({}),page=ref({page:1,pageSize:20}),conditionFC=ref(FormConfig.fromRows([])),actionFC=ref(FormConfig.fromRows([])),lookup=ref<any>({}),loading=ref(false),error=ref(''),busy=ref(false)
const confirmationOpen=ref(false),confirmationProposal=ref<Row>()
const meetingOpen=ref(false),meetingAppointment=ref<Row>()
const meetingError=ref('')
let meetingRequest=0,meetingRefreshPending=false
watch(meetingOpen,()=>{meetingRequest++;meetingError.value=''})
async function refreshMeeting(){
 if(!meetingOpen.value||!meetingAppointment.value?.id||meetingRefreshPending)return
 const id=meetingAppointment.value.id,request=meetingRequest
 meetingRefreshPending=true
 try{
  const record=payload(await service.button('detail').query({'recruitment.appointmentDetail':{id,kind:'appointment'}}),'recruitment.appointmentDetail')
  if(meetingOpen.value&&request===meetingRequest&&meetingAppointment.value?.id===id){meetingAppointment.value=record;meetingError.value=''}
 }catch(e:any){if(meetingOpen.value&&request===meetingRequest)meetingError.value=e.message||'会议状态刷新失败，请重试'}finally{meetingRefreshPending=false}
}
const detailOpen=ref(false),detail=ref<any>(),modal=ref(false),form=ref<Row>({}),currentButton=ref<Row>({}),selected=ref<Row>({}),formRef=ref<any>(),actionRules=ref<Record<string,any>>({})
const actionResume=ref<Row>()
const actionScreenings=ref<Row[]>([])
const actionScoring=ref<Row>(),scoreAdjustment=ref(emptyAdjustment())
async function scoreChanged(){await Promise.all([load(),refreshDetail()])}
const detailResume=computed(()=>detail.value?.snapshot?.assetId?{...detail.value.snapshot,pageOrder:detail.value.pageOrder}:detail.value?.resumeSnapshot)
async function loadActionResume(row:Row){
 if(!(props.kind==='applications'&&['audit','decide'].includes(String(currentButton.value.buttonId))||props.kind==='interviews'&&currentButton.value.buttonId==='review'))return
 const target=targetByButton.detail
 busy.value=true
 try{const record=payload(await service.button('detail').query({[`recruitment.${target}`]:{id:row.id}}),`recruitment.${target}`);actionResume.value=record.snapshot||record.resumeSnapshot;if(props.kind==='applications'&&currentButton.value.buttonId==='audit'){actionScreenings.value=record.ai||[];actionScoring.value=record.screeningScore;selected.value=record}}finally{busy.value=false}
}
const applicationSorts=ref<{field:string;direction:'asc'|'desc'}[]>([])
function changeApplicationSort(sorts:{field:string;direction:'asc'|'desc'}[]){applicationSorts.value=sorts;void load(true)}
const canReadInterests=computed(()=>useMenuStore().buttons?.applicationList?.some((button:Row)=>button.buttonId==='interests'&&!button.isHiddenButton))
const bindingCodeEnabled=computed(()=>lookup.value.candidateIdentityProvider==='wechat_mp')
const visibleColumns=computed(()=>(data.value.columns||[])
 .filter(column=>props.kind!=='applications'||column.field!=='bindingCode'||bindingCodeEnabled.value)
 .map(column=>props.kind==='applications'&&column.field==='candidateName'?{...column,slot:'candidateName'}:column))
const ds=`recruitment.${props.kind}`,tableConfig=computed(()=>({columns:[...visibleColumns.value,...(props.kind==='appointments'?[{field:'appointmentActions',title:'操作',slot:'appointmentActions',width:240,fixed:'right',visible:true}]:[])],multiSelect:false,opsWidth:300,rowConfig:{drag:false}}))
const reminderRecord = ref<Row>()
function allowed(button:Row,row:Row){const id=String(button.buttonId),state=String(row.state)
 if(props.kind==='applications'){if(button.isHiddenButton)return false;if(id==='arrangeInterview')return row.canSchedule===true;if(id==='offlineRevoke')return false;if(id==='offlineCode')return bindingCodeEnabled.value&&canGenerateBindingCode(row);if(id==='createOffer')return ['interview_passed','decision_pending','offer_pending'].includes(state)&&!row.currentOfferId;if(id==='offerDetail')return !!row.currentOfferId;if(id==='screen')return ['screening_pending','screening_manual'].includes(state)&&!['pending','running','retry_wait','unknown'].includes(String(row.screenState));if(['recommend','interests'].includes(id))return canRecommendJobs(state,row.screenState,row.ai,row.latestConclusion);if(id==='audit')return ['screening_pending','screening_manual'].includes(state)&&!['pending','running','retry_wait'].includes(String(row.screenState));if(id==='retry')return false;if(id==='invite')return state==='waiting_first';if(id==='close')return !['closed','withdrawn','hired','not_hired','offer_accepted'].includes(state);if(id==='decide')return ['decision_pending','interview_passed'].includes(state)}
 if(props.kind==='interviews'){if(['prepareQuestions','generateQuestions'].includes(id))return ['await_provider','ready'].includes(state);if(id==='review')return ['complete_record','technical_interrupted'].includes(state);if(id==='retry')return state==='complete_record'}
 if(props.kind==='appointments'&&id==='remind')return row.canRemind===true
 if(props.kind==='appointments'){if(id==='registerConfirmation')return row.recordKind==='proposal'&&(row.canResendCandidateConfirmation===true||['awaiting_interviewer','awaiting_candidate'].includes(state)&&(!row.expiresAt||new Date(String(row.expiresAt)).getTime()>Date.now()));if(row.recordKind==='proposal')return id==='detail'||id==='cancel'&&(['awaiting_interviewer','awaiting_candidate'].includes(state)||state==='declined'&&!!row.feedbackType);if(id==='fallback')return row.mode!=='human'&&['confirmed','proposed'].includes(state);if(id==='confirm')return state==='proposed'&&Number(row.roundNo)===2;if(['meeting','complete'].includes(id))return state==='confirmed'&&row.mode==='human';if(id==='noShow')return state==='confirmed';if(id==='reschedule')return state==='confirmed';if(id==='cancel')return ['proposed','confirmed'].includes(state)}
 if(props.kind==='evaluations'&&['save','submit'].includes(id))return state==='draft'
 if(props.kind==='policies'&&id==='publishPolicy')return state==='draft'&&row.kind==='job'
 if(props.kind==='policies'&&id==='publishNotice')return state==='draft'&&['privacy','capture','rtc_capture'].includes(String(row.kind))
 if(props.kind==='notifications'&&id==='reconcile')return state==='unknown'
 if(props.kind==='notifications'&&id==='retry')return ['blocked','failed','retry_wait'].includes(state)
 return true
}
const operations=computed(()=>({...data.value.buttonConfig,...(props.kind==='applications'?{btns:orderApplicationActions(data.value.buttonConfig?.btns),more:{...data.value.buttonConfig?.more,max:4}}:{}),filter:allowed}))
const applicationDetailButton=computed(()=>{
 if(props.kind!=='applications'||!useMenuStore().buttons?.[menu]?.some(button=>button.buttonId==='detail'&&!button.isHiddenButton))return
 return operations.value.btns?.find(entry=>entry.btn?.buttonId==='detail')?.btn
})
const labels:Record<string,string>={waiting_interview:'待面试安排',interview_confirming:'面试待确认',interview_scheduled:'面试已预约',interview_active:'面试进行中',interview_evaluation:'面试待评价',interview_passed:'面试已通过',offer_pending:'待发Offer',offer_sent:'Offer待回复',offer_accepted:'已接受Offer（待入职）',offer_declined:'Offer已拒绝',offer_expired:'Offer已过期',offer_revoked:'Offer已撤销',awaiting_interviewer:'待面试官确认',awaiting_candidate:'待应聘者确认',declined:'面试官已拒绝安排',resume_pending:'简历解析中',resume_manual:'简历待人工处理',screening_pending:'待初筛',screening_manual:'待初筛复核',first_manual_pending:'待人工初面排期',human:'人工',digital:'数字人',waiting_first:'待初面预约',first_scheduled:'初面已预约',first_active:'初面进行中',first_evaluation:'人工初面待评价',first_review:'初面待复核',waiting_second:'待二面排期',second_scheduled:'二面已预约',second_evaluation:'待二面评价',decision_pending:'待录用确认',hired:'已录用',not_hired:'未录用',withdrawn:'已撤回',closed:'已关闭',await_provider:'等待数字人服务',ready:'题目就绪',active:'进行中',finish_requested:'等待最终记录',complete_record:'记录完整',technical_interrupted:'技术中断',reviewed:'已复核',proposed:'待双方确认',confirmed:'双方已确认',cancelled:'已取消',replaced:'已改期替换',no_show:'人工核实未参加',expired:'已过期',completed:'已完成',draft:'草稿',submitted:'已提交',published:'已发布',pending:'等待执行',running:'执行中',accepted_after_cancel:'业务变化后已受理',accepted:'渠道已受理',succeeded:'站内可见',needs_review:'报告待核验',blocked:'未就绪',failed:'失败',retry_wait:'待重试',unknown:'结果未知',in_app:'站内',wechat:'公众号',sms:'短信',wecom:'企业微信',candidate:'候选人',employee:'面试官',resource:'面试资源',manual_ready:'已人工核实',unprepared:'待准备',privacy:'招聘告知',rtc_capture:'系统视频面试采集与转写告知',capture:'面试采集告知',job:'岗位量表',hire:'建议录用',reject:'拒绝',pass:'通过',auto_ready:'自动生成就绪',hold:'待议',reserve:'储备',next_round:'安排再次面试'}
const eventLabels:Record<string,string>={
 submitted:'投递已提交',
 referral_updated:'修改内推信息',
 screen_score_adjusted:'人工调整初筛得分',
 resume_parsed:'简历解析完成',
 resume_processing_incomplete:'简历待人工处理',
 resume_confirmed:'确认简历资料',
 resume_pages_reordered:'调整简历页序',
 resume_merge_started:'开始合并简历',
 resume_merged:'合并简历已核对',
 offline_imported:'线下简历转入投递',
 offline_claimed:'本人认领线下简历',
 offline_withdrawn:'撤回线下简历',
 offline_reconfirmed:'重新核对线下简历',
 offline_split:'拆分简历',
 offline_deleted:'删除线下简历',
 merged_into:'重复投递已归档合并',
 screen_requested:'发起简历初筛',
 human_screen:'人工初筛复核',
 screen_pass:'初筛通过',
 screen_reject:'初筛未通过',
 screen_review:'初筛待复核',
 recommended_job_selected:'更新投递职位',
 first_invitation:'登记初面邀约',
 interview_proposed:'发起面试安排',
 appointment_confirmed:'面试预约已确认',
 appointment_cancelled:'面试预约已取消',
 proposal_cancelled:'面试安排已取消',
 digital_fallback:'转为人工面试',
 media_start_failed:'面试媒体服务启动失败',
 interview_started:'面试开始',
 interview_incomplete:'面试记录待补充',
 interview_finished:'面试结束',
 human_no_show:'人工核实未参加面试',
 human_first_completed:'人工初面完成',
 second_completed:'二面完成',
 interview_result:'发布面试结果',
 human_first_review:'人工复核初面',
 human_hiring_decision:'人工录用决定',
 human_closed:'人工关闭投递',
 offer_draft:'录用通知草稿已保存',
 offer_sent:'录用通知已发送',
 offer_accepted:'录用通知已接受',
 offer_declined:'录用通知已拒绝',
 offer_expired:'录用通知已过期',
 offer_revoked:'录用通知已撤销',
 offer_exit:'返回面试流程',
}
function timelineLabel(event:Row){
 if(['referral_updated','screen_score_adjusted','resume_pages_reordered'].includes(event.eventType))return eventLabels[event.eventType]
 return labels[event.toState]||eventLabels[event.eventType]||'招聘进度更新'
}
function stamp(value:any){if(!value)return '—';const str=String(value).replace(' ','T'),date=new Date(/[zZ]|[+-]\d\d:\d\d$/.test(str)?str:str+'Z');return isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)}
function roundName(n:any){return ({1:'初面',2:'二面',3:'三面'} as Record<string,string>)[String(n)]||`第${n}轮面试`}
function applicationLabel(row:Row){const screening=screeningStageLabel(row.state,row.screenState,row.ai);if(screening)return screening;if(row.state==='decision_pending'&&row.latestConclusion==='reserve')return '储备（待HR决定）';const n=roundName(row.currentRoundNo||1);return ({waiting_interview:`待${n}安排`,interview_confirming:`${n}待确认`,interview_scheduled:`${n}已预约`,interview_active:`${n}进行中`,interview_evaluation:`${n}待评价`,interview_passed:`${n}通过`} as Record<string,string>)[String(row.state)]||(row.state==='closed'&&row.latestConclusion==='reject'?`${n}被拒绝`:labels[String(row.state)]||row.state)}
function cellClass(row:Row,column:any){
 if(props.kind==='appointments'){
  if(column.field==='meetingState')return row.arrangementSubmitted===true?'appointment-status--success':row.arrangementSubmitted===false||row.recordKind==='proposal'?'appointment-status--danger':undefined
  if(column.field==='state'){
   if(row.state==='declined'&&row.feedbackType)return 'appointment-status--warning'
   if(['proposed','awaiting_interviewer','awaiting_candidate'].includes(String(row.state)))return 'appointment-status--danger'
   if(row.state==='confirmed')return 'appointment-status--success'
  }
 }
 if(props.kind!=='applications'||column.field!=='state')return
 const state=String(row.state)
 const label=applicationLabel(row)
 if(/^待.*(?:安排|排期|预约)$/.test(String(label)))return 'application-stage--rejected'
 if(String(label).endsWith('待确认')||['待初筛复核','初筛待复核'].includes(String(label)))return 'application-stage--warning'
 if(state==='first_scheduled'||state==='interview_scheduled'&&Number(row.currentRoundNo||1)===1)return
 if(['not_hired','offer_declined'].includes(state)||state==='closed'&&row.latestConclusion==='reject')return 'application-stage--rejected'
 if(['interview_scheduled','second_scheduled','offer_accepted','hired'].includes(state))return 'application-stage--positive'
}
function cell(row:Row,column:any){
 if(props.kind==='appointments'&&column.field==='state'&&row.confirmationTimedOut)return row.confirmationTimedOut==='awaiting_interviewer'?'面试官确认超时':'应聘者确认超时'
 if(['startAt','endAt'].includes(column.field))return interviewTime(row[column.field]);if(props.kind==='appointments'&&column.field==='meetingState')return row.arrangementSubmitted===true?`已安排（${row.meetingMode==='offline'?'线下':'线上'}）`:row.arrangementSubmitted===false||row.recordKind==='proposal'?'待准备':'—';if(props.kind==='applications'&&column.field==='sourceType'){const label=({offline:'线下收录',email:'邮箱采集',wechat:'公众号投递'} as Record<string,string>)[String(row.sourceType)]||'—';const description=String(row.sourceDescription||'').trim();return row.sourceType==='offline'&&description?`${label}-${description}`:label};if(props.kind==='applications'&&column.field==='bindingCode'){if(row.offlineState==='claimed')return '已绑定';if(row.bindingCode)return row.bindingCode;if(canGenerateBindingCode(row)&&row.claimExpiresAt){const expires=String(row.claimExpiresAt).replace(' ','T');return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(expires)?expires:expires+'Z').getTime()<=Date.now()?'已过期':'待重新生成'}return '—'}if(props.kind==='appointments'&&column.field==='state'&&row.feedbackType)return row.state==='declined'?'面试官反馈，待HR处理':row.state==='cancelled'?'反馈已处理':labels[row.state]||row.state;if(column.field==='score'&&['evaluations','appointments'].includes(props.kind))return row.score==null?'—':`${(Number(row.score)/10).toFixed(1)} / 10分`;if(column.field==='roundNo')return roundName(row.roundNo);if(column.field==='state'&&props.kind==='applications')return applicationLabel(row);const value=row[column.field];if(column.field==='screenState')return !value?'未初筛':({pending:'等待执行',running:'初筛中',succeeded:'已完成',needs_review:'已完成，待核验',blocked:'未完成，待配置',failed:'未完成',unknown:'结果待核查',cancelled:'已取消'} as Record<string,string>)[String(value)]||value;return /Time|At$/.test(column.field)?stamp(value):value===null||value===undefined||value===''?'—':labels[String(value)]??value}
function payload(response:any,key:string){const value:any=rawDataset(response,key);return value?.data??value}
async function load(reset=false){if(reset)page.value.page=1;loading.value=true;error.value='';try{const res:any=await service.button('search').query({[ds]:{...condition.value,...page.value,...(props.kind==='applications'?{sorts:applicationSorts.value}:{}),requireConfig:Constant.RequireAllConfig},'recruitment.options':{}});data.value=resolveDataset(res,ds);conditionFC.value=FormConfig.fromRows(data.value.conditionFormConfig||[]);lookup.value=payload(res,'recruitment.options')||{}}catch(e:any){error.value=e.message||'列表加载失败，请刷新重试'}finally{loading.value=false;void loadOfflineCount()}}
let offlineCountRequest=0
async function loadOfflineCount(){
 if(props.kind!=='applications'||applicationView.value==='offline')return
 const request=++offlineCountRequest
 try{
  const response=await service.button('offlineList').query({'offline.list':{page:1,pageSize:1}})
  if(request===offlineCountRequest&&applicationView.value==='applications')offlineCount.value=Number((rawDataset(response,'offline.list') as Row)?.pageInfo?.count??0)
 }catch{if(request===offlineCountRequest&&applicationView.value==='applications')offlineCount.value=undefined}
}
watch(applicationView,()=>{offlineCountRequest++})
provide(refreshBusinessKey,refresh)
async function showInterests(row:Row,choose=false){
 if(busy.value)return;busy.value=true
 try{const target=choose?'prepare':'people',button=choose?'arrangeInterview':'interests';const result=payload(await service.button(button).query({['interviewInterest.'+target]:{id:row.id}}),'interviewInterest.'+target);interestApplication.value=row;interestPeople.value=choose?result.people:result;interestChoose.value=choose;if(choose&&!interestPeople.value.length)await chooseInterviewer();else interestOpen.value=true}catch(cause){ElMessage.error(cause instanceof Error?cause.message:'意愿读取失败');void load()}finally{busy.value=false}
}
async function chooseInterviewer(person?:Row){
 const app=interestApplication.value;if(!app)return
 interestOpen.value=false
 await router.push({path:'/recruitment/appointments',query:{action:'create',applicationRecordId:String(app.id),...(person?{interviewerEmployeeId:String(person.employeeId)}:{})}})
}
let entryRequest=0
async function openScheduleEntry(){
 if(props.kind!=='appointments'||route.query.action!=='create')return
 const targetPath=route.path,token=++entryRequest,input=scheduleEntry(route.query),query=consumedScheduleQuery(route.query)
 plannerOpen.value=false;plannerAppointment.value=undefined;plannerEntry.value=undefined
 await router.replace({path:route.path,query:query as any})
 if(!input){ElMessage.error('面试安排参数无效，请从投递管理重新进入');return}
 try{const entry=payload(await service.button('plan').query({'schedule.entryContext':input}),'schedule.entryContext');if(token===entryRequest&&route.path===targetPath){plannerEntry.value=entry;plannerOpen.value=true}}catch(cause){ElMessage.error(cause instanceof Error?cause.message:'投递状态已变化，请刷新查看')}
}
onBeforeUnmount(()=>{entryRequest++})
watch(()=>[route.path,route.query.action,route.query.applicationRecordId,route.query.interviewerEmployeeId],()=>{void openScheduleEntry()})
const targetByButton:Record<string,string>={detail:{applications:'detail',interviews:'interviewDetail',appointments:'appointmentDetail',evaluations:'evaluationDetail',policies:'policyDetail',notifications:'taskDetail'}[props.kind]||'detail',screen:'runScreen',audit:'screen',invite:'invite',retry:'retry',close:'close',decide:'decide',review:'review',prepareQuestions:'prepareQuestions',generateQuestions:'generateQuestions',plan:'plan',confirm:'confirm',cancel:'cancel',reschedule:'reschedule',meeting:'meeting',complete:'complete',availability:'availability',save:'evaluate',submit:'submitEvaluation',savePolicy:'savePolicy',publishPolicy:'publishPolicy',status:'status',retryTask:'retryTask',saveNotice:'saveNotice',publishNotice:'publishNotice',respondPrivacy:'respondPrivacy',reconcile:'reconcileTask',noShow:'noShow'}
async function queryDetail(row:Row){const target=targetByButton.detail;detail.value=payload(await service.button('detail').query({[`recruitment.${target}`]:{id:row.id,...(props.kind==='appointments'?{kind:row.recordKind||'appointment'}:{})}}),`recruitment.${target}`);detailOpen.value=true}
const applicationDetail=ref<HTMLElement>()
const detailRefreshing=ref(false)
async function refreshDetail(silent=false){if(!detail.value?.id||detailRefreshing.value)return;const id=detail.value.id;detailRefreshing.value=true
 try{const next=payload(await service.button('detail').query({'recruitment.detail':{id}}),'recruitment.detail');if(detailOpen.value&&String(detail.value?.id)===String(id))detail.value=next}catch(e:any){if(silent!==true)ElMessage.error(e.message||'详情刷新失败')}finally{detailRefreshing.value=false}}
// The call stream updates independently of the application snapshot.
let resumeRefreshTimer:ReturnType<typeof setInterval>|undefined
function stopResumeRefresh(){if(resumeRefreshTimer)clearInterval(resumeRefreshTimer);resumeRefreshTimer=undefined}
watch(()=>[props.kind,detailOpen.value,detail.value?.id,detail.value?.state],()=>{
 stopResumeRefresh()
 if(props.kind==='applications'&&detailOpen.value&&detail.value?.id&&detail.value.state==='resume_pending'){
  resumeRefreshTimer=setInterval(()=>{void refreshDetail(true)},2000)
 }
},{flush:'sync'})
onBeforeUnmount(stopResumeRefresh)
async function action(button:Row,row:Row={}){
 if(props.kind==='applications'&&['interests','arrangeInterview'].includes(String(button.buttonId))){await showInterests(row,button.buttonId==='arrangeInterview');return}
 if(props.kind==='applications'&&button.buttonId==='recommend'){openRecommendation(row);return}
 if(props.kind==='applications'&&button.buttonId==='offlineCode'){
  if(!bindingCodeEnabled.value)return
  if(busy.value||!canGenerateBindingCode(row))return
  try{await ElMessageBox.confirm('绑定码有效期为48小时，生成后可在列表查看并人工提供给应聘者；重新生成后旧码失效。','生成绑定码',{confirmButtonText:'生成绑定码',cancelButtonText:'取消'})}catch{return}
  busy.value=true
  try{await service.button('offlineCode').exec({'offline.code':{id:row.offlineResumeId,expectedRevision:row.offlineRevision,hours:48}});ElMessage.success('绑定码已生成，请在列表查看');await load()}catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'绑定码生成失败');await load()}finally{busy.value=false}return
 }

 if(props.kind==='applications'&&button.buttonId==='createOffer'){
  try{const res=await service.button('createOffer').exec({'offer.save':{applicationRecordId:row.id,expectedApplicationRevision:row.revision,data:{}}});const saved=payload(res,'offer.save');await router.push({path:'/recruitment/offers',query:{offerId:String(saved.id)}})}catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'Offer创建失败')}return
 }
 if(props.kind==='applications'&&button.buttonId==='offerDetail'){await router.push({path:'/recruitment/offers',query:{offerId:String(row.currentOfferId)}});return}
 if(button.buttonId==='offlineList'){offlineOpen.value=true;return}
 if(props.kind==='applications'&&button.buttonId==='screen'){
  try{await ElMessageBox.confirm('按当前投递简历和岗位要求调用智能体评分，结果仅供人工复核参考。','提交初筛',{confirmButtonText:'开始初筛',cancelButtonText:'取消'});await service.button('screen').exec({'recruitment.runScreen':{id:row.id,expectedRevision:row.revision}});ElMessage.success('初筛任务已提交，可展开查看智能体输出');await load();await queryDetail(row)}catch(e:any){if(e instanceof Error)ElMessage.error(e.message)}return
 }

 if(props.kind==='appointments'&&button.buttonId==='remind'){reminderRecord.value=row;return}
 if(props.kind==='appointments'&&button.buttonId==='registerConfirmation'){
  if(busy.value)return
  if(row.canResendCandidateConfirmation===true){
   busy.value=true
   try{await service.button('registerConfirmation').exec({'schedule.registerConfirmation':{id:row.id,expectedRevision:row.revision,action:'resend'}});ElMessage.success('已重新发送确认，等待应聘者选择原面试官已确认的时段');await load();if(detailOpen.value)await refreshDetail()}catch(e:any){ElMessage.error(e.message||'重新发送失败，请刷新后重试')}finally{busy.value=false}return
  }
  busy.value=true
  try{confirmationProposal.value=payload(await service.button('detail').query({'recruitment.appointmentDetail':{id:row.id,kind:'proposal'}}),'recruitment.appointmentDetail');confirmationOpen.value=true}catch(e:any){ElMessage.error(e.message||'确认进度读取失败')}finally{busy.value=false}return
 }
 if(props.kind==='appointments'&&row.recordKind==='proposal'&&button.buttonId==='cancel'){
  const feedback=row.state==='declined'&&!!(row.feedbackType||row.staffResponse?.type);let reason='';try{reason=(await ElMessageBox.prompt(feedback?'填写处理意见。确认后结束本次方案，可重新安排面试；已有正式预约的改期方案将保留原预约。':'填写取消原因',feedback?'处理面试官反馈':'取消面试排期',{inputValidator:(v:string)=>!!v?.trim()||'请填写原因'})).value}catch{return}
  try{await service.button('cancelProposal').exec({'schedule.cancel':{id:row.id,expectedRevision:row.revision,reason}});detailOpen.value=false;await load();if(feedback)ElMessage.success('反馈已处理，可在面试安排中新建面试或返回投递管理继续处理')}catch(e:any){ElMessage.error(e.message||'处理失败')}return
 }
 if(props.kind==='appointments'&&button.buttonId==='meeting'){busy.value=true;try{meetingAppointment.value=payload(await service.button('detail').query({'recruitment.appointmentDetail':{id:row.id,kind:'appointment'}}),'recruitment.appointmentDetail');meetingOpen.value=true}catch(e:any){ElMessage.error(e.message||'会议信息读取失败')}finally{busy.value=false}return}
 if(props.kind==='appointments'&&button.buttonId==='plan'){plannerEntry.value=undefined;plannerAppointment.value=undefined;plannerOpen.value=true;return}
 if(props.kind==='appointments'&&button.buttonId==='reschedule'){plannerEntry.value=undefined;plannerAppointment.value=row;plannerOpen.value=true;return}
 if(props.kind==='appointments'&&button.buttonId==='fallback'){
  try{const answer=await ElMessageBox.prompt('说明数字人不可用及转人工原因。原预约将取消，双方须重新确认人工时间；进行中的会话需先核实技术终止。','转人工初面',{inputValidator:(text:string)=>text?.trim().length>=5||'请填写至少5字的原因'});await service.button('fallback').exec({'schedule.fallback':{id:row.id,expectedRevision:row.revision,reason:answer.value}});await load();plannerAppointment.value=undefined;plannerOpen.value=true}catch(e:any){if(e instanceof Error)ElMessage.error(e.message)}return
 }
 if(busy.value)return;currentButton.value=button;selected.value=row;actionResume.value=undefined;actionScreenings.value=[];actionScoring.value=undefined;scoreAdjustment.value=emptyAdjustment()
 if(button.buttonId==='detail'){busy.value=true;try{await queryDetail(row)}catch(e:any){ElMessage.error(e.message||'详情读取失败')}finally{busy.value=false}return}
 if(button.buttonId==='status'){busy.value=true;try{detail.value=payload(await service.button('status').query({'recruitment.status':{}}),'recruitment.status');detailOpen.value=true}catch(e:any){ElMessage.error(e.message||'读取失败')}finally{busy.value=false}return}
 if(button.buttonId==='privacyRequests'){busy.value=true;try{detail.value={privacyRequests:payload(await service.button('privacyRequests').query({'recruitment.privacyRequests':{}}),'recruitment.privacyRequests')};detailOpen.value=true}catch(e:any){ElMessage.error(e.message||'读取失败')}finally{busy.value=false}return}
 if(props.kind==='evaluations'&&['save','submit'].includes(String(button.buttonId))){
  busy.value=true;try{const record=payload(await service.button('detail').query({'recruitment.evaluationDetail':{id:row.id}}),'recruitment.evaluationDetail');selected.value=record;actionResume.value=record.snapshot;form.value=evaluationForm(record,record);modal.value=true}catch(e:any){ElMessage.error(e.message||'评价读取失败')}finally{busy.value=false}return
 }
 const groups=(data.value.formConfig||[]).filter((g:any)=>g.group===button.buttonId)
 if(groups.length){
  form.value={...(['save','submit'].includes(button.buttonId)?{score:row.score==null?null:Number(row.score)/10,recommendation:row.recommendation,content:row.content}:{}),...(['savePolicy'].includes(button.buttonId)?{threshold:80,professionalWeight:35,practiceWeight:30,problemWeight:20,communicationWeight:15,approved:false}:{}),...(['availability'].includes(button.buttonId)?{purpose:'first'}:{}),...(['saveNotice'].includes(button.buttonId)?{kind:'privacy',developmentOnly:true,approved:false}:{})}
  const models=groups.flatMap((g:any)=>g.formItems||[]).map((item:any)=>item.model)
  actionRules.value=Object.fromEntries(models.map((model:string)=>[model,data.value.ruleConfig?.[`${button.buttonId}.${model}`]||[]]))
  actionFC.value=FormConfig.fromRows(groups.map((g:any)=>({...g,group:undefined})))
  for(const [id,values] of [['jobId',lookup.value.jobs],['applicationId',lookup.value.applications],['employeeId',lookup.value.employees]] as const)actionFC.value.modify({id,options:values||[]})
  try{await loadActionResume(row);modal.value=true}catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'简历信息读取失败，请重试')}return
 }
 form.value={}
 try{await ElMessageBox.confirm(`确认${button.label||'执行此操作'}？`,'确认操作',{confirmButtonText:'确认',cancelButtonText:'取消'})}catch{return}
 await execute()
}
async function execute(){if(busy.value||aiGenerating.value)return;if(modal.value){if(props.kind==='evaluations'){const issue=evaluationError(form.value,currentButton.value.buttonId==='submit');if(issue){ElMessage.error(issue);return}}else{try{if(!await formRef.value?.validate())return}catch{return}}}busy.value=true;try{
 const button=String(currentButton.value.buttonId),target=targetByButton[button]
 if(!target)throw new Error('操作未配置')
 const scoreReview=props.kind==='applications'&&button==='audit'
 if(scoreReview&&scoreAdjustment.value.enabled){if(!actionScoring.value?.canAdjust)throw new Error(actionScoring.value?.lockedReason||'当前不能改分');const issue=adjustmentError(scoreAdjustment.value,actionScoring.value?.finalScore);if(issue)throw new Error(issue)}
 const input:Row={...form.value,...(scoreReview?adjustmentInput(scoreAdjustment.value):{})};delete input.reasonPreset;if(button==='audit'&&input.decision==='reject'&&!String(input.reason||'').trim())throw new Error('拒绝时请填写原因');if(selected.value.id)input.id=selected.value.id
 if(selected.value.revision && !['retry','retryTask','detail','status'].includes(button))input.expectedRevision=selected.value.revision
 for(const field of ['startAt','endAt'])if(input[field])input[field]=new Date(String(input[field])).toISOString()
 await service.button(button).exec({[`recruitment.${target}`]:input});if(props.kind==='interviews'&&['generateQuestions','prepareQuestions','retry','review'].includes(button)&&selected.value.id)await queryDetail(selected.value);ElMessage.success('操作已保存，外部发送状态请查看任务记录');modal.value=false;form.value={};selected.value={};await load();if(scoreReview&&detailOpen.value)await refreshDetail()
 }catch(e:any){ElMessage.error(e.message||'操作失败')}finally{busy.value=false}}
async function confirmationChanged(result:Row){await load();if(detailOpen.value)await queryDetail({id:result.appointmentId||result.proposalId,recordKind:result.appointmentId?'appointment':'proposal'})}
async function download(assetId:string){busy.value=true;try{const res=await service.button('download').query({'recruitment.download':{assetId}});const permit=payload(res,'recruitment.download');const response=await axios.get(import.meta.env.VITE_APP_BUSI_HOST+permit.path,{headers:{'X-HR-Asset-Ticket':permit.ticket},responseType:'blob'});if(response.data.type.includes('json'))throw new Error(JSON.parse(await response.data.text()).msg);const url=URL.createObjectURL(response.data),a=document.createElement('a');a.href=url;a.download=permit.fileName;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}catch(e:any){ElMessage.error(e.message||'文件不可用')}finally{busy.value=false}}
async function calendarAction(reconcile=false){const record=detail.value?.calendar;if(!record)return;try{let externalId='';if(reconcile){const answer=await ElMessageBox.prompt('从企微应用日历核查该任务后填写日程ID，服务端将核对唯一业务标识。','核查企微日程');externalId=answer.value}await service.button(reconcile?'calendarReconcile':'calendarRetry').exec({[reconcile?'schedule.calendarReconcile':'schedule.calendarRetry']:{id:record.id,...(reconcile?{externalId}:{expectedAttempts:record.attempts})}});await queryDetail(detail.value)}catch(e:any){if(e instanceof Error)ElMessage.error(e.message)}}

watch(()=>route.query.recordId,(id,old)=>{if(id!==old && /^\d+$/.test(String(id)))queryDetail({id:String(id)}).catch((e:any)=>ElMessage.error(e.message||'详情加载失败'))})
let activatedOnce=false
onActivated(()=>{if(activatedOnce)load();activatedOnce=true})
watch(()=>form.value.reasonPreset,value=>{if(props.kind==='applications'&&currentButton.value.buttonId==='audit'&&value)form.value.reason=String(value)})
watch(()=>form.value.decision,value=>{if(props.kind==='applications'&&currentButton.value.buttonId==='audit'&&value==='reject'&&!String(form.value.reason||'').trim()){const group=(data.value.formConfig||[]).find((g:any)=>g.group==='audit');const preset=group?.formItems?.find((item:any)=>item.model==='reasonPreset')?.options?.[0]?.value;if(preset){form.value.reasonPreset=preset;form.value.reason=preset}}})
function refresh(){load();offlineHistory.value?.reload()}
onMounted(()=>{load().then(()=>{void openScheduleEntry();openMailIntake();if(route.query.recordId && /^\d+$/.test(String(route.query.recordId)))queryDetail({id:String(route.query.recordId)}).catch((e:any)=>ElMessage.error(e.message||'详情加载失败'))});window.addEventListener('hr:refresh-page',refresh)});onBeforeUnmount(()=>window.removeEventListener('hr:refresh-page',refresh))
</script>
<template><InterestPicker v-model:open="interestOpen" :people="interestPeople" :choose="interestChoose" @select="chooseInterviewer"/><zz-page :list-count="kind==='applications'?(applicationView==='offline'?offlineCount:data.pageInfo?.count):undefined" :table-only="kind==='applications'&&applicationView==='offline'" :view-mode="width<=720?'cards':'table'" class="recruitment-board" v-loading="loading||busy"><template #btn><zz-button v-for="id in ({applications:['offlineList'],appointments:['plan'],policies:['savePolicy','saveNotice','privacyRequests','status']} as Record<string,string[]>)[kind]||[]" :key="id" :btn="{buttonId:id}" :handler="(_:string,button:Row)=>action({...button,buttonId:id})"/></template><template #description><p class="recruitment-hint">外部服务未接通时保留待处理状态，不将技术故障当作候选人不通过。</p></template><template v-if="kind==='applications'" #listTabs><el-tabs v-model="applicationView" class="application-record-tabs"><el-tab-pane :label="`投递记录（${data.pageInfo?.count??'—'}条）`" name="applications"/><el-tab-pane :label="`线下收录记录（${offlineCount??'—'}条）`" name="offline"/></el-tabs></template><template v-if="kind==='applications'" #listTools><ApplicationSort :binding-code-enabled="bindingCodeEnabled" v-show="applicationView==='applications'" @change="changeApplicationSort"/></template><template #top><OfflinePanel v-if="kind==='applications'" ref="offlinePanel" v-model:open="offlineOpen" :jobs="lookup.jobs||[]" @changed="offlineChanged" @recorded="offlineRecorded" @submitted="offlineSubmitted" @download="download"/><SchedulingPanel v-if="kind==='appointments'" v-model:open="plannerOpen" :lookup="lookup" :appointment="plannerAppointment" :entry-context="plannerEntry" @changed="load()"/><slot name="extra-top"/><el-alert v-if="error" :title="error" type="error" :closable="false"/></template><template #condition><ZZForm v-if="kind!=='applications'||applicationView==='applications'" v-model="condition" :form-config="conditionFC" inline hidden-submit show-reset @submit="load(true)" @change="load(true)" @reset="()=>{condition={};load(true)}"/></template><template #grid="{ viewMode }"><OfflineHistoryList v-if="kind==='applications'&&applicationView==='offline'" ref="offlineHistory" :refresh="offlineRefresh" @review="openOfflineReview" @changed="offlineChanged" @count="offlineCount=$event"/><template v-else><RecordCards v-if="viewMode === 'cards'" :datas="data.datas" :columns="visibleColumns" :ops="operations" :menu-id="menu" @action="action"><template v-if="kind==='appointments'" #actions="{row}"><AppointmentActions :row="row" :ops="operations" :menu-id="menu" @action="action"/></template><template v-for="column in visibleColumns" #[String(column.field)]="{row}">
    <zz-button v-if="column.field==='candidateName'&&applicationDetailButton&&row.candidateName" :menu-id="menu" :btn="{...applicationDetailButton,label:row.candidateName,type:'primary',link:true,text:true}" :handler="(_:string,button:Row)=>action(button,row)"/>
    <el-button v-else-if="column.field==='interestCount'&&canReadInterests&&allowed({buttonId:'interests'},row)&&Number(row.interestCount)>0" link type="primary" @click="showInterests(row)">{{row.interestCount}} 人</el-button><span v-else :class="cellClass(row,column)">{{cell(row,column)}}</span></template></RecordCards><zz-table v-else :datas="data.datas" :config="tableConfig" :ops="kind==='appointments'?{btns:[]}:operations" @button-event="action"><template v-if="kind==='appointments'" #appointmentActions="{scope}"><AppointmentActions :row="scope.row" :ops="operations" :menu-id="menu" @action="action"/></template><template v-for="column in visibleColumns.filter((c:any)=>c.slot)" #[String(column.field)]="{scope}">
    <zz-button v-if="column.field==='candidateName'&&applicationDetailButton&&scope.row.candidateName" :menu-id="menu" :btn="{...applicationDetailButton,label:scope.row.candidateName,type:'primary',link:true,text:true}" :handler="(_:string,button:Row)=>action(button,scope.row)"/>
    <el-button v-else-if="column.field==='interestCount'&&canReadInterests&&allowed({buttonId:'interests'},scope.row)&&Number(scope.row.interestCount)>0" link type="primary" @click="showInterests(scope.row)">{{scope.row.interestCount}} 人</el-button><span v-else :class="cellClass(scope.row,column)">{{cell(scope.row,column)}}</span></template></zz-table></template></template><template #pagination><pagination v-if="kind!=='applications'||applicationView==='applications'" v-model="page" :config="data.pageInfo" @pagination="load()"/></template><template #modal><AppointmentReminder v-if="reminderRecord" :record="reminderRecord" @close="reminderRecord=undefined"/><JobRecommendationPanel v-if="kind==='applications'" v-model:open="recommendationOpen" :application="recommendationApplication" :jobs="lookup.jobs||[]" @changed="recommendationChanged"/><OfflineConfirmationPanel v-if="confirmationProposal" v-model="confirmationOpen" :proposal="confirmationProposal" @changed="confirmationChanged"/><el-dialog v-model="meetingOpen" title="会议安排" class="hr-content-dialog meeting-arrangement-dialog" width="min(1080px,96vw)" :modal="true" :close-on-click-modal="false" :close-on-press-escape="false" append-to-body destroy-on-close @closed="load()"><el-alert v-if="meetingError" :title="meetingError" type="error" :closable="false"/><el-button v-if="meetingError" link type="primary" @click="refreshMeeting">重试刷新会议状态</el-button><MeetingPanel v-if="meetingOpen&&meetingAppointment" :appointment="meetingAppointment" @changed="refreshMeeting"/></el-dialog><el-dialog v-model="modal" :title="String(currentButton.label||'录入')" width="min(780px,96vw)" class="hr-content-dialog recruitment-action-dialog" :class="{'resume-workspace-dialog':!!actionResume?.assetId}" :fullscreen="kind==='evaluations'||!!actionResume?.assetId" :close-on-click-modal="false" destroy-on-close><ResumeWorkspace v-if="modal" :record="actionResume"><template v-if="kind==='applications'&&currentButton.buttonId==='audit'" #heading><div class="screening-job-heading"><span>投递职位：</span><strong>{{actionResume?.job?.title||selected.title||'未提供'}}</strong></div></template><ScreeningHighlights v-if="kind==='applications'&&currentButton.buttonId==='audit'" :records="actionScreenings"/><template v-if="kind==='evaluations'"><InterviewEvaluationForm v-model="form" :disabled="busy" :ai="selected?{menu,model:'recruitment',appointmentId:selected.appointmentId,revision:selected.appointmentRevision}:undefined" @generating="aiGenerating=$event"/><EvaluationCopyPanel v-if="currentButton.buttonId==='submit'" :key="String(selected.id)" v-model="form.ccEmployeeIds" :menu="menu" :evaluation-id="selected.id" :disabled="busy||aiGenerating"/></template><ZZForm v-else ref="formRef" v-model="form" :form-config="actionFC" :rules="actionRules" hidden-submit label-position="top"><template #btns><span/></template></ZZForm><template v-if="kind==='applications'&&currentButton.buttonId==='audit'"><div class="recruitment-summary"><span>初筛分：{{actionScoring?.initialScore??'—'}}</span><strong>最终得分：{{actionScoring?.finalScore??'—'}}</strong></div><ScoreAdjustmentFields v-if="actionScoring?.canAdjust" v-model="scoreAdjustment" :disabled="busy"/><p v-else class="recruitment-hint">{{actionScoring?.lockedReason}}</p><ScreeningConclusion :records="actionScreenings"/></template></ResumeWorkspace><template #footer><zz-button v-if="kind==='applications'&&currentButton.buttonId==='audit'&&canRecommendJobs(selected.state,selected.screenState,actionScreenings)" :btn="{buttonId:'audit',label:'职位推荐'}" :handler="()=>openRecommendation(selected)"/><el-button @click="modal=false">取消</el-button><el-button type="primary" :loading="busy" :disabled="aiGenerating" @click="execute">确认保存</el-button></template></el-dialog><el-dialog v-model="detailOpen" title="招聘详情" class="hr-content-dialog recruitment-detail" :class="{'resume-workspace-dialog':!!detailResume?.assetId}" width="min(860px,96vw)" :fullscreen="!!(detail?.snapshot?.job||detail?.transcript||detail?.participants||detail?.privacyRequests||detail?.recordKind==='proposal'||kind==='evaluations'||detailResume?.assetId)" append-to-body destroy-on-close><ResumeWorkspace v-if="detail&&detailOpen" :record="detailResume" @pages-changed="refreshDetail"><template #heading><ResumeShare v-if="kind==='applications'" menu="applicationList" :source-id="String(detail.id)"/></template><section v-if="kind==='applications'" class="hr-detail-section"><h3>面试意愿（{{detail.interestCount||0}} 人）</h3><p>{{(detail.interestPeople||[]).map((person:any)=>person.employeeName).join('、')||'暂无面试意愿'}}</p></section><section v-if="detail.privacyRequests"><h2>资料处理申请</h2><p>此处登记核查及答复，不自动删除文件或历史资料。</p><el-empty v-if="!detail.privacyRequests.length" description="暂无申请"/><article v-for="request in detail.privacyRequests" :key="request.id" class="recruitment-detail-item"><strong>{{request.candidateName||'候选人'}} · {{({data_access:'查阅资料',erasure:'申请删除',consent_withdraw:'撤回授权'} as Record<string,string>)[request.requestType]}}</strong><p>{{request.reason}}</p><p>{{({pending:'待处理',in_review:'处理中',responded:'已答复',declined:'已说明无法处理'} as Record<string,string>)[request.state]}} · {{request.response}}</p><zz-button v-if="['pending','in_review'].includes(request.state)" :btn="{buttonId:'respondPrivacy'}" :handler="(_:string,button:Row)=>{detailOpen=false;action(button,request)}"/></article></section><section v-else-if="kind==='evaluations'"><h2>面试评价报告</h2><p>{{labels[detail.state]}}</p><InterviewEvaluationReport :model-value="{...detail,score:detail.score==null?null:Number(detail.score)/10}"/><EvaluationCopyPanel v-if="detail.canCopy&&detail.state==='submitted'" :key="String(detail.id)" :menu="menu" :evaluation-id="detail.id" submitted/></section><section v-else-if="detail.snapshot?.job" ref="applicationDetail" class="application-detail-content"><h2>{{detail.snapshot.job.title}} · {{detail.snapshot.profile?.name}}</h2><p>{{applicationLabel(detail)}}</p><ApplicationReferralPanel v-if="kind==='applications'" :key="String(detail.id)" :record="detail" :menu="menu" @changed="scoreChanged"/><div v-if="kind==='applications'" class="actions"><zz-button v-if="canRecommendJobs(detail.state,detail.screenState,detail.ai,detail.latestConclusion)" :btn="{buttonId:'audit',label:'职位推荐'}" :handler="()=>openRecommendation(detail)"/><zz-button v-if="detail.currentOfferId" :btn="{buttonId:'offerDetail',label:'查看Offer'}" :handler="()=>{detailOpen=false;action({buttonId:'offerDetail'},detail)}"/><zz-button v-else-if="['interview_passed','decision_pending','offer_pending'].includes(detail.state)" :btn="{buttonId:'createOffer',label:'创建Offer'}" :handler="()=>{detailOpen=false;action({buttonId:'createOffer'},detail)}"/></div><div class="recruitment-summary"><span>学历：{{detail.snapshot.profile?.education||'未说明'}}</span><span>专业：{{detail.snapshot.profile?.major||'未说明'}}</span><span>类型：{{detail.snapshot.profile?.studentType==='campus'?'应届':detail.snapshot.profile?.studentType==='social'?'社招':'未说明'}}</span></div><ConclusionSummary v-if="kind==='applications'" :detail="detail" @navigate="scrollToConclusion(applicationDetail,$event)"/><ScreeningScorePanel v-if="kind==='applications'" class="hr-detail-section" :record="detail" :menu="menu" @changed="scoreChanged"/><section v-if="kind==='applications'" class="hr-detail-section"><h3>智能处理过程</h3><AgentCallsPanel v-if="kind==='applications'&&detailOpen" :target="{scope:'application',id:detail.id}" title="初筛及其他智能体调用过程" business/><ScreeningCalls v-if="kind==='applications'&&detailOpen" :records="detail.ai" :calls="detail.agentCalls" :events="detail.events" :busy="detailRefreshing" @refresh="refreshDetail"/></section><section class="hr-detail-section"><h3>{{detail.snapshot.source==='offline'?'收录简历文字（HR核对）':detail.snapshot.submission?.resumeReviewed===false?'上传简历文字（自动解析）':'本人确认的简历文字'}}</h3><p v-if="detail.state==='resume_pending'" class="recruitment-text" role="status">简历解析中，完成后将自动显示简历内容。</p><details v-else-if="detail.snapshot.resumeData" class="hr-source-text"><summary>查看原始简历文字</summary><p class="recruitment-text">{{detail.snapshot.resumeText||'尚无文字解析，请查看原简历'}}</p></details><p v-else class="recruitment-text">{{detail.snapshot.resumeText||'尚无文字解析，请查看原简历'}}</p><ResumeDataEditor v-if="detail.state!=='resume_pending'&&detail.snapshot.resumeData" :model-value="normalizeResumeData(detail.snapshot.resumeData)" disabled/></section><section v-if="kind==='applications'&&detail.ai?.some((report:Row)=>report.kind==='recommend')" class="hr-detail-section"><h3>职位推荐</h3><JobRecommendationResults :records="detail.ai" :revision="detail.revision"/></section><section v-if="detail.ai?.some((report:Row)=>!['screen','recommend'].includes(report.kind))" class="hr-detail-section"><h3 v-if="detail.ai?.some((report:Row)=>!['screen','recommend'].includes(report.kind))">其他AI执行记录</h3><article v-for="report in detail.ai?.filter((report:Row)=>!['screen','recommend'].includes(report.kind))" :key="report.id" class="recruitment-detail-item"><strong>{{({report:'报告生成',score:'历史面试评分',questions:'面试出题'} as Record<string,string>)[report.kind]||report.kind}} · {{labels[report.state]||report.state}}</strong><InterviewEvaluationReport v-if="report.report?.evaluation" :model-value="report.report.evaluation"/><p v-if="report.errorMessage||!report.report?.evaluation">{{report.errorMessage||report.report?.summary||'暂无可核验的报告内容'}}</p><p v-if="!report.report?.evaluation&&report.report?.score!=null">模型建议评分：{{report.report.score}}</p></article></section><section class="hr-detail-section"><h3>处理时间线</h3><article v-for="event in detail.events" :key="event.id" class="recruitment-detail-item"><strong>{{timelineLabel(event)}}</strong><p>{{event.reason}}</p><small>{{event.founderName}} · {{stamp(event.foundTime)}}</small></article></section><MergedApplicationHistory v-if="detail.mergedApplications?.length" :records="detail.mergedApplications"/><InterviewRecords class="hr-detail-section" :records="detail.interviewRecords" :menu="menu" :inline-results="kind==='applications'"/><section v-if="detail.decision" class="hr-detail-section"><h3>最终人工决定</h3><p>{{labels[detail.decision.decision]}} · {{detail.decision.published?'已发布给候选人':'内部待发布'}}</p><p class="recruitment-text">{{detail.decision.reason}}</p></section><JobChangeHistory v-if="kind==='applications'" class="hr-detail-section" :events="detail.events" :records="detail.ai"/></section><section v-else-if="detail.transcript"><h2>初面记录</h2><AgentCallsPanel v-if="detailOpen" :target="{scope:'interview',id:detail.id}" title="出题及报告生成调用过程" business/><p>{{labels[detail.state]||detail.state}} · {{detail.quality?.complete?'文字记录已核对':'记录未确认完整'}}</p><div class="recruitment-detail-item" v-for="question in detail.questions" :key="question.id"><strong>{{question.id}}</strong><p>{{question.text}}</p></div><h3>面试报告及执行记录</h3><article v-for="report in detail.ai||[]" :key="report.id" class="recruitment-detail-item"><strong>{{({report:'报告生成',score:'历史面试评分',questions:'面试出题'} as Record<string,string>)[report.kind]||report.kind}} · {{labels[report.state]||report.state}}</strong><InterviewEvaluationReport v-if="report.report?.evaluation" :model-value="report.report.evaluation"/><p v-if="report.errorMessage||!report.report?.evaluation">{{report.errorMessage||report.report?.summary||'暂无有效报告'}}</p><p v-if="!report.report?.evaluation&&report.report?.score!=null">模型建议分数：{{report.report.score}}</p><p v-if="report.report?.evidence?.length">记录证据：{{report.report.evidence.join('、')}}</p></article><h3>对话文字</h3><div v-for="segment in detail.transcript" :key="segment.id" class="recruitment-transcript"><strong>{{segment.speaker==='digital'?'数字人':segment.speaker==='candidate'?'候选人':'系统'}} · {{segment.sequenceNo}}</strong><p>{{segment.content}}</p><small>{{segment.isFinal?'最终文字':'中间文字'}}</small></div><h3>授权照片</h3><el-button v-for="photo in detail.photos" :key="photo.id" link type="primary" @click="download(photo.id)">{{photo.fileName}}</el-button></section><section v-else-if="detail.recordKind==='proposal'"><h2>{{detail.jobTitle}} · {{detail.candidateName}}</h2><p>{{roundName(detail.roundNo)}} · {{detail.mode==='digital'?'数字人':'人工'}}</p><ScheduleDetails :detail="detail"><template #actions><zz-button v-if="detail.state==='declined'&&detail.staffResponse?.type" :btn="{buttonId:'cancel',label:'处理反馈'}" :handler="(_:string,button:Row)=>action(button,detail)"/><zz-button v-if="detail.canResendCandidateConfirmation||['awaiting_interviewer','awaiting_candidate'].includes(detail.phase||detail.state)" :btn="{buttonId:'registerConfirmation',label:detail.canResendCandidateConfirmation?'重新发送确认':'登记线下确认'}" :handler="(_:string,button:Row)=>action(button,detail)"/></template></ScheduleDetails></section><section v-else-if="detail.participants"><h2>面试安排</h2><InterviewParticipants v-if="detail.mode==='human'" :record="detail" menu="appointmentList" @changed="queryDetail(detail)"/><p>{{interviewTime(detail.startAt)}} — {{interviewTime(detail.endAt)}}</p><p>{{labels[detail.state]}}</p><p>{{detail.note}}</p><ScheduleDetails :detail="detail"/><InterviewRecords :records="detail.interviewRecords" :menu="menu"/><MeetingPanel :appointment="detail" @changed="queryDetail(detail)"/><section v-if="detail.calendar"><h3>企微日程</h3><p>{{({pending:'待同步',running:'同步中',blocked:'待配置/处理',failed:'同步失败',unknown:'结果待核查',synced:'已同步',cancelled:'取消任务已处理'} as Record<string,string>)[detail.calendar.state]}} · {{detail.calendar.errorMessage}}</p><zz-button v-if="['blocked','failed'].includes(detail.calendar.state)" :btn="{buttonId:'calendarRetry'}" :handler="()=>calendarAction()"/><zz-button v-if="detail.calendar.state==='unknown'" :btn="{buttonId:'calendarReconcile'}" :handler="()=>calendarAction(true)"/></section><a v-if="detail.meetingUrl&&detail.state==='confirmed'" :href="detail.meetingUrl" target="_blank" rel="noopener noreferrer">查看会议链接</a></section><section v-else-if="detail.snapshot"><h2>配置 v{{detail.versionNo}}</h2><p>{{labels[detail.state||detail.status]}}</p><p>九思映射：{{detail.snapshot.agentType||'未配置'}}</p><p>参考阈值：{{detail.snapshot.threshold??'未设置'}}（当前须人工复核）</p><p v-for="question in detail.snapshot.questions" :key="question.id">{{question.text}}</p><p v-if="detail.snapshot.content" class="recruitment-text">{{detail.snapshot.content}}</p></section><section v-else-if="detail.productionReady!==undefined"><h2>外部接入状态</h2><dl class="recruitment-status-grid"><template v-for="(label,key) in {screen:'AI初筛',questions:'AI出题',report:'AI面试报告',digitalHuman:'数字人媒体',sms:'真实短信',wecom:'企业微信通知',wecomCalendar:'企业微信日程'}" :key="key"><dt>{{label}}</dt><dd>{{detail[key]?'已配置，仍需业务联调':'尚未接通'}}</dd></template></dl><p>腾讯会议：人工登记链接模式</p><p>{{detail.note}}</p></section><section v-else-if="detail.payload"><h2>{{detail.payload.title||'通知任务'}}</h2><p>{{detail.payload.text}}</p><p>{{labels[detail.channel]}} · {{labels[detail.state]}}</p><p>{{detail.errorMessage}}</p><p v-if="detail.providerMessageId">外部标识：{{detail.providerMessageId}}</p><p>计划时间：{{stamp(detail.availableAt)}}</p><p>受理：{{stamp(detail.acceptedAt)}} · 送达：{{stamp(detail.deliveredAt)}}</p></section><section v-else><h2>人工评价</h2><p>{{labels[detail.state]}} · 评分 {{detail.score==null?'未评分':(Number(detail.score)/10).toFixed(1)}} / 10分</p><p class="recruitment-text">{{detail.content}}</p></section></ResumeWorkspace></el-dialog></template></zz-page></template>
<style scoped>
.screening-job-heading{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px;flex:1;min-width:0;font-size:14px;line-height:1.6;overflow-wrap:anywhere}.screening-job-heading>span{color:var(--el-text-color-secondary)}.screening-job-heading>strong{color:var(--el-text-color-primary)}
.application-stage--rejected,.appointment-status--danger{color:var(--el-color-danger)}.application-stage--positive,.appointment-status--success{color:var(--el-color-success)}.application-stage--warning,.appointment-status--warning{color:var(--el-color-warning)}
.application-detail-content :deep([data-conclusion-target]){scroll-margin-top:16px}.application-detail-content :deep([data-conclusion-target]:focus){outline:2px solid var(--el-color-primary-light-5);outline-offset:4px;border-radius:4px}

.application-record-tabs{min-width:0;flex:1 0 auto}.recruitment-board :deep(.hr-shared-main){container-type:inline-size}.recruitment-board :deep(.hr-shared-toolbar){gap:10px;flex-wrap:wrap;height:auto;flex-basis:auto}.recruitment-board :deep(.feature-head-actions){flex-shrink:0}
@container(max-width:1180px){.recruitment-board :deep(.application-sort){order:3;flex-basis:100%;justify-content:flex-start;padding-top:0}}
@media(max-width:720px){.recruitment-board :deep(.application-sort){order:3;flex-basis:100%;padding-top:0}}
.application-record-tabs :deep(.el-tabs__header){margin:0}.application-record-tabs :deep(.el-tabs__nav-wrap::after){display:none}.application-record-tabs :deep(.el-tabs__item){height:48px}.application-record-tabs :deep(.el-tabs__content){display:none}
@media(max-width:720px){.application-record-tabs :deep(.el-tabs__item){font-size:12px;padding-inline:10px}}

.availability-panel{margin-bottom:16px;border-radius:12px;background:white;padding:0 16px}.availability-item{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid #f1f5f9}.availability-item small{display:block;color:#64748b;margin-top:6px}.recruitment-hint{font-size:13px;color:#94a3b8;margin:0 0 14px;line-height:1.8}.recruitment-text,.recruitment-transcript p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.9;color:#475569}.recruitment-summary{display:flex;flex-wrap:wrap;gap:16px;margin:16px 0;color:#64748b;font-size:13px}.recruitment-detail-item,.recruitment-transcript{border-top:1px solid #f1f5f9;padding:16px 0;font-size:14px;line-height:1.8}.recruitment-detail-item small,.recruitment-transcript small{color:#94a3b8}.recruitment-status-grid{display:grid;grid-template-columns:120px 1fr;gap:14px;font-size:14px;line-height:1.8}.recruitment-status-grid dd{margin:0;color:#64748b}:global(.recruitment-action-dialog .el-dialog__body){max-height:65vh;overflow:auto}:global(.recruitment-action-dialog .el-input-number){width:100%}@media(max-width:720px){:global(.recruitment-action-dialog .el-col){width:100%;max-width:100%;flex-basis:100%}}
</style>

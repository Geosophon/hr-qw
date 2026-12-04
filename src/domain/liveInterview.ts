import axios from 'axios'
import {getBusinessBaseUrl} from '../service'
import {ref,computed,onMounted,onBeforeUnmount} from 'vue'
import {useRoute} from 'vue-router'
import {dataset,useMenuStore,type Row} from '@skzz/libs-base'
import {useDataService} from '@skzz/libs-base'
import {useRtcMedia} from './rtcMedia'
import {rtcDeviceId} from './rtcDevice'
import {evaluationForm,evaluationError} from '../views/recruitment/evaluationTemplate'
export function useLiveInterview(){
 const route=useRoute(),appointmentId=String(route.params.appointmentId||''),menu=['appointmentList','meetingList','interviewTaskList'].includes(String(route.query.menu))?String(route.query.menu):'interviewTaskList'
 const service=useDataService(menu),tasks=useDataService('interviewTaskList'),menus=useMenuStore(),media=useRtcMedia()
 const state=ref<Row>(),error=ref(''),detailError=ref(''),busy=ref(false),tab=ref('transcript'),gaps=ref<Row[]>([]),segments=ref<Row[]>([]),photos=ref<Row[]>([]),detail=ref<Row>(),evaluation=ref<Row>({}),aiBusy=ref(false),notes=ref(''),notice=ref('')
 const permissions=computed(()=>new Set((menus.buttons?.[menu]||[]).map((b:Row)=>b.buttonId)))
 const allowed=(action:string)=>permissions.value.has('rtc'+action[0].toUpperCase()+action.slice(1))
 const deviceId=rtcDeviceId()
 let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,cursor='0',joinedGeneration:unknown,notesLoaded=false
 async function call(action:string,input:Record<string,unknown>={}):Promise<Row>{const method=service.button('rtc'+action[0].toUpperCase()+action.slice(1));const response=await method.exec({['rtcMeeting.'+action]:{appointmentId,...input}},{skipErrorMessage:true});const result=dataset(response,'rtcMeeting.'+action);return result?.data??result}
 async function refresh(){
   if(disposed)return
   try{const value=await call('status');if(disposed)return;state.value=value
     if(!notesLoaded){notes.value=String(value.myNotes||'');notesLoaded=true}
     if(media.connected.value&&(['ending','ended','cancelled'].includes(value.state)||(joinedGeneration!==undefined&&value.deviceGeneration!==joinedGeneration))){await media.disconnect();notice.value='会议已结束或已在其他设备接管'}
     if(allowed('transcripts')){const data=await call('transcripts',{afterCursor:cursor});if(disposed)return;for(const item of data.rows||[]){const i=segments.value.findIndex(s=>s.id===item.id);if(i<0)segments.value.push(item);else segments.value[i]=item}gaps.value=data.gaps||[];cursor=String(data.cursor);segments.value.sort((a,b)=>Number(a.startMs)-Number(b.startMs))}
   }catch(cause){if(!disposed)error.value=cause instanceof Error?cause.message:'会议状态加载失败'}
   finally{if(!disposed)timer=setTimeout(refresh,3000)}
 }
 async function join(takeover=false){if(busy.value)return;busy.value=true;error.value='';try{const data=await call('joinToken',{deviceId,takeover});joinedGeneration=data.deviceGeneration;await media.connect(data.url,data.token,false)}catch(cause){error.value=cause instanceof Error?cause.message:'入会失败'}finally{busy.value=false}}
 async function leave(){busy.value=true;try{await call('leave',{deviceId})}catch(cause){error.value=cause instanceof Error?cause.message:'离会状态同步失败'}finally{await media.disconnect();busy.value=false}}
 async function control(action:'admit'|'remove'|'end',participantId?:string){if(busy.value||!state.value)return;busy.value=true;error.value='';try{await call(action,{expectedRevision:state.value.revision,...(participantId?{participantId}:{})});state.value=await call('status');if(action==='end')await media.disconnect()}catch(cause){error.value=cause instanceof Error?cause.message:'操作失败，请刷新'}finally{busy.value=false}}
 async function reviseTranscript(line:Row,content:string,reason:string){try{await call('reviseTranscript',{segmentId:line.id,sourceRevision:line.revision,content,reason});notice.value='修订已保存，原识别文字保留'}catch(cause){error.value=cause instanceof Error?cause.message:'文字修订失败'}}
 async function saveNotes(){try{await call('saveNotes',{content:notes.value});notice.value='个人笔记已保存'}catch(cause){error.value=cause instanceof Error?cause.message:'笔记保存失败'}}
 async function viewPhoto(id:string){try{const permit=await call('photoTicket',{assetId:id});if(permit.path!=='/candidate-assets/content')throw new Error('照片入口无效');const response=await axios.get(getBusinessBaseUrl().replace(/\/$/,'')+permit.path,{headers:{'X-HR-Asset-Ticket':permit.ticket},responseType:'blob'});if(!response.data.type.startsWith('image/'))throw new Error('照片授权失效，请重试');return URL.createObjectURL(response.data as Blob)}catch(cause){error.value=cause instanceof Error?cause.message:'照片读取失败';return ''}}
 async function loadPhotos(){try{photos.value=await call('photos') as unknown as Row[]}catch(cause){error.value=cause instanceof Error?cause.message:'照片读取失败'}}
 async function loadDetail(){try{const response=await tasks.button('detail').query({'schedule.staffDetail':{id:appointmentId,kind:'appointment'}},{skipErrorMessage:true});const value=dataset(response,'schedule.staffDetail');detail.value=value?.data??value;evaluation.value={...detail.value?.evaluation,...evaluationForm(detail.value,detail.value?.evaluation)}}catch(cause){detailError.value=cause instanceof Error?cause.message:'本人面试资料暂不可用'}}
 async function saveEvaluation(submit=false){if(!detail.value||busy.value||aiBusy.value)return;const issue=evaluationError(evaluation.value,submit);if(issue){error.value=issue;return}busy.value=true;try{const button=submit?'submit':'save',target=submit?'submitEvaluation':'evaluate';const response=await tasks.button(button).exec({[`schedule.${target}`]:{appointmentId,expectedAppointmentRevision:detail.value.revision,...(evaluation.value.id?{id:evaluation.value.id,expectedRevision:evaluation.value.revision}:{}),score:evaluation.value.score,recommendation:evaluation.value.recommendation,content:evaluation.value.content,evaluationDetails:evaluation.value.evaluationDetails,ccEmployeeIds:evaluation.value.ccEmployeeIds}},{skipErrorMessage:true});const result=dataset(response,`schedule.${target}`),saved=(result?.data??result) as Row;evaluation.value={...evaluation.value,id:saved.id,revision:saved.revision};error.value='';notice.value=submit?'评价已正式提交':'评价已保存';if(submit)await loadDetail()}catch(cause){error.value=cause instanceof Error?cause.message:(submit?'评价提交失败':'评价保存失败')}finally{busy.value=false}}
 async function submitEvaluation(){await saveEvaluation(true)}
 function label(identity:string){if(identity===media.room.value?.localParticipant.identity)return '面试官';return state.value?.participants?.find((p:Row)=>p.identity===identity)?.label||'参会者'}
 function time(ms:unknown){const s=Math.max(0,Math.floor(Number(ms||0)/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
 const finalTranscript=computed(()=>segments.value.filter(s=>s.isFinal).map(s=>`[${time(s.startMs)}] ${s.speaker==='candidate'?'应聘者':'面试官'}：${s.correctedContent||s.content}`).join('\n'))
 const transcriptState=computed(()=>({disabled:'转写未启用',waiting:'等待正式开始',running:'实时转写中',interrupted:'转写中断，存在缺段',complete:'转写已结束',partial:'文字记录不完整'} as Record<string,string>)[state.value?.transcriptionState]||'转写尚未就绪')
 onMounted(()=>{void refresh();void loadDetail()})
 onBeforeUnmount(()=>{disposed=true;if(timer)clearTimeout(timer);void media.disconnect()})
 return {appointmentId,menu,media,state,error,detailError,busy,tab,gaps,segments,photos,detail,evaluation,aiBusy,notes,notice,allowed,call,join,leave,control,loadPhotos,viewPhoto,saveNotes,reviseTranscript,saveEvaluation,submitEvaluation,label,time,transcriptState,finalTranscript}
}

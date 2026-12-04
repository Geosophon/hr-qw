import {ref,watch} from 'vue'
import {dataset,useDataService} from '@skzz/libs-base'
export interface ShareNotice {id:string;recipientId:string;recipientName:string;state:string;errorMessage?:string}
export interface ShareRecord {id:string;foundTime:string;expiresAt:string;revokedAt?:string;active:boolean;link?:string;notifications:ShareNotice[]}
export interface ShareOption {value:string;label:string;disabled:boolean}
interface Page<T>{rows:T[];total:number}
const statuses:Record<string,string>={pending:'待发送',retry_wait:'等待重试',running:'发送中',accepted:'企微已受理',delivered:'已送达',failed:'发送失败',blocked:'待处理',unknown:'发送结果待核查',cancelled:'已取消',accepted_after_cancel:'撤销后企微返回受理'}
export function shareStatus(value:string){return statuses[value]||'状态待核查'}
export function shareTime(value:string){return new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}
function value<T>(response:unknown,key:string):T {const result=dataset(response as never,key) as {data?:T}|T;return ((result as {data?:T})?.data??result) as T}
export function useResumeShare(props:{menu:string;sourceId:string;taskKind?:string}){
 const opened=ref(false),busy=ref(false),sending=ref(false),error=ref(''),searchError=ref(''),preview=ref<{html:string;snapshotHash:string}>(),selected=ref<string[]>([]),options=ref<ShareOption[]>([]),history=ref<ShareRecord[]>([]),total=ref(0),historyPage=ref(1),search=ref(''),optionPage=ref(1),optionTotal=ref(0),optionLoaded=ref(0),optionBusy=ref(false),result=ref<ShareRecord>()
 let revision=0,optionRevision=0,requestKey=crypto.randomUUID()
 const resendKeys=new Map<string,string>()
 const source=()=>({sourceId:String(props.sourceId),...(props.taskKind?{taskKind:props.taskKind}:{})})
 const sourceKind=()=>props.menu==='interviewTaskList'?props.taskKind:props.menu
 const sourceApi=useDataService(props.menu),managementApi=useDataService('resumeShareView')
 const sourceService=()=>sourceApi
 const management=()=>managementApi
 async function records(){const token=revision;const data=value<Page<ShareRecord>>(await management().button('mine').query({'resumeShare.mine':{sourceId:props.sourceId,sourceKind:sourceKind(),page:historyPage.value}}),'resumeShare.mine');if(token===revision){history.value=data.rows;total.value=data.total}}
 async function recipients(reset=true){if(reset)optionPage.value=1;const token=++optionRevision,scope=revision;optionBusy.value=true;searchError.value='';try{const data=value<Page<ShareOption>>(await sourceService().button('shareResume').query({'resumeShare.recipients':{search:search.value,page:optionPage.value}}),'resumeShare.recipients');if(token!==optionRevision||scope!==revision)return;options.value=reset?[...options.value.filter(row=>selected.value.includes(row.value)&&!data.rows.some(next=>next.value===row.value)),...data.rows]:[...options.value,...data.rows.filter(row=>!options.value.some(old=>old.value===row.value))];optionLoaded.value=reset?data.rows.length:optionLoaded.value+data.rows.length;optionTotal.value=data.total}catch(e){if(token===optionRevision&&scope===revision)searchError.value=e instanceof Error?e.message:'员工列表读取失败'}finally{if(token===optionRevision)optionBusy.value=false}}
 async function searchRecipients(keyword:string){if(sending.value||result.value)return;search.value=keyword;await recipients()}
 async function refreshPreview(){const token=revision;const data=value<{html:string;snapshotHash:string}>(await sourceService().button('shareResume').query({'resumeShare.preview':source()}),'resumeShare.preview');if(token===revision){preview.value=data;requestKey=crypto.randomUUID()}}
 async function open(){revision++;resendKeys.clear();opened.value=true;preview.value=undefined;result.value=undefined;error.value='';selected.value=[];options.value=[];search.value='';history.value=[];historyPage.value=1;busy.value=true;const token=revision;try{await Promise.all([refreshPreview(),records(),recipients()])}catch(e){if(token===revision)error.value=e instanceof Error?e.message:'分享资料读取失败'}finally{if(token===revision)busy.value=false}}
 async function refresh(){if(busy.value||sending.value)return;busy.value=true;error.value='';const token=revision;try{await records()}catch(e){if(token===revision)error.value=e instanceof Error?e.message:'刷新失败'}finally{if(token===revision)busy.value=false}}
 async function send(){if(sending.value||busy.value||!preview.value||!selected.value.length)return;sending.value=true;error.value='';const token=revision;try{const data=value<ShareRecord>(await sourceService().button('shareResume').exec({'resumeShare.create':{...source(),expectedSnapshotHash:preview.value.snapshotHash,recipientIds:selected.value,requestKey}}),'resumeShare.create');if(token!==revision)return;result.value=data;historyPage.value=1;await records()}catch(e){if(token===revision)error.value=(e instanceof Error?e.message:'分享未取得确认结果')+'；可刷新分享记录核对后重试，同一次请求不会重复发送。'}finally{if(token===revision)sending.value=false}}
 function canResend(row:ShareRecord,notice:ShareNotice){return row.active&&['accepted','delivered','failed','blocked','unknown'].includes(notice.state)&&!row.notifications.some(other=>other.recipientId===notice.recipientId&&['pending','running','retry_wait'].includes(other.state))}
 async function resend(row:ShareRecord,notice:ShareNotice){
  if(sending.value||busy.value||!canResend(row,notice))return
  sending.value=true;error.value='';const token=revision
  const key=resendKeys.get(notice.id)??crypto.randomUUID();resendKeys.set(notice.id,key)
  try{await sourceService().button('shareResume').exec({'resumeShare.resend':{...source(),id:row.id,noticeId:notice.id,requestKey:key}});if(token!==revision)return;await records();if(token===revision)resendKeys.delete(notice.id)}
  catch(e){if(token===revision)error.value=(e instanceof Error?e.message:'重发未取得确认结果')+'；请刷新分享记录核对后重试。'}
  finally{if(token===revision)sending.value=false}
 }
 async function revoke(row:ShareRecord){if(sending.value)return;sending.value=true;error.value='';const token=revision;try{await management().button('revoke').exec({'resumeShare.revoke':{id:row.id}});if(token===revision){if(result.value?.id===row.id)result.value=undefined;requestKey=crypto.randomUUID();await records()}}catch(e){if(token===revision)error.value=e instanceof Error?e.message:'撤销失败'}finally{if(token===revision)sending.value=false}}
 async function pageRecords(page:number){if(busy.value||sending.value)return;historyPage.value=page;busy.value=true;error.value='';const token=revision;try{await records()}catch(e){if(token===revision)error.value=e instanceof Error?e.message:'分享记录读取失败'}finally{if(token===revision)busy.value=false}}
 async function moreOptions(){if(optionBusy.value||optionLoaded.value>=optionTotal.value)return;const next=optionPage.value+1,keyword=search.value;optionPage.value=next;await recipients(false);if(searchError.value&&search.value===keyword&&optionPage.value===next)optionPage.value--}
 watch(selected,()=>{requestKey=crypto.randomUUID();result.value=undefined},{deep:true})
 watch(()=>[props.sourceId,props.taskKind,props.menu],()=>{revision++;opened.value=false;busy.value=false;sending.value=false;preview.value=undefined})
 watch(opened,open=>{if(!open){revision++;optionRevision++;busy.value=false;sending.value=false;optionBusy.value=false}})
 return {opened,busy,sending,error,searchError,preview,selected,options,history,total,historyPage,search,optionBusy,optionTotal,optionLoaded,result,open,refresh,send,resend,canResend,revoke,pageRecords,recipients,searchRecipients,moreOptions,shareTime,shareStatus}
}

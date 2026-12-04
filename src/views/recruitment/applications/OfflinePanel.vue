<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import axios from 'axios'
import { ElMessage, ElMessageBox } from 'element-plus'
import ResumeDataEditor from '@/components/resume/ResumeDataEditor.vue'
import ResumeWorkspace from '@/components/resume/ResumeWorkspace.vue'
import ResumeParseProgress from './ResumeParseProgress.vue'
import { normalizeResumeData,resumeFields,type ResumeData } from '../../../domain/resumeData'
import { prepareUploadImage } from '../../../domain/imageUpload'
import OfflineFileGroups from './OfflineFileGroups.vue'
import { OFFLINE_IMAGE_OPTIONS, OFFLINE_UPLOAD_MAX_BYTES, intakeGroupSelection, type IntakeGroup } from './offlineImageGroups'
import { intakeActive,intakeActions } from './offlineIntakeState'
const open=defineModel<boolean>('open',{default:false})
const props=defineProps<{jobs:Row[]}>(),emit=defineEmits<{changed:[];recorded:[];submitted:[];download:[assetId:string]}>()
const service=useDataService('applicationList'),records=ref<Row[]>([]),busy=ref(false),error=ref(''),jobId=ref(''),source=ref(''),recommendJobs=ref(false),recommendJobIds=ref<string[]>([])
const files=ref<IntakeGroup[]>([]),groupingBusy=ref(false)
const selected=ref<Row>(),editor=ref(false),resumeText=ref(''),confirmed=ref(false)
const reviewJobId=ref(''),reviewSource=ref(''),forcePdfImages=ref(false),autoScreen=ref(true)
const resumeData=ref<ResumeData>(normalizeResumeData({}))
const resumeBaseline=ref(''),reparsing=ref(false)
const progressExpanded=ref<string[]>([]),progressSection=ref<HTMLElement>()
const uploadResult=ref<HTMLElement>()
const failedUploads=computed(()=>files.value.filter(item=>item.state==='未完成'))
function showProgress(){progressExpanded.value=progressExpanded.value.length?[]:['trace'];if(progressExpanded.value.length)nextTick(()=>progressSection.value?.scrollIntoView({block:'nearest',behavior:'smooth'}))}
const name=computed(()=>String(resumeFields(resumeData.value).name||'')),phone=computed(()=>String(resumeFields(resumeData.value).phone||''))
const publishedJobs=computed(()=>props.jobs.filter(job=>job.status==='published'))
const reviewJobs=computed(()=>{const record=selected.value;if(!record||!record.jobId||publishedJobs.value.some(job=>String(job.value)===String(record.jobId)))return publishedJobs.value;return [{value:String(record.jobId),label:record.jobTitle||'原投递岗位',disabled:true},...publishedJobs.value]})
const intakeJobs=computed(()=>[{value:'uncertain',label:'不确定'},...publishedJobs.value])
watch(jobId,value=>{if(value!=='uncertain')recommendJobs.value=false})
const needsResolution=computed(()=>selected.value?.state==='awaiting_review'&&selected.value?.parse?.state==='unknown')
const canReview=computed(()=>selected.value?.state==='awaiting_review'&&['needs_review','needs_manual','blocked','failed'].includes(selected.value?.parse?.state)&&!busy.value&&!reparsing.value)
const canReparse=computed(()=>selected.value?.state==='awaiting_review'&&selected.value?.assetId&&(!selected.value?.parse||['needs_review','needs_manual','blocked','failed'].includes(selected.value.parse.state))&&!busy.value&&!reparsing.value)
const showPdfImageOption=computed(()=>{
 const record=selected.value
 return record?.state==='awaiting_review'&&!!record.assetId&&[record.fileName,...(record.pages||[]).map((page:Row)=>page.fileName)].some(name=>/\.pdf$/i.test(String(name)))
})
const labels:Record<string,string>={awaiting_file:'待上传',awaiting_review:'待核对',ready:'已确认资料',claimed:'已认领',closed:'已关闭',recommending:'推荐职位中',pending:'解析排队中',running:'解析中',needs_review:'解析完成，待核对',blocked:'解析待配置',failed:'解析失败',needs_manual:'需人工核对',unknown:'结果待核查'}
let timer:ReturnType<typeof setTimeout>|undefined,generation=0
function stop(){generation++;if(timer)clearTimeout(timer);timer=undefined}
async function request(button:string,target:string,input:Row={}){const res=await service.button(button).query({[`offline.${target}`]:input});const value=dataset(res,`offline.${target}`) as Row;return value?.data??value}
async function load(){const ids=files.value.map(item=>item.id).filter(Boolean);if(!ids.length){records.value=[];return}busy.value=true;error.value='';try{const res=await service.button('offlineList').query({'offline.list':{page:1,pageSize:30,ids}});const result=dataset(res,'offline.list') as Row;records.value=result.data||result.datas||[]}catch(e:unknown){error.value=e instanceof Error?e.message:'本次收录加载失败'}finally{busy.value=false}}
const currentRows=computed<Row[]>(()=>files.value.map(item=>({key:item.key,id:item.id,...(records.value.find(row=>String(row.id)===item.id)||{}),intakeName:`${item.label}${(item.kind==='images'||item.pages.length>1)?'（'+item.pages.length+'页）':''}`,localState:item.state,message:item.message})))

async function importFiles(){if(busy.value||groupingBusy.value)return;if(!files.value.length){ElMessage.info('请先选择待收录的简历文件');return}if(files.value.some(item=>item.kind==='unassigned')){ElMessage.info('请先为所有待归组文件选择所属简历');return}if(!source.value.trim()||files.value.some(item=>item.state!=='已收录'&&!intakeGroupSelection(item,jobId.value,recommendJobs.value,recommendJobIds.value).jobId)){ElMessage.info('请选择招聘职位并填写简历来源');return}if(files.value.some(item=>item.state!=='已收录'&&intakeGroupSelection(item,jobId.value,recommendJobs.value,recommendJobIds.value).recommendJobs&&![1,2,3].includes(intakeGroupSelection(item,jobId.value,recommendJobs.value,recommendJobIds.value).recommendJobIds.length))){ElMessage.info('推荐合适职位时，请选择1至3个职位');return}if(files.value.length>30){ElMessage.error('每批最多30份简历');return}busy.value=true;error.value='';const selectedJob=jobId.value,selectedSource=source.value.trim(),selectedRecommend=jobId.value==='uncertain'&&recommendJobs.value
 for(const item of files.value){if(item.state==='已收录')continue;item.state='上传中';item.message='';item.failedFileName=undefined
  try{
   const selection=intakeGroupSelection(item,selectedJob,selectedRecommend,recommendJobIds.value)
   for(const page of item.pages){item.failedFileName=page.file.name;if(!page.uploadPrepared){const normalized=await prepareUploadImage(page.file,OFFLINE_UPLOAD_MAX_BYTES,OFFLINE_IMAGE_OPTIONS);if(normalized!==page.file)page.sha256=undefined;page.file=normalized;page.uploadPrepared=true}if(page.file.size>OFFLINE_UPLOAD_MAX_BYTES)throw new Error('文件超过20MB');if(!page.sha256){const digest=await crypto.subtle.digest('SHA-256',await page.file.arrayBuffer());page.sha256=Array.from(new Uint8Array(digest)).map(value=>value.toString(16).padStart(2,'0')).join('')}}
   item.failedFileName=undefined
   if((item.kind==='images'||item.pages.length>1)&&item.pages.reduce((sum,page)=>sum+page.file.size,0)>OFFLINE_UPLOAD_MAX_BYTES)throw new Error(item.kind==='images'?'同一份简历的图片合计不能超过20MB':'同一份简历的文件合计不能超过20MB')
   const first=item.pages[0]!,prepared=await request('offlinePrepare','prepare',{jobId:selection.jobId,recommendJobs:selection.recommendJobs,recommendJobIds:selection.recommendJobIds,source:item.source||selectedSource,importKey:item.key,intakeName:item.label.trim()||item.pages[0]!.file.name,...((item.kind==='images'||item.pages.length>1)?{files:item.pages.map(page=>({key:page.key,fileName:page.file.name,size:page.file.size,sha256:page.sha256}))}:{fileName:first.file.name,size:first.file.size,sha256:first.sha256})});if(prepared.duplicateContent)throw new Error('该简历已收录，已跳过重复简历');item.id=String(prepared.id);item.recommendJobs=selection.recommendJobs;item.recommendJobIds=selection.recommendJobIds;item.jobId=selection.jobId;item.source=item.source||selectedSource
   const uploads:Row[]=(item.kind==='images'||item.pages.length>1)?prepared.pages:[{key:first.key,permit:prepared.permit}]
   for(const upload of uploads){if(!upload.permit)continue;const page=item.pages.find(page=>page.key===upload.key);if(!page)throw new Error('上传清单与分组不一致，请重新打开收录');item.failedFileName=page.file.name;const form=new FormData();form.append('file',page.file);const response=await axios.post(import.meta.env.VITE_APP_BUSI_HOST+upload.permit.path,form,{headers:{'X-HR-Asset-Ticket':upload.permit.ticket}});if(![0,200].includes(response.data.code))throw new Error(response.data.msg||'文件上传失败')}
   item.state='已收录';item.failedFileName=undefined;item.message='文件及分组已保存，解析在后台继续，可从列表查看状态';emit('recorded')
  }catch(e:unknown){const message=axios.isAxiosError(e)?String(e.response?.data?.msg||e.message):e instanceof Error?e.message:typeof e==='string'?e:'收录未完成，可重试';const duplicate=message.includes('该简历已收录，已跳过重复简历');item.state=duplicate?'重复已跳过':'未完成';item.message=message;if(duplicate){item.id=undefined;item.key=crypto.randomUUID()}}
 }
 busy.value=false
 if(files.value.every(item=>item.state==='已收录')){ElMessage.success(`已收录${files.value.length}份简历，可在列表查看处理状态`);emit('submitted');open.value=false}
 else{const duplicates=files.value.filter(item=>item.state==='重复已跳过').length;if(duplicates)ElMessage.info(`已收录${files.value.filter(item=>item.state==='已收录').length}份，跳过${duplicates}份重复简历`);if(failedUploads.value.length){ElMessage.warning(`${failedUploads.value.length}份简历上传失败，请查看失败文件及原因`);await nextTick();uploadResult.value?.scrollIntoView({block:'nearest',behavior:'smooth'})}await load();emit('changed')}
}
async function poll(id:string,current:number){if(current!==generation||!editor.value)return;try{const result=await request('offlineDetail','detail',{id});if(current!==generation||!editor.value)return;selected.value=result;if(result.parse?.state==='needs_review')adopt(result);if(intakeActive(result))timer=setTimeout(()=>poll(id,current),2000);else emit('changed')}catch(e:unknown){if(current!==generation)return;ElMessage.error(e instanceof Error?e.message:'解析状态读取失败，请重新打开详情')}}
function adopt(record:Row){const data=record.resumeData||record.parse?.result?.resumeData||record.parse?.result;resumeData.value=normalizeResumeData(data);const base=resumeData.value.baseInfo as Record<string,any>;if(record.name&&record.name!=='待核对线下简历')base.name=record.name;if(record.phone)base.phone=record.phone;resumeText.value=record.parse?.result?.resumeText||(record.parse?.result?.textBlocks||[]).map((b:Row)=>b.text).join('\n');resumeBaseline.value=JSON.stringify(resumeData.value)}
async function detail(row:Row){stop();progressExpanded.value=row.showProgress?['trace']:[];try{selected.value=await request('offlineDetail','detail',{id:row.id});reviewJobId.value=selected.value!.jobId?String(selected.value!.jobId):'';reviewSource.value=String(selected.value!.source||'');confirmed.value=false;forcePdfImages.value=false;autoScreen.value=true;editor.value=true;adopt(selected.value!);if(selected.value&&intakeActive(selected.value))timer=setTimeout(()=>poll(String(row.id),generation),2000);if(row.resolution==='retry'||row.resolution==='manual')await resolveUnknown(row.resolution)}catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'详情读取失败')}}


async function resolveUnknown(resolution:'retry'|'manual'){
 if(!selected.value||!needsResolution.value||busy.value||reparsing.value)return
 const record=selected.value,current=generation;reparsing.value=true
 try{
  await ElMessageBox.confirm(resolution==='retry'?'本次解析未得到完整结果，原简历及历史记录会保留。重新解析会发起一次新的模型调用，可能产生额外用量。确认继续？':'转人工后，您可打开原简历逐项填写、核对资料；系统不会再等待本次解析的晚到结果。确认转人工核对？',resolution==='retry'?'重新解析':'转人工核对',{confirmButtonText:resolution==='retry'?'确认重新解析':'确认转人工',cancelButtonText:'取消',type:'warning'})
  if(current!==generation||!editor.value||selected.value?.id!==record.id)return
  const result=await request('offlineParse','parse',{id:record.id,expectedRevision:record.revision,parseId:record.parse.id,parseRevision:record.parse.revision,resolution,confirmed:true,...(resolution==='retry'&&showPdfImageOption.value&&forcePdfImages.value?{forcePdfImages:true}:{})})
  emit('changed')
  if(current!==generation||!editor.value)return
  selected.value=result;confirmed.value=false;adopt(result)
  ElMessage.success(resolution==='manual'?'已转人工核对，请查看原简历并补充资料':intakeActive(result)?'已提交重新解析':'已处理，请按当前状态继续核对资料')
  if(intakeActive(result))timer=setTimeout(()=>poll(String(record.id),current),2000)
 }catch(cause:unknown){if(cause!=='cancel'&&cause!=='close')ElMessage.error(cause instanceof Error?cause.message:'异常处理失败，请刷新后重试')}
 finally{reparsing.value=false}
}

async function reparse(){
 if(!selected.value||!canReparse.value)return
 const record=selected.value
 if(JSON.stringify(resumeData.value)!==resumeBaseline.value){try{await ElMessageBox.confirm('重新解析完成后会替换当前未保存的核对修改，是否继续？','重新解析',{confirmButtonText:'重新解析',cancelButtonText:'保留修改'})}catch{return}}
 if(selected.value?.id!==record.id||!canReparse.value)return
 stop();const current=generation;reparsing.value=true;confirmed.value=false
 try{const result=await request('offlineParse','parse',{id:record.id,...(record.parse?{expectedRevision:record.revision,parseId:record.parse.id,parseRevision:record.parse.revision}:{}),...(showPdfImageOption.value&&forcePdfImages.value?{forcePdfImages:true}:{})});emit('changed');if(current!==generation||!editor.value)return;selected.value=result;if(result.parse?.state==='needs_review')adopt(result);if(['pending','running'].includes(result.parse?.state)){ElMessage.success('已开始重新解析');timer=setTimeout(()=>poll(String(record.id),current),2000)}else ElMessage.info(result.parse?.message||'解析未完成，请检查解析配置')}
 catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'重新解析未启动，请刷新详情后重试')}
 finally{reparsing.value=false}
}

async function pagesChanged(){
 if(!selected.value)return
 const id=selected.value.id,current=generation
 emit('changed')
 try{const result=await request('offlineDetail','detail',{id});if(current!==generation||!editor.value||selected.value?.id!==id)return;selected.value=result;confirmed.value=false}
 catch(cause){if(current===generation&&editor.value)ElMessage.error(cause instanceof Error?cause.message:'图片顺序已保存，详情刷新失败，请重新打开核对')}
}
async function splitChanged(){if(!selected.value)return;const id=selected.value.id;emit('changed');await detail({id})}
async function withdraw(){
 if(!selected.value||busy.value)return
 const record=selected.value
 try{await ElMessageBox.confirm('撤回到待核对资料，从投递记录中移除，历史归档保留，停止未完成任务并撤销未使用绑定码。可删除收录，或重新确认恢复原投递并再次初筛。是否继续？','撤回线下收录',{type:'warning',confirmButtonText:'撤回到待核对',cancelButtonText:'取消'})}catch{return}
 busy.value=true
 try{await request('offlinePrepare','prepare',{action:'withdraw',id:record.id,expectedRevision:record.revision,expectedApplicationRevision:record.applicationRevision,confirmed:true});ElMessage.success('已撤回到待核对资料');emit('changed');await detail({id:record.id})}
 catch(cause){ElMessage.error(cause instanceof Error?cause.message:'撤回失败，请刷新后核对是否已安排面试')}
 finally{busy.value=false}
}
async function confirm(){
 if(!selected.value||busy.value)return
 if(!canReview.value){ElMessage.info('请等待解析结束后核对资料');return}
 if(!reviewJobId.value||!reviewSource.value.trim()){ElMessage.info('请选择应聘岗位并填写简历来源');return}
 const record=selected.value,shouldScreen=autoScreen.value
 busy.value=true
 try{
  const result=await request('offlineConfirm','confirm',{id:record.id,expectedRevision:record.revision,jobId:reviewJobId.value,source:reviewSource.value.trim(),name:name.value,phone:phone.value,resumeText:resumeText.value,resumeData:resumeData.value,parseRevision:record.parse?.revision,confirmed:confirmed.value,...(record.reviewApplication||record.mergePrimaryApplication?{expectedApplicationRevision:(record.reviewApplication||record.mergePrimaryApplication).revision}:{})})
  editor.value=false;stop()
  if(shouldScreen){
   try{
    const response=await service.button('detail').query({'recruitment.detail':{id:result.id}})
    const value=dataset(response,'recruitment.detail') as Row,application=value?.data??value
    if(['screening_pending','screening_manual'].includes(application.state)){
     await service.button('screen').exec({'recruitment.runScreen':{id:result.id,expectedRevision:application.revision}})
     ElMessage.success('收录已确认，初筛任务已提交')
    }else ElMessage.info('收录已确认，投递已进入后续流程，无需再次初筛')
   }catch(cause:unknown){ElMessage.warning(`收录已确认，自动初筛未能提交，请到投递记录查看并手动发起初筛：${cause instanceof Error?cause.message:'初筛提交失败'}`)}
  }else ElMessage.success(record.withdrawnForReview?'资料已重新确认，原投递已进入待初筛队列':record.mergePrimaryApplication?'主投递的完整简历已更新，原流程和历史保留':'收录已进入待初筛队列')
  emit('changed');await load()
 }catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'资料确认失败')}
 finally{busy.value=false}
}
defineExpose({openDetail:detail})
watch(open,value=>{if(value){recommendJobs.value=false;recommendJobIds.value=[];files.value=[];records.value=[];error.value=''}else{stop();editor.value=false;files.value=[];records.value=[]}})
watch(editor,value=>{if(!value)stop()});onBeforeUnmount(stop)
</script>
<template>
 <el-dialog v-model="open" class="offline-dialog" title="线下简历收录" fullscreen :close-on-click-modal="false" :close-on-press-escape="!busy&&!groupingBusy" :show-close="!busy&&!groupingBusy" destroy-on-close>
  <p class="offline-note">确认分组并上传完成后即形成收录记录，解析在后台进行，可关闭弹窗后从列表查看进度和继续核对。内容完全相同的简历会跳过，多图简历按整组图片及页序判断。核对资料时默认勾选“收录后自动初筛”，确认收录后即提交初筛任务；取消勾选则进入待初筛。初筛复核通过后可从投递记录列表按需生成绑定码；也可由HR全程线下推进，无需绑定。</p>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <el-form label-position="top" class="offline-import"><el-form-item label="招聘职位"><el-select v-model="jobId" filterable :disabled="busy||groupingBusy"><el-option v-for="job in intakeJobs" :key="job.value" :value="String(job.value)" :label="job.label"/></el-select><div class="offline-recommend-option"><el-checkbox v-model="recommendJobs" :disabled="jobId!=='uncertain'||busy||groupingBusy">推荐合适职位</el-checkbox><el-select v-model="recommendJobIds" multiple :multiple-limit="3" filterable collapse-tags collapse-tags-tooltip aria-label="推荐职位" placeholder="请选择职位（最多3个）" :disabled="!recommendJobs||jobId!=='uncertain'||busy||groupingBusy"><el-option v-for="job in publishedJobs" :key="job.value" :value="String(job.value)" :label="job.label"/></el-select><small class="offline-note">仅从所选职位中推荐。</small></div></el-form-item><el-form-item label="简历来源"><el-input v-model="source" maxlength="200" placeholder="例如：校园招聘现场本人提交" :disabled="busy||groupingBusy"/></el-form-item></el-form><p v-if="!publishedJobs.length" class="offline-note">暂无在招职位，可选“不确定”先收录，确认时需选择具体职位。</p>
  <OfflineFileGroups v-model="files" :disabled="busy" :job-id="jobId" :jobs="intakeJobs" :recommend-jobs="recommendJobs" :recommend-job-ids="recommendJobIds" @busy="groupingBusy=$event" />
  <div class="offline-tools"><zz-button :btn="{buttonId:'offlinePrepare',label:'确认分组并上传收录'}" :handler="importFiles"/><span v-if="busy" role="status">正在处理…</span></div>
  <section v-if="failedUploads.length" ref="uploadResult" class="offline-upload-failures" role="alert" aria-label="上传失败文件">
   <el-alert :title="`${failedUploads.length}份简历上传失败`" type="error" :closable="false" show-icon>
    <p>请根据原因处理后，再次点击“确认分组并上传收录”重试，已收录的简历会自动跳过。</p>
    <ul><li v-for="item in failedUploads" :key="item.key"><strong>{{item.failedFileName||item.pages.map(page=>page.file.name).join('、')}}</strong>：{{item.message}}</li></ul>
   </el-alert>
  </section>
  <div class="offline-tools"><strong>本次收录（{{files.filter(item=>item.kind!=='unassigned').length}}份）</strong></div>
  <div class="offline-records"><article v-for="row in currentRows" :key="row.key" class="offline-record"><div><strong>{{row.intakeName||row.fileName}}</strong><p v-if="row.title">{{row.title}} · {{row.source}}</p><p v-if="row.name&&row.name!=='待核对线下简历'">{{row.name}}</p><p v-if="row.founderName">收录人：{{row.founderName}}</p><small>{{row.localState}}<template v-if="row.state"> · {{labels[row.state]||row.state}}</template><template v-if="row.parseState"> · {{labels[row.parseState]||row.parseState}}</template></small><p v-if="row.message">{{row.message}}</p></div><div class="offline-actions"><zz-button v-if="row.id" :btn="{buttonId:'offlineDetail',label:'核对/详情'}" :handler="()=>detail(row)"/></div></article><el-empty v-if="!files.length" description="请选择本次需要收录的简历"/></div>

 </el-dialog>
 <el-dialog v-model="editor" class="hr-content-dialog offline-editor resume-workspace-dialog" title="核对线下简历" width="min(760px,96vw)" :close-on-click-modal="false" fullscreen>
  <template v-if="selected">
   <ResumeWorkspace v-if="editor" :record="selected" @pages-changed="pagesChanged" @split-saved="splitChanged"><template #heading><h3>{{selected.intakeName||selected.fileName}}</h3></template>
<p>{{selected.processingLabel||labels[selected.state]}} · 来源：{{selected.source}}</p><p>收录人：{{selected.founderName||'—'}}</p><el-alert v-if="needsResolution" title="本次解析没有得到完整结果，原简历已保留" description="可以重新解析，或转人工核对后对照原文件填写资料。请使用底部的处理按钮。" type="warning" :closable="false" show-icon/><p v-else-if="selected.processingMessage" class="offline-note">{{selected.processingMessage}}</p><el-alert v-if="selected.withdrawnForReview" title="已撤回到资料核对，重新确认后复用原投递并重新初筛" type="info" :closable="false"/><el-alert v-else-if="selected.mergePrimaryApplication&&selected.state==='awaiting_review'" :title="`本次核对将更新主投递 ${selected.mergePrimaryApplication.id} 的简历，保留原招聘阶段`" type="info" :closable="false"/><p v-if="selected.resumeChecksum" class="offline-note" style="overflow-wrap:anywhere">简历校验值（SHA-256）：{{selected.resumeChecksum}}</p><div v-if="selected.parse" ref="progressSection"><el-collapse v-model="progressExpanded" class="offline-parse-status"><el-collapse-item name="trace"><template #title><span>{{selected.processingLabel||labels[selected.parse.state]||'处理状态'}} · {{progressExpanded.length?'收起调用过程':'查看调用过程'}}</span></template><ResumeParseProgress v-if="editor&&progressExpanded.includes('trace')" :intake-id="String(selected.id)" :parse-id="String(selected.parse.id)" :parse-revision="Number(selected.parse.revision)"/></el-collapse-item></el-collapse></div><el-alert v-else :title="selected.processingLabel||'已收录，待解析'" type="info" :closable="false"/>
   <el-form label-position="top" class="offline-import"><el-form-item label="应聘岗位" required><el-select v-model="reviewJobId" filterable :disabled="!canReview||!!selected.jobId&&!selected.withdrawnForReview&&!!selected.mergeSourceIds" aria-label="应聘岗位"><el-option v-for="job in reviewJobs" :key="job.value" :value="String(job.value)" :label="job.label" :disabled="job.disabled"/></el-select></el-form-item><el-form-item label="简历来源" required><el-input v-model="reviewSource" maxlength="200" show-word-limit :disabled="!canReview" aria-label="简历来源" placeholder="请填写简历来源"/></el-form-item></el-form>
   <section v-if="selected.jobRecommendation" class="offline-recommendations" aria-label="职位推荐结果">
    <h3>职位推荐</h3><p>{{selected.jobRecommendation.message}}</p>
    <article v-for="item in selected.jobRecommendation.rankings" :key="item.jobId"><strong>{{item.jobTitle}} · {{item.score==null?'待核实':item.score+'分'}}</strong><p>{{item.summary}}</p><p v-if="item.strengths?.length">匹配点：{{item.strengths.join('；')}}</p><p v-if="item.gaps?.length">差距：{{item.gaps.join('；')}}</p><p v-if="item.missing?.length">待核实：{{item.missing.join('；')}}</p><el-button :disabled="!canReview||!publishedJobs.some(job=>String(job.value)===String(item.jobId))" @click="reviewJobId=String(item.jobId)">选择此职位</el-button></article>
   </section>
   <ResumeDataEditor v-model="resumeData" :disabled="!canReview"/>
   <div v-if="showPdfImageOption"><el-checkbox v-model="forcePdfImages" :disabled="busy||reparsing||(!canReparse&&!needsResolution)">先转图片再解析</el-checkbox></div>
   <div v-if="selected.state==='awaiting_review'" class="offline-auto-screen"><el-checkbox v-model="autoScreen" :disabled="!canReview">收录后自动初筛</el-checkbox></div>
   <el-checkbox v-if="selected.state==='awaiting_review'" v-model="confirmed">我已核对资料及合法收取来源；这是HR核对，尚未代表候选人微信认领或在线授权。</el-checkbox>
   </ResumeWorkspace>
  </template><template #footer><el-button @click="editor=false">关闭</el-button><zz-button v-if="selected&&intakeActions(selected).includes('withdraw')" :btn="{buttonId:'offlinePrepare',label:'撤回'}" :handler="withdraw"/><template v-if="needsResolution"><zz-button :btn="{buttonId:'offlineParse',label:'重新解析'}" :handler="()=>resolveUnknown('retry')"/><zz-button :btn="{buttonId:'offlineParse',label:'转人工核对'}" :handler="()=>resolveUnknown('manual')"/></template><template v-else-if="selected?.state==='awaiting_review'&&selected.assetId"><zz-button v-if="canReparse" :btn="{buttonId:'offlineParse',label:selected.parse?'重新解析':'开始解析'}" :handler="reparse"/><el-button v-else-if="['pending','running'].includes(selected.parse?.state)" type="primary" plain @click="showProgress">{{selected.processingState==='recommending'?'推荐职位中…':'解析中…'}} {{progressExpanded.length?'收起':'展开'}}</el-button><el-button v-else disabled>{{reparsing?'解析中…':'重新解析'}}</el-button></template><template v-if="selected?.state==='awaiting_review'&&!needsResolution"><zz-button v-if="canReview" :btn="{buttonId:'offlineConfirm',label:'确认收录'}" :handler="confirm"/><el-button v-else disabled>确认收录</el-button></template></template>
 </el-dialog>

</template>
<style scoped>
.offline-recommend-option{display:flex;align-items:center;gap:12px;flex-wrap:wrap;flex-basis:100%}.offline-recommend-option .el-select{width:300px}.offline-recommend-option small{flex-basis:100%}.offline-recommendations article{padding:12px 0;border-bottom:1px solid var(--el-border-color-lighter)}.offline-recommendations p{font-size:13px;line-height:1.7;color:var(--el-text-color-secondary)}
.offline-upload-failures{margin:0 0 16px;overflow-wrap:anywhere}.offline-upload-failures p{margin:8px 0}.offline-upload-failures ul{margin:8px 0;padding-left:20px}.offline-upload-failures li{margin:6px 0;line-height:1.7}
</style>
<style scoped>:global(.offline-dialog.is-fullscreen){display:flex;flex-direction:column;height:100dvh;overflow:hidden}:global(.offline-dialog .el-dialog__body){display:flex;flex-direction:column;flex:1;min-height:0;max-height:none;overflow:auto}:global(.offline-dialog .el-dialog__body>*){flex-shrink:0}:global(.el-dialog.offline-editor .el-dialog__body){display:flex;flex-direction:column;max-height:none;overflow:hidden}.offline-note{color:#64748b;line-height:1.8;font-size:13px}.offline-import{display:grid;grid-template-columns:1fr 1fr;gap:16px}.offline-tools{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:16px 0}.offline-tools>.el-input{max-width:280px}.offline-file{border:1px dashed #93c5fd;padding:10px;border-radius:8px;color:#2563eb;font-size:13px}.offline-file input{max-width:240px}.offline-files{padding:0;list-style:none;font-size:13px}.offline-files li{display:flex;flex-wrap:wrap;gap:12px;margin:10px 0;overflow-wrap:anywhere}.offline-files span{color:#64748b}.offline-record{display:flex;justify-content:space-between;gap:16px;padding:16px 0;border-top:1px solid #e2e8f0}.offline-record p{font-size:13px;color:#64748b;line-height:1.7}.offline-record small{color:#2563eb}.offline-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.offline-records{flex:1!important;min-height:180px;max-height:none;overflow:auto}@media(max-width:720px){.offline-import{grid-template-columns:1fr;gap:0}.offline-record{display:block}.offline-actions{margin-top:12px}}
</style>

<style scoped>.offline-parse-status{margin-bottom:16px}.offline-parse-status :deep(.el-collapse-item__header){color:var(--el-color-primary);background:var(--el-color-primary-light-9);padding:0 12px;border-radius:6px}.offline-parse-status :deep(.el-collapse-item__content){padding:12px 0}</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import { ElMessage } from 'element-plus'
import ResumeFilePreview from '@/components/resume/ResumeFilePreview.vue'
const open=defineModel<boolean>({required:true})
const props=defineProps<{records:Row[]}>(),emit=defineEmits<{merged:[id:string]}>()
const service=useDataService('applicationList'),loading=ref(false),saving=ref(false),error=ref(''),confirmed=ref(false),primaryOfflineId=ref('')
const manifest=ref<Row>(),pages=ref<Row[]>([]),dragging=ref<number>()
const resumes=computed<Row[]>(()=>props.records.map(record=>({...record,jobTitle:record.title, ...manifest.value?.resumes?.find((resume:Row)=>String(resume.id)===String(record.id))})))
function errorMessage(cause:unknown,fallback:string){if(typeof cause==='string'&&cause.trim()&&cause.toLowerCase()!=='error')return cause;if(cause&&typeof cause==='object'){const message=(cause as Row).message||(cause as Row).msg;if(typeof message==='string'&&message.trim()&&message.toLowerCase()!=='error')return message}return fallback}
const pendingReason=computed(()=>{
 if(saving.value)return '正在合并，请稍候'
 if(loading.value)return '正在检查收录记录和图片，请稍候'
 if(!manifest.value)return error.value?'图片检查未通过，请点击“重新检查”':'图片尚未加载，请点击“重新检查”'
 if(pages.value.length<2)return '至少需要两张有效图片才能合并'
 if(!primaryOfflineId.value)return '请选择要保留的主简历'
 if(!confirmed.value)return '请核对图片和页序，并勾选下方确认项'
 return ''
})
const canMerge=computed(()=>!pendingReason.value)
const files=computed(()=>pages.value.map(page=>({assetId:String(page.assetId),fileName:String(page.fileName)})))
let generation=0
async function request(input:Row){const res=await service.button('offlinePrepare').query({'offline.prepare':input});const value=dataset(res,'offline.prepare') as Row;return value?.data??value}
async function load(){
 const current=++generation;loading.value=true;error.value='';manifest.value=undefined;pages.value=[];confirmed.value=false;primaryOfflineId.value=''
 try{const value=await request({action:'mergePreview',ids:props.records.map(row=>row.id)});if(current===generation&&open.value){manifest.value=value;pages.value=value.pages||[]}}
 catch(cause){if(current===generation)error.value=errorMessage(cause,'合并图片读取失败')}
 finally{if(current===generation)loading.value=false}
}
function stageLabel(state:string){return ({screening_pending:'待初筛',screening_manual:'初筛复核阶段',waiting_interview:'待面试安排',interview_confirming:'面试待确认',interview_scheduled:'已安排面试',interview_active:'面试进行中',interview_evaluation:'待面试评价',interview_passed:'面试通过',decision_pending:'待录用决定',offer_pending:'待发Offer',offer_sent:'Offer待回复',offer_accepted:'已接受Offer',hired:'已录用',closed:'已关闭',withdrawn:'已撤回'} as Record<string,string>)[state]||'招聘处理中'}
function move(from:number,to:number){if(saving.value||from===to||to<0||to>=pages.value.length)return;const next=[...pages.value];const [page]=next.splice(from,1);if(page)next.splice(to,0,page);pages.value=next;confirmed.value=false}
function drop(index:number){if(dragging.value!==undefined)move(dragging.value,index);dragging.value=undefined}
async function merge(){
 if(saving.value)return
 if(!canMerge.value||!manifest.value){ElMessage.info(pendingReason.value||'请重新检查图片后再合并');return}
 saving.value=true;error.value=''
 try{const result=await request({action:'merge',requestKey:manifest.value.requestKey,records:manifest.value.records,assetIds:pages.value.map(page=>page.assetId),confirmed:true,primaryOfflineId:primaryOfflineId.value});ElMessage.success('已合并为一份多页简历，后台将重新解析');open.value=false;emit('merged',String(result.id))}
 catch(cause){error.value=errorMessage(cause,'合并未完成，请刷新后重试')}finally{saving.value=false}
}
watch(open,value=>{if(value)void load();else{generation++;loading.value=false}},{immediate:true})
</script>
<template>
 <el-dialog v-model="open" title="合并为一份多页简历" class="hr-content-dialog offline-merge-dialog" width="min(1100px,96vw)" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" destroy-on-close>
  <p class="merge-note">将所选 {{records.length}} 条收录合并为一份简历。请指定主简历，合并后沿用主简历的职位、来源和投递，其余收录及投递归档。请核对图片属于同一人，并按阅读顺序排列；完整简历将重新解析。</p>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <section v-if="records.length" class="merge-primary"><h3>选择主简历</h3><p>允许合并不同职位的收录，以主简历的职位为准。主简历已有投递时，保留其面试、Offer 和处理阶段；尚无投递时，核对后在该职位下生成投递。其余投递归档，未完成任务停止，已完成历史保留。</p><el-radio-group v-model="primaryOfflineId" :disabled="saving" @change="confirmed=false"><el-radio v-for="resume in resumes" :key="resume.id" :value="String(resume.id)">{{resume.fileName}} · {{resume.jobTitle}} · {{resume.applicationRecordId?`投递 ${resume.applicationRecordId} · ${manifest?stageLabel(resume.state):'已有投递'}`:'尚未生成投递'}}{{resume.hasOffer?' · 已有Offer':''}}</el-radio></el-radio-group></section>
  <p v-if="resumes.find(resume=>String(resume.id)===primaryOfflineId)" class="merge-note">将沿用主简历的职位：{{resumes.find(resume=>String(resume.id)===primaryOfflineId)?.jobTitle}}</p>
  <div v-if="loading" class="merge-loading" role="status">正在检查收录记录和图片…</div>
  <div v-else-if="manifest" class="merge-layout">
   <div class="merge-order"><h3>图片页序 · 共 {{pages.length}} 页</h3><p>可拖动排序，或使用上移、下移按钮。</p>
    <article v-for="(page,index) in pages" :key="page.assetId" :draggable="!saving" @dragstart="dragging=index" @dragend="dragging=undefined" @dragover.prevent @drop.prevent="drop(index)">
     <strong>第 {{index+1}} 页</strong><span :title="String(page.fileName)">{{page.fileName}}</span><small>来源收录：{{page.offlineId}}</small>
     <div><el-button size="small" :disabled="saving||index===0" :aria-label="`将第${index+1}页上移`" @click="move(index,index-1)">上移</el-button><el-button size="small" :disabled="saving||index===pages.length-1" :aria-label="`将第${index+1}页下移`" @click="move(index,index+1)">下移</el-button></div>
    </article>
   </div>
   <div class="merge-preview"><ResumeFilePreview :files="files"/></div>
  </div>
  <el-alert v-if="!loading&&!manifest" title="图片预览未就绪，暂不能合并" description="请点击底部的“重新检查”。图片页序和确认项加载完成后才能提交。" type="warning" :closable="false"/>
  <el-checkbox v-if="manifest" v-model="confirmed" :disabled="saving">已核对全部图片属于同一份简历，且页序正确</el-checkbox>
  <template #footer><p v-if="pendingReason" class="merge-status" role="status">{{pendingReason}}</p><el-button :disabled="saving" @click="open=false">取消</el-button><el-button v-if="!manifest" :disabled="loading" @click="load">重新检查</el-button><zz-button v-if="canMerge" :btn="{buttonId:'offlinePrepare',label:'合并并重新解析'}" :handler="merge"/><el-button v-else type="primary" disabled :loading="saving">{{saving?'正在合并…':'合并并重新解析'}}</el-button></template>
 </el-dialog>
</template>
<style scoped>
.merge-status{margin:0 0 12px;color:var(--el-text-color-secondary);line-height:1.6}.merge-primary{margin-top:16px;padding:12px;border:1px solid var(--el-border-color);border-radius:6px}.merge-primary .el-radio-group{display:flex;flex-direction:column;align-items:flex-start}.merge-primary :deep(.el-radio__label){white-space:normal;line-height:1.6}.merge-primary .el-radio{height:auto;margin-top:8px;margin-bottom:8px}.merge-primary p{line-height:1.7;color:var(--el-text-color-secondary)}.merge-note,.merge-order>p{color:var(--el-text-color-secondary);line-height:1.7}.merge-layout{display:grid;grid-template-columns:300px minmax(0,1fr);gap:16px;margin:16px 0;min-height:400px;height:60vh}.merge-order,.merge-preview{min-width:0;min-height:0}.merge-order{overflow:auto}.merge-order h3{margin-top:0}.merge-order article{display:flex;flex-direction:column;gap:8px;padding:12px;margin-bottom:10px;border:1px solid var(--el-border-color);border-radius:6px;cursor:grab}.merge-order article>span{overflow-wrap:anywhere}.merge-order small{color:var(--el-text-color-secondary)}.merge-loading{padding:40px;text-align:center}.el-checkbox{height:auto;white-space:normal}@media(max-width:700px){.merge-layout{grid-template-columns:1fr;height:auto}.merge-order{max-height:35vh}.merge-preview{height:65vh}}
</style>

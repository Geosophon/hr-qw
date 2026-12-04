<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import ResumeFilePreview from './ResumeFilePreview.vue'
const props=defineProps<{order:Row}>(),emit=defineEmits<{saved:[]}>()
const service=useDataService('applicationList'),open=ref(false),loading=ref(false),saving=ref(false),error=ref(''),manifest=ref<Row>(),pages=ref<Row[]>([]),confirmed=ref(false),dragging=ref<number>()
const files=computed(()=>pages.value.map(page=>({assetId:String(page.assetId),fileName:String(page.fileName)})))
const dirty=computed(()=>JSON.stringify(pages.value.map(page=>String(page.assetId)))!==JSON.stringify((manifest.value?.pages||[]).map((page:Row)=>String(page.assetId))))
const canSave=computed(()=>!!manifest.value&&pages.value.length>1&&dirty.value&&confirmed.value&&!loading.value&&!saving.value)
let generation=0
function message(cause:unknown,fallback:string){return cause instanceof Error?cause.message:typeof cause==='string'&&cause!=='error'?cause:fallback}
async function request(input:Row){const result=dataset(await service.button('offlinePrepare').query({'offline.prepare':input}),'offline.prepare') as Row;return result?.data??result}
async function load(){const current=++generation;loading.value=true;manifest.value=undefined;pages.value=[];error.value='';confirmed.value=false
 try{const result=await request({action:'pageOrderPreview',offlineId:props.order.offlineId});if(current!==generation||!open.value)return;manifest.value=result;pages.value=[...(result.pages||[])]}
 catch(cause){if(current===generation)error.value=message(cause,'图片页序读取失败，请刷新后重试')}
 finally{if(current===generation)loading.value=false}
}
function move(from:number,to:number){if(saving.value||from===to||to<0||to>=pages.value.length)return;const next=[...pages.value],page=next.splice(from,1)[0];if(page)next.splice(to,0,page);pages.value=next;confirmed.value=false}
function drop(index:number){if(dragging.value!==undefined)move(dragging.value,index);dragging.value=undefined}
async function save(){if(saving.value)return;if(!canSave.value||!manifest.value){ElMessage.info('请调整图片页序并勾选核对确认');return}saving.value=true;error.value=''
 try{await request({action:'reorderPages',offlineId:manifest.value.offlineId,assetId:manifest.value.assetId,expectedRevision:manifest.value.expectedRevision,expectedApplicationRevision:manifest.value.expectedApplicationRevision,assetIds:pages.value.map(page=>page.assetId)});ElMessage.success('图片顺序已保存，原资料和处理历史保留');open.value=false;emit('saved')}
 catch(cause){error.value=message(cause,'图片顺序保存失败，请重新打开后核对')}
 finally{saving.value=false}
}
watch(open,value=>{if(value)void load();else{generation++;loading.value=false}},{immediate:true})
</script>
<template>
 <div class="page-order-entry"><zz-button menu-id="applicationList" :btn="{buttonId:'offlinePrepare',label:'调整图片顺序'}" :handler="()=>open=true"/></div>
 <el-dialog v-model="open" title="调整简历图片顺序" width="min(1050px,96vw)" class="hr-content-dialog" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" append-to-body destroy-on-close>
  <p>按阅读顺序排列全部图片。保存后更新当前简历的页序，原简历版本保留；已有核对资料、报告和招聘阶段保持，后续重新解析会使用新页序。</p>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <p v-if="loading" role="status">正在读取图片页序…</p>
  <div v-else-if="manifest" class="page-order-layout"><section class="page-order-list" aria-label="图片排序列表"><article v-for="(page,index) in pages" :key="page.assetId" :draggable="!saving" @dragstart="dragging=index" @dragend="dragging=undefined" @dragover.prevent @drop.prevent="drop(index)"><strong>第 {{index+1}} 页</strong><span>{{page.fileName}}</span><div><el-button size="small" :disabled="saving||index===0" :aria-label="`将第${index+1}页上移`" @click="move(index,index-1)">上移</el-button><el-button size="small" :disabled="saving||index===pages.length-1" :aria-label="`将第${index+1}页下移`" @click="move(index,index+1)">下移</el-button></div></article></section><ResumeFilePreview :files="files"/></div>
  <el-checkbox v-if="manifest" v-model="confirmed" :disabled="saving">已核对全部图片及阅读顺序</el-checkbox>
  <template #footer><el-button :disabled="saving" @click="open=false">取消</el-button><el-button v-if="!manifest" :disabled="loading" @click="load">重新检查</el-button><zz-button v-if="canSave" menu-id="applicationList" :btn="{buttonId:'offlinePrepare',label:'保存图片顺序'}" :handler="save"/><el-button v-else type="primary" disabled :loading="saving">保存图片顺序</el-button></template>
 </el-dialog>
</template>
<style scoped>
.page-order-layout{display:grid;grid-template-columns:260px minmax(0,1fr);gap:16px;height:60vh;margin:16px 0;min-height:360px}.page-order-list{overflow:auto;min-height:0}.page-order-list article{display:flex;flex-direction:column;gap:10px;border:1px solid var(--el-border-color);border-radius:6px;margin-bottom:10px;padding:12px;cursor:grab}.page-order-list span{overflow-wrap:anywhere}@media(max-width:700px){.page-order-layout{grid-template-columns:1fr;height:auto}.page-order-list{max-height:30vh}.page-order-layout :deep(.resume-file-preview){height:60vh}}
</style>

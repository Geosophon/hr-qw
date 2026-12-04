<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import ResumeFilePreview from './ResumeFilePreview.vue'
import {resumePreviewFiles} from '../../domain/resumePreview'
const props=defineProps<{split:Row}>(),emit=defineEmits<{saved:[ids:string[]]}>()
const service=useDataService('applicationList'),open=ref(false),loading=ref(false),saving=ref(false),error=ref(''),manifest=ref<Row>(),pages=ref<Row[]>([]),groupCount=ref(2),confirmed=ref(false)
const groups=computed(()=>Array.from({length:groupCount.value},(_,index)=>pages.value.filter(page=>page.group===index+1).map(page=>String(page.key))))
const canSave=computed(()=>!!manifest.value&&!loading.value&&!saving.value&&confirmed.value&&duplicateReady.value&&groups.value.length>=2&&groups.value.every(group=>group.length>0)&&groups.value.flat().length===manifest.value.pages.length)
const files=computed(()=>(manifest.value?.files||[]).map((file:Row)=>({assetId:String(file.assetId),fileName:String(file.fileName)})))
const conflicts=ref<Row[]>([]),duplicateSelections=ref<Record<number,string>>({}),existing=ref<Row>(),viewing=ref(false),viewLoading=ref(false),viewError=ref('')
const duplicateReady=computed(()=>conflicts.value.every(conflict=>{const choice=duplicateSelections.value[conflict.group];return conflict.keepOriginal?choice==='keep':conflict.matches.some((match:Row)=>match.canReuse&&String(match.offlineId)===choice)}))
const duplicateChoices=computed<Row[]>(()=>conflicts.value.flatMap<Row>(conflict=>{
 const selected=duplicateSelections.value[conflict.group]
 if(conflict.keepOriginal)return selected==='keep'?[{group:conflict.group,keepOriginal:true}]:[]
 const match=conflict.matches.find((item:Row)=>String(item.offlineId)===selected)
 return match?[{group:conflict.group,offlineId:String(match.offlineId),assetId:String(match.assetId),expectedRevision:match.expectedRevision}]:[]
}))
const stateLabels:Record<string,string>={awaiting_review:'待核对',ready:'已确认资料',claimed:'已认领',closed:'已关闭'}
function resetDuplicates(){conflicts.value=[];duplicateSelections.value={};confirmed.value=false}
function chooseDuplicate(group:number,value:string){duplicateSelections.value={...duplicateSelections.value,[group]:value};confirmed.value=false}
async function viewExisting(id:string){const current=++viewGeneration;viewing.value=true;viewLoading.value=true;viewError.value='';existing.value=undefined
 try{const value=dataset(await service.button('offlineDetail').query({'offline.detail':{id}}),'offline.detail') as Row;if(current===viewGeneration&&viewing.value)existing.value=value?.data??value}
 catch(cause){if(current===viewGeneration)viewError.value=message(cause,'已有收录读取失败，请重新查看')}
 finally{if(current===viewGeneration)viewLoading.value=false}
}
let generation=0,viewGeneration=0
function message(cause:unknown,fallback:string){return cause instanceof Error?cause.message:typeof cause==='string'&&cause!=='error'?cause:fallback}
async function request(input:Row){const value=dataset(await service.button('offlinePrepare').query({'offline.prepare':input}),'offline.prepare') as Row;return value?.data??value}
async function load(){resetDuplicates();const current=++generation;loading.value=true;manifest.value=undefined;pages.value=[];confirmed.value=false;error.value='';groupCount.value=2
 try{const result=await request({action:'splitPreview',offlineId:props.split.offlineId});if(current!==generation||!open.value)return;manifest.value=result;pages.value=result.pages.map((page:Row)=>({...page,group:1}))}
 catch(cause){if(current===generation)error.value=message(cause,'拆分清单读取失败，请刷新后重试')}
 finally{if(current===generation)loading.value=false}
}
function assign(key:string,group:number){if(saving.value||group<1||group>groupCount.value)return;pages.value=pages.value.map(page=>String(page.key)===String(key)?{...page,group}:page);resetDuplicates()}
function eachPage(){if(saving.value)return;groupCount.value=pages.value.length;pages.value=pages.value.map((page,index)=>({...page,group:index+1}));resetDuplicates()}
function addGroup(){if(saving.value||groupCount.value>=pages.value.length)return;groupCount.value++;resetDuplicates()}
function removeGroup(group:number){if(saving.value||groupCount.value<=2)return;pages.value=pages.value.map(page=>({...page,group:page.group===group?1:page.group>group?page.group-1:page.group}));groupCount.value--;resetDuplicates()}
function move(from:number,to:number){if(saving.value||to<0||to>=pages.value.length)return;const next=[...pages.value],page=next.splice(from,1)[0];if(page)next.splice(to,0,page);pages.value=next;resetDuplicates()}
async function save(){if(saving.value)return;if(!canSave.value||!manifest.value){ElMessage.info('请将全部页面分成至少两份非空简历，并确认页面归属');return}saving.value=true;error.value=''
 const source=manifest.value
 try{const result=await request({action:'split',offlineId:source.offlineId,assetId:source.assetId,expectedRevision:source.expectedRevision,expectedApplicationRevision:source.expectedApplicationRevision,parseId:source.parseId,parseRevision:source.parseRevision,requestKey:source.requestKey,groups:groups.value,confirmed:true,...(conflicts.value.length?{duplicateChoices:duplicateChoices.value}:{})});if(result.needsResolution){conflicts.value=result.conflicts;duplicateSelections.value={};confirmed.value=false;return}ElMessage.success(result.reusedIds?.length?`已完成${result.count}份简历分组，复用${result.reusedIds.length}条已有收录；当前收录及新增收录请重新核对`:`已拆成${result.count}份简历，请分别重新解析或核对资料`);open.value=false;emit('saved',result.ids.map(String))}
 catch(cause){error.value=message(cause,'拆分未完成，请核对当前记录后重试')}
 finally{saving.value=false}
}
watch(open,value=>{if(value)void load();else{generation++;loading.value=false;viewGeneration++;viewing.value=false}})
</script>
<template>
 <div class="split-entry"><zz-button menu-id="applicationList" :btn="{buttonId:'offlinePrepare',label:'拆分简历'}" :handler="()=>open=true"/></div>
 <el-dialog v-model="open" title="拆分线下简历" width="min(1200px,96vw)" class="hr-content-dialog" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" append-to-body destroy-on-close>
  <p>将属于同一个人的图片或 PDF 页面分配到同一份简历，每页只能分配一次。第 1 份保留原收录及关联投递，其余份生成独立收录，沿用当前岗位和来源；内容已收录时可核对并复用同岗位的已有收录。</p>
  <el-alert title="当前收录及新增收录需重新解析或人工核对，不沿用原混合资料及初筛结论" description="原投递会退回资料核对，未完成任务和未使用绑定码会撤销；原文件、简历版本和历史保留；复用的已有收录保留其资料、投递和处理状态。Word 请先转成 PDF 后收录。" type="warning" :closable="false" show-icon/>
  <el-alert v-if="manifest?.claimed" title="原收录已绑定候选人账号，请确认第 1 份仍属于该候选人；其余份不会继承账号绑定" type="warning" :closable="false"/>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <p v-if="loading" role="status">正在检查原简历、页面及处理状态…</p>
  <template v-else-if="manifest">
   <div class="split-tools"><el-button :disabled="saving||groupCount>=pages.length" @click="addGroup">增加一份</el-button><el-button :disabled="saving" @click="eachPage">每页单独一份</el-button><span>共 {{pages.length}} 页 → {{groupCount}} 份简历</span></div>
   <div class="split-layout"><section class="split-pages" aria-label="拆分页面分组"><article v-for="(page,index) in pages" :key="page.key"><strong>{{page.fileName}}</strong><el-select :model-value="page.group" :disabled="saving" :aria-label="`${page.fileName}归属简历`" @update:model-value="value=>assign(page.key,Number(value))"><el-option v-for="group in groupCount" :key="group" :value="group" :label="`第 ${group} 份${group===1?'（保留原收录）':''}`"/></el-select><div><el-button size="small" :disabled="saving||index===0" @click="move(index,index-1)">上移</el-button><el-button size="small" :disabled="saving||index===pages.length-1" @click="move(index,index+1)">下移</el-button></div></article></section><ResumeFilePreview :files="files"/></div>
   <div class="split-summary"><span v-for="(group,index) in groups" :key="index">第 {{index+1}} 份：{{group.length}} 页 <el-button v-if="index>0&&groupCount>2" link :disabled="saving" @click="removeGroup(index+1)">移除此份</el-button></span></div>
   <section v-if="conflicts.length" class="split-conflicts" aria-label="重复收录处理">
    <el-alert title="部分分组已有相同内容，请核对并选择处理方式" description="当前记录及归档历史不参与重复拦截。第1份保留当前收录；其余份可复用同岗位的已有收录，其资料和投递保持不变。" type="warning" :closable="false" show-icon/>
    <el-button :disabled="saving" @click="resetDuplicates();error=''">重新检查重复收录</el-button>
    <article v-for="conflict in conflicts" :key="conflict.group">
     <strong>第 {{conflict.group}} 份已有相同内容</strong>
     <p v-for="match in conflict.matches" :key="match.offlineId">{{match.fileName}} · {{match.jobTitle}} · {{stateLabels[match.state]||match.state}} · 收录 {{match.offlineId}} <zz-button menu-id="applicationList" :btn="{buttonId:'offlineDetail',label:'查看已有收录'}" :handler="()=>viewExisting(String(match.offlineId))"/><span v-if="!conflict.keepOriginal&&!match.canReuse">（岗位或状态不适合复用）</span></p>
     <p v-if="conflict.restricted">还有暂时无法查看的相同收录，请联系管理员核对访问权限。</p>
     <el-select :model-value="duplicateSelections[conflict.group]" :disabled="saving" :aria-label="`第${conflict.group}份重复收录处理`" placeholder="请选择处理方式" @update:model-value="value=>chooseDuplicate(conflict.group,String(value))">
      <el-option v-if="conflict.keepOriginal" value="keep" label="保留当前收录及原投递，继续拆分"/>
      <template v-else><el-option v-for="match in conflict.matches.filter((item:Row)=>item.canReuse)" :key="match.offlineId" :value="String(match.offlineId)" :label="`复用 ${match.fileName} · 收录 ${match.offlineId}`"/></template>
     </el-select>
     <p v-if="!conflict.keepOriginal&&!conflict.matches.some((item:Row)=>item.canReuse)">暂无可复用的同岗位收录，请调整分组或先核对已有收录。</p>
    </article>
   </section>
   <el-checkbox v-model="confirmed" :disabled="saving">已逐页核对归属，并确认第 1 份属于原收录的候选人；当前及新增收录重新核对，复用收录保留原资料和投递</el-checkbox>
  </template>
  <template #footer><el-button :disabled="saving" @click="open=false">取消</el-button><el-button v-if="!manifest" :disabled="loading" @click="load">重新检查</el-button><zz-button v-if="canSave" menu-id="applicationList" :btn="{buttonId:'offlinePrepare',label:'确认拆分'}" :handler="save"/><el-button v-else type="primary" disabled :loading="saving">确认拆分</el-button></template>
 </el-dialog>
 <el-dialog v-model="viewing" title="查看已有收录" width="min(1000px,94vw)" append-to-body destroy-on-close>
  <p v-if="viewLoading" role="status">正在读取已有收录…</p>
  <el-alert v-if="viewError" :title="viewError" type="error" :closable="false"/>
  <template v-if="existing"><p>{{existing.fileName}} · {{existing.jobTitle}} · {{stateLabels[existing.state]||existing.state}}</p><p>收录 {{existing.id}} · {{existing.name||'待核对'}} · {{existing.source}}</p><ResumeFilePreview :key="String(existing.id)" :files="resumePreviewFiles(existing)" class="split-existing-preview"/></template>
 </el-dialog>
</template>
<style scoped>
.split-conflicts article{padding:12px;margin:12px 0;border:1px solid var(--el-border-color);border-radius:6px;overflow-wrap:anywhere}.split-conflicts .el-select{width:100%}.split-existing-preview{height:60vh}.split-tools,.split-summary{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:12px 0}.split-layout{display:grid;grid-template-columns:320px minmax(0,1fr);gap:16px;height:55vh;min-height:320px}.split-pages{overflow:auto}.split-pages article{display:flex;flex-direction:column;gap:10px;padding:12px;margin-bottom:10px;border:1px solid var(--el-border-color);border-radius:6px}.split-pages strong{overflow-wrap:anywhere}.split-summary span{padding:6px 10px;background:var(--el-fill-color-light);border-radius:4px}@media(max-width:700px){.split-layout{grid-template-columns:1fr;height:auto}.split-pages{max-height:35vh}.split-layout :deep(.resume-file-preview){height:55vh}}
</style>

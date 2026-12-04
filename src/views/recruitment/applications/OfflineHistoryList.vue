<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import { ElMessage, ElMessageBox } from 'element-plus'
import OfflineMergeDialog from './OfflineMergeDialog.vue'
import { intakeActions, intakeActive, intakeLabels, intakeState, intakeDisplayName } from './offlineIntakeState'
const props=defineProps<{refresh:number}>(),emit=defineEmits<{review:[row:Row];changed:[];count:[total:number]}>()
const service=useDataService('applicationList'),records=ref<Row[]>([]),loading=ref(false),error=ref(''),keyword=ref(''),state=ref(''),fileType=ref(''),page=ref(1),total=ref(0),autoRefresh=ref(true),acting=ref('')
const selected=ref<Row[]>([]),mergeOpen=ref(false),table=ref<{clearSelection:()=>void}>()
function canMerge(row:Row){return !acting.value&&['awaiting_review','ready','claimed'].includes(String(row.state))&&/\.(png|jpe?g)$/i.test(String(row.fileName))&&!intakeActive(row)}
function select(rows:Row[]){selected.value=rows;clearTimer();if(!rows.length)schedule()}
function openMerge(){if(selected.value.length<2){ElMessage.info('请至少选择两条待合并的图片收录');return}if(selected.value.length>30){ElMessage.info('每次最多合并30条收录');return}mergeOpen.value=true;clearTimer()}
function merged(id:string){mergeOpen.value=false;table.value?.clearSelection();selected.value=[];showLatest();emit('changed');emit('review',{id})}
let timer:ReturnType<typeof setTimeout>|undefined,active=false,inFlight=false,again=false,generation=0
function clearTimer(){if(timer)clearTimeout(timer);timer=undefined}
function schedule(){clearTimer();if(active&&autoRefresh.value&&!selected.value.length&&!mergeOpen.value)timer=setTimeout(()=>load(false,true),records.value.some(intakeActive)?3000:10000)}
async function load(reset=false,quiet=false){
 if(!active)return
 if(reset)page.value=1
 generation++;clearTimer();if(!quiet)loading.value=true
 if(inFlight){again=true;return}
 inFlight=true;const current=generation
 try{const res=await service.button('offlineList').query({'offline.list':{page:page.value,pageSize:20,keyword:keyword.value,processingState:state.value,...(fileType.value?{fileType:fileType.value}:{})}});if(!active||current!==generation)return;const result=dataset(res,'offline.list') as Row;records.value=result.data||result.datas||[];total.value=Number(result.pageInfo?.count||0);error.value='';emit('count',total.value)}
 catch(e:unknown){if(active&&current===generation)error.value=e instanceof Error?e.message:'线下收录列表加载失败'}
 finally{inFlight=false;if(active){loading.value=false;if(again){again=false;void load(false,true)}else schedule()}}
}
async function parse(row:Row,retry=false){
 if(acting.value)return
 const action=retry?'retry':'parse';if(!intakeActions(row).includes(action))return
 acting.value=String(row.id)
 try{await service.button('offlineParse').query({'offline.parse':{id:row.id,...(row.parseId?{expectedRevision:row.revision,parseId:row.parseId,parseRevision:row.parseRevision}:{})}});ElMessage.success('已提交后台解析，可稍后从列表查看结果');await load(false,true);emit('changed')}
 catch(cause){ElMessage.error(cause instanceof Error?cause.message:'解析未启动，请刷新后重试');void load(false,true)}finally{acting.value=''}
}
function view(row:Row,resolution?:'retry'|'manual'){emit('review',{...row,resolution,showProgress:intakeActive(row)||intakeState(row)==='unknown'})}
async function remove(row:Row){
 if(acting.value)return
 try{await ElMessageBox.confirm(`确定删除“${row.fileName||'此收录记录'}”？删除后将从线下收录列表移除；已撤回记录的原投递同时归档，同时删除独占的简历文件及解析资料，保留操作历史；其他有效记录共用的文件保留。删除后可重新上传，仍有有效记录使用相同简历时会继续提示重复。尚未撤回的已确认记录不能删除。`,'删除线下收录',{type:'warning',confirmButtonText:'删除',cancelButtonText:'取消',confirmButtonClass:'el-button--danger'})}catch{return}
 if(acting.value)return
 acting.value=String(row.id)
 try{const result=await service.button('offlineDelete').query({'offline.delete':{id:row.id,expectedRevision:row.revision,...(row.applicationRecordId?{expectedApplicationRevision:row.applicationRevision}:{})}});const value=dataset(result,'offline.delete') as Row;if(Number((value?.data??value)?.fileCleanupPending||0)>0)ElMessage.warning('收录记录已删除并解除查重，部分文件待清理，请联系维护人员');else ElMessage.success('收录记录及独占简历文件已删除');if(records.value.length===1&&page.value>1)page.value--;await load(false,true);emit('changed')}
 catch(cause){ElMessage.error(cause instanceof Error?cause.message:'删除失败，请刷新后重试');void load(false,true)}finally{acting.value=''}
}
async function withdraw(row:Row){
 if(acting.value)return
 try{await ElMessageBox.confirm('撤回后退回待核对资料，从投递记录中移除，历史归档保留，停止未完成任务并撤销未使用绑定码。可删除收录，或重新确认恢复原投递并再次初筛。是否继续？','撤回线下收录',{type:'warning',confirmButtonText:'撤回到待核对',cancelButtonText:'取消'})}catch{return}
 if(acting.value)return
 acting.value=String(row.id)
 try{await service.button('offlinePrepare').query({'offline.prepare':{action:'withdraw',id:row.id,expectedRevision:row.revision,expectedApplicationRevision:row.applicationRevision,confirmed:true}});ElMessage.success('已撤回到待核对资料');table.value?.clearSelection();selected.value=[];await load(false,true);emit('changed');emit('review',{id:row.id})}
 catch(cause){ElMessage.error(cause instanceof Error?cause.message:typeof cause==='string'&&cause!=='error'?cause:'撤回失败，请刷新后核对是否已安排面试');void load(false,true)}finally{acting.value=''}
}
function showLatest(){keyword.value='';state.value='';fileType.value='';void load(true)}
function stamp(value:unknown){if(!value)return '—';const raw=String(value).replace(' ','T');const date=new Date(/[zZ]|[+-]\d\d:\d\d$/.test(raw)?raw:raw+'Z');return isNaN(date.getTime())?raw:new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)}
watch(()=>props.refresh,()=>load(false,true));watch(autoRefresh,schedule);watch(mergeOpen,schedule);onMounted(()=>{active=true;void load()});onBeforeUnmount(()=>{active=false;generation++;clearTimer()});defineExpose({reload:load,showLatest})
</script>
<template>
  <section class="offline-history">
    <div class="offline-history-filters"><el-input v-model="keyword" placeholder="搜索收录名称、姓名或文件名" clearable @keyup.enter="load(true)"/><el-select v-model="state" placeholder="全部处理状态" clearable @change="load(true)"><el-option v-for="(label,value) in intakeLabels" :key="value" :label="label" :value="value"/></el-select><el-select v-model="fileType" placeholder="全部文件类型" aria-label="文件类型" clearable @change="load(true)"><el-option label="PDF" value="pdf"/><el-option label="Word（DOC / DOCX）" value="word"/><el-option label="图片（PNG / JPG）" value="image"/></el-select><el-button @click="load(true)">查询</el-button><el-button @click="load()">刷新</el-button><zz-button :btn="{buttonId:'offlinePrepare',label:'合并图片收录'}" :disabled="selected.length<2||!!acting" :handler="openMerge"/><span v-if="selected.length">已选 {{selected.length}} 条</span><el-button v-if="selected.length" link @click="table?.clearSelection()">清空选择</el-button><el-checkbox v-model="autoRefresh">自动刷新状态</el-checkbox></div>
    <p class="offline-history-note">完成分组并上传后即形成收录记录，解析在后台继续；可随时从本列表查看进度、核对资料或重试。确认后请从投递列表完成初筛及初筛复核；通过后可从投递记录列表生成绑定码，也可由HR继续全线下推进。</p>
    <p class="offline-history-note">同一份简历被拆成多条时，可勾选解析已结束的图片收录（包括已生成投递），点击“合并图片收录”调整页序后重新解析。允许跨职位合并，以所选主简历的职位为准；选中记录期间暂停自动刷新。不同人的资料误放在一起时，打开“核对资料/详情”，在原文件区点击“拆分简历”，按图片或 PDF 页面重新分组。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <el-table ref="table" v-loading="loading" :data="records" height="100%" class="offline-history-table" row-key="id" empty-text="暂无已完成上传的收录记录" @selection-change="select">
      <el-table-column type="selection" width="48" fixed="left" reserve-selection :selectable="canMerge"/>
      <el-table-column prop="fileName" label="简历文件" min-width="220" show-overflow-tooltip><template #default="{row}">{{row.fileName||'简历文件'}}</template></el-table-column>
      <el-table-column label="处理状态" min-width="180"><template #default="{row}"><el-tooltip :content="row.processingMessage||row.processingLabel||intakeLabels[intakeState(row)]" placement="top"><el-tag :type="row.processingLabel==='招聘已结束'?'info':['failed'].includes(intakeState(row))?'danger':['blocked','unknown','needs_manual'].includes(intakeState(row))?'warning':['ready','claimed'].includes(intakeState(row))?'success':'primary'">{{row.processingLabel||intakeLabels[intakeState(row)]||row.state}}</el-tag></el-tooltip></template></el-table-column>
      <el-table-column label="收录名称" min-width="180"><template #default="{row}">{{intakeDisplayName(row)}}</template></el-table-column>
      <el-table-column prop="name" label="候选人" min-width="140"><template #default="{row}">{{row.name==='待核对线下简历'?'待确认姓名':row.name||'待确认姓名'}}</template></el-table-column>
      <el-table-column v-for="column in [{key:'gender',label:'性别',width:80},{key:'phone',label:'电话',width:150},{key:'education',label:'学历',width:110},{key:'school',label:'学校',width:180},{key:'major',label:'专业',width:150},{key:'experience',label:'工作经验',width:220},{key:'targetJob',label:'目标岗位',width:170},{key:'location',label:'意向地点',width:150},{key:'salaryMin',label:'薪资下限',width:120},{key:'salaryMax',label:'薪资上限',width:120}]" :key="column.key" :prop="column.key" :label="column.label" :min-width="column.width" show-overflow-tooltip/>
      <el-table-column prop="title" label="招聘职位" min-width="240" show-overflow-tooltip/>
      <el-table-column prop="source" label="简历来源" min-width="150" show-overflow-tooltip/>
      <el-table-column prop="founderName" label="收录人" min-width="120" show-overflow-tooltip><template #default="{row}">{{row.founderName||'—'}}</template></el-table-column>
      <el-table-column label="收录时间" min-width="190"><template #default="{row}">{{stamp(row.foundTime)}}</template></el-table-column>
      <el-table-column label="操作" fixed="right" width="160"><template #default="{row}"><div class="offline-row-actions"><zz-button :btn="{buttonId:'offlineDetail',label:intakeActions(row).includes('review')?'核对资料':intakeActive(row)?'查看进度':'详情'}" :handler="()=>view(row)"/><zz-button v-if="intakeActions(row).includes('parse')" :btn="{buttonId:'offlineParse',label:'开始解析'}" :handler="()=>parse(row)"/><zz-button v-if="intakeActions(row).includes('retry')" :btn="{buttonId:'offlineParse',label:'重试解析'}" :handler="()=>parse(row,true)"/><template v-if="intakeActions(row).includes('resolve')"><zz-button :btn="{buttonId:'offlineParse',label:'重新解析'}" :handler="()=>view(row,'retry')"/><zz-button :btn="{buttonId:'offlineParse',label:'转人工核对'}" :handler="()=>view(row,'manual')"/></template><zz-button v-if="intakeActions(row).includes('withdraw')" :btn="{buttonId:'offlinePrepare',label:'撤回'}" :handler="()=>withdraw(row)"/><zz-button v-if="intakeActions(row).includes('delete')" :btn="{buttonId:'offlineDelete',label:'删除'}" :handler="()=>remove(row)"/><span v-if="acting===String(row.id)" role="status">提交中…</span></div></template></el-table-column>
    </el-table>
    <OfflineMergeDialog v-model="mergeOpen" :records="selected" @merged="merged"/>
    <el-pagination v-model:current-page="page" :total="total" :page-size="20" layout="prev,pager,next" @current-change="load()"/>
  </section>
</template>
<style scoped>
.offline-history{display:flex;flex-direction:column;min-height:0;height:100%;gap:12px}.offline-history-filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.offline-history-filters>.el-input{max-width:260px}.offline-history-filters>.el-select{width:180px}.offline-history-table{flex:1;min-height:200px}.offline-history-note{margin:0;color:var(--el-text-color-secondary);font-size:13px;line-height:1.7}.offline-row-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.offline-history-table :deep(.el-table__body td.el-table__cell){padding-block:4px}
</style>

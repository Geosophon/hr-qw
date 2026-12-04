<script setup lang="ts">
import {computed,onMounted,onActivated,onBeforeUnmount,provide,ref} from 'vue'
import {FormConfig} from '@skzz/components-base'
import {Constant,dataset,resolveDataset,useDataService,type Dataset,type Row} from '@skzz/libs-base'
import {useWindowSize} from '@vueuse/core'
import {ElMessage,ElMessageBox} from 'element-plus'
import RecordCards from '@/views/recruitment/RecordCards.vue'
import TimeWindows from './TimeWindows.vue'
import InterviewJobs from './InterviewJobs.vue'
import InterviewRounds from './InterviewRounds.vue'
import {refreshBusinessKey} from '@/components/platform/presentation'
const service=useDataService('interviewerList'),{width}=useWindowSize(),data=ref<Dataset>({}),options=ref<Row>({}),condition=ref<Row>({}),page=ref({page:1,pageSize:20})
const timeRef=ref<InstanceType<typeof TimeWindows>>()
const conditionFC=ref(FormConfig.fromRows([])),editorFC=ref(FormConfig.fromRows([])),editor=ref(false),form=ref<Row>({}),formRef=ref<any>(),busy=ref(false),error=ref('')
const config=computed(()=>({columns:data.value.columns||[],multiSelect:false,rowConfig:{drag:false},opsWidth:120}))
const eligibleIds=computed(()=>new Set<string>((options.value.eligibleEmployeeIds||[]).map(String)))
const operations=computed(()=>({...data.value.buttonConfig,filter:(button:Row,row:Row)=>button.buttonId!=='remove'||!eligibleIds.value.has(String(row.employeeId))}))
function value(res:any,key:string){const d:any=dataset(res,key);return d?.data??d}
async function load(reset=false){if(reset)page.value.page=1;busy.value=true;error.value='';try{const result=await service.button('search').query({'interviewer.list':{...condition.value,...page.value,requireConfig:Constant.RequireAllConfig},'interviewer.options':{}});data.value=resolveDataset(result,'interviewer.list');options.value=value(result,'interviewer.options')||{};conditionFC.value=FormConfig.fromRows(data.value.conditionFormConfig||[])}catch(e:any){error.value=e.message||'面试官加载失败'}finally{busy.value=false}}
async function edit(row:Row){busy.value=true;try{form.value=value(await service.button('detail').query({'interviewer.detail':{id:row.id}}),'interviewer.detail');editorFC.value=FormConfig.fromRows(data.value.formConfig||[]);editorFC.value.modify({id:'employeeId',options:options.value.employees||[],attrs:{disabled:true}});editorFC.value.modify({id:'jobIds',slot:true});editor.value=true}catch(e:any){ElMessage.error(e.message||'面试官读取失败')}finally{busy.value=false}}
async function save(){if(busy.value)return;if(await formRef.value?.validate?.()===false)return;if(timeRef.value?.validate()===false){ElMessage.error('请先修正一般可面试时间设置');return}busy.value=true;try{const input:Row=Object.fromEntries(['employeeId','enabled','weeklyLimit','jobIds','includedRounds','excludedRounds','windows','exceptions'].map(key=>[key,form.value[key]]));if(form.value.id)Object.assign(input,{id:form.value.id,expectedRevision:form.value.revision});await service.button('save').exec({'interviewer.save':input});editor.value=false;ElMessage.success('面试官设置已保存');await load()}catch(e:any){ElMessage.error(e.message||'设置未保存')}finally{busy.value=false}}
function action(button:Row,row:Row){if(button.buttonId==='remove')remove(row);else if(button.buttonId==='modify'||button.buttonId==='detail')edit(row)}
async function remove(row:Row){
  if(busy.value)return
  try{await ElMessageBox.confirm(`删除“${row.employeeName}”的面试官配置及可用时间？此操作不可恢复，平台账号和角色会保留；已有面试安排记录的人员不能删除。`,'删除面试官',{confirmButtonText:'删除',cancelButtonText:'取消',type:'warning'})}catch{return}
  if(busy.value)return
  busy.value=true
  try{await service.button('remove').exec({'interviewer.remove':{id:row.id,expectedRevision:row.revision}});ElMessage.success('面试官配置已删除');await load()}
  catch(e:any){ElMessage.error(e?.message||e?.msg||e?.response?.data?.msg||'面试官未删除')}finally{busy.value=false}
}
function reset(){condition.value={};load(true)}
const refresh=()=>load();provide(refreshBusinessKey,refresh);onMounted(()=>{load();window.addEventListener('hr:refresh-page',refresh)});onActivated(()=>load());onBeforeUnmount(()=>window.removeEventListener('hr:refresh-page',refresh))
</script>
<template><zz-page :view-mode="width<=720?'cards':'table'" v-loading="busy"><template #description><p class="interviewer-hint">具有面试官角色的员工自动纳入，默认启用，无需新增。具体职位、面试轮次、每周次数和时间安排与本人设置共用；已有停用状态保持不变。</p></template><template #top><el-alert v-if="error" :title="error" type="error" :closable="false"/></template><template #condition><ZZForm v-model="condition" :form-config="conditionFC" inline hidden-submit show-reset @submit="load(true)" @change="load(true)" @reset="reset"/></template><template #grid="{ viewMode }"><RecordCards v-if="viewMode === 'cards'" :datas="data.datas" :columns="data.columns" :ops="operations" menu-id="interviewerList" @action="action"><template #enabled="{row}">{{row.enabled?'启用':'停用'}}</template></RecordCards><zz-table v-else :datas="data.datas" :config="config" :ops="operations" @modify="(_:Row,row:Row)=>edit(row)" @remove="(_:Row,row:Row)=>remove(row)"><template #enabled="{scope}">{{scope.row.enabled?'启用':'停用'}}</template></zz-table></template><template #pagination><pagination v-model="page" :config="data.pageInfo" @pagination="load()"/></template><template #modal><el-dialog v-model="editor" class="hr-content-dialog interviewer-editor" title="编辑面试官" width="min(1060px,96vw)" :close-on-click-modal="false" destroy-on-close fullscreen><ZZForm ref="formRef" v-model="form" :form-config="editorFC" :rules="data.ruleConfig" hidden-submit label-position="top"><template #jobIds><InterviewJobs v-model="form.jobIds" :options="options.jobs||[]"/></template></ZZForm><InterviewRounds v-model:included="form.includedRounds" v-model:excluded="form.excludedRounds"/><TimeWindows ref="timeRef" v-model="form"/><template #footer><el-button @click="editor=false">取消</el-button><zz-button :btn="{buttonId:'save'}" :handler="save"/></template></el-dialog></template></zz-page></template>
<style scoped>.interviewer-hint{color:#94a3b8;font-size:13px;margin:0 0 14px}
</style>

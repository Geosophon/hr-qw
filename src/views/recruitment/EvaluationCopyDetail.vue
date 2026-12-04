<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import {computed,ref,watch} from 'vue'
import {useRoute} from 'vue-router'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import ResumeWorkspace from '@/components/resume/ResumeWorkspace.vue'
import ResumeDataEditor from '@/components/resume/ResumeDataEditor.vue'
import {normalizeResumeData} from '@/domain/resumeData'
import InterviewEvaluationReport from './InterviewEvaluationReport.vue'
const route=useRoute(),service=useDataService('evaluationCopyView'),record=ref<Row>(),busy=ref(false),error=ref('')
const evaluation=computed(()=>({...record.value?.evaluation,score:record.value?.evaluation?.score==null?null:Number(record.value.evaluation.score)/10,employeeName:record.value?.evaluation?.evaluatorName}))
let request=0
async function load(){const token=++request;record.value=undefined;error.value='';busy.value=true;try{const result=dataset(await service.button('detail').query({'evaluationCopy.detail':{id:String(route.params.copyId)}}),'evaluationCopy.detail') as Row;if(token===request)record.value=result?.data??result}catch(cause){if(token===request)error.value=cause instanceof Error?cause.message:'抄送资料读取失败'}finally{if(token===request)busy.value=false}}
function stamp(value:unknown){return value?new Date(String(value)).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—'}
watch(()=>route.params.copyId,load,{immediate:true})
</script>
<template><main v-loading="busy" class="evaluation-copy-detail"><h2>面试评价抄送</h2><el-alert v-if="error" :title="error" type="error" :closable="false"/><el-button v-if="error" @click="load">重新加载</el-button><ResumeWorkspace v-if="record" :key="record.id" :record="record.snapshot" menu="evaluationCopyView" :task="{kind:'evaluationCopy',id:String(record.id)}"><h3>{{record.snapshot.profile?.name}} · {{record.snapshot.job?.title}}</h3><p>第 {{record.roundNo}} 轮 · {{interviewTime(record.startAt)}} — {{interviewTime(record.endAt)}}</p><InterviewEvaluationReport :model-value="evaluation"/><section class="hr-detail-section"><h3>本次投递简历</h3><ResumeDataEditor v-if="record.snapshot.resumeData" :model-value="normalizeResumeData(record.snapshot.resumeData)" disabled/><p v-else class="resume-text">{{record.snapshot.resumeText||'暂无简历文字'}}</p></section></ResumeWorkspace></main></template>
<style scoped>.evaluation-copy-detail{padding:20px;height:100%;min-height:70vh}.evaluation-copy-detail>h2{margin:0 0 16px}.resume-text{white-space:pre-wrap}</style>

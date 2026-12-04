<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import {ref,onBeforeUnmount} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import InterviewEvaluationReport from '../InterviewEvaluationReport.vue'
const props=defineProps<{offerId:string;records?:Row[]}>()
const service=useDataService('offerList'),open=ref(false),busy=ref(false),error=ref(''),selected=ref<Row>()
const labels:Record<string,string>={confirmed:'已预约',completed:'已完成',cancelled:'已取消',replaced:'已改期',proposed:'待确认',expired:'已过期',no_show:'未参加'}
let requestId=0
function stamp(value:unknown){if(!value)return '—';const date=new Date(String(value));return Number.isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)}
function score(record:Row){return record.score==null?'未评分':(Number(record.score)/10).toFixed(1)+' / 10分'}
async function inspect(record:Row){const current=++requestId;selected.value=undefined;error.value='';open.value=true;busy.value=true
 try{const res=await service.button('detail').query({'offer.interviewRecord':{id:props.offerId,appointmentId:record.id}});const value=dataset(res,'offer.interviewRecord') as Row;if(current===requestId)selected.value=value?.data??value}
 catch(e:unknown){if(current===requestId)error.value=e instanceof Error?e.message:'面试记录读取失败'}finally{if(current===requestId)busy.value=false}}
function close(){++requestId;busy.value=false;selected.value=undefined;error.value=''}
onBeforeUnmount(close)
</script>
<template>
 <section class="hr-detail-section offer-interviews"><div class="card-heading"><h3>面试情况</h3><span>{{records?records.length+' 场面试':'资料待加载'}}</span></div>
  <el-alert v-if="!records" title="面试资料尚未加载，请刷新详情；仍无法读取时请联系管理员检查服务版本。" type="info" :closable="false"/>
  <el-empty v-else-if="!records.length" description="暂无面试记录" :image-size="54"/>
  <article v-for="record in records||[]" :key="record.id" class="interview-row">
   <div class="interview-summary"><div class="interview-title"><strong>{{record.roundLabel}}</strong><el-tag size="small" :type="record.mode==='digital'?'info':'primary'">{{record.mode==='digital'?'数字人面试':'人工面试'}}</el-tag><span>{{labels[record.state]||record.state}}</span></div>
    <p>{{interviewTime(record.startAt)}} — {{interviewTime(record.endAt)}}</p><p>面试官：{{record.employeeName||(record.mode==='digital'?'数字人':'未记录')}}</p>
    <p v-if="record.resultId||record.legacyEvaluation"><strong class="interview-conclusion">{{record.conclusionLabel||'已提交评价'}}</strong><span> · {{score(record)}}</span></p><p v-else>正式评价尚未提交或生成</p>
   </div><el-button plain type="primary" @click="inspect(record)">查看评价与记录</el-button>
  </article>
  <el-dialog v-model="open" title="面试评价与记录" fullscreen append-to-body class="hr-content-dialog" destroy-on-close @closed="close">
   <div v-loading="busy" class="interview-detail"><el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <template v-if="selected"><section v-for="record in selected.records||[]" :key="record.id" class="hr-detail-section"><h3>{{record.roundLabel}} · {{record.mode==='digital'?'数字人面试':'人工面试'}}</h3><p>{{interviewTime(record.startAt)}} — {{interviewTime(record.endAt)}} · {{labels[record.state]||record.state}}</p>
     <template v-if="record.resultId||record.legacyEvaluation"><p>{{record.conclusionLabel}} · {{score(record)}} · {{record.sourceType==='ai'?'自动生成':record.employeeName||'面试官提交'}}</p><InterviewEvaluationReport v-if="record.evaluationDetails" :model-value="{...record,score:record.score==null?null:Number(record.score)/10}"/><p v-else class="record-text">{{record.content||'未记录评价正文'}}</p><p class="muted">提交时间：{{stamp(record.submittedAt)}}</p></template><el-empty v-else description="正式评价尚未提交或生成" :image-size="54"/>
    </section><section v-if="selected.interview?.mode==='digital'" class="hr-detail-section"><h3>面试对话记录</h3><el-empty v-if="!selected.interview.transcript?.length" description="暂无已保存的对话记录" :image-size="54"/><article v-for="segment in selected.interview.transcript||[]" :key="segment.id" class="transcript"><strong>{{segment.speaker==='digital'?'数字人':segment.speaker==='candidate'?'应聘者':'系统'}}</strong><p class="record-text">{{segment.content}}</p></article></section></template>
   </div>
  </el-dialog>
 </section>
</template>
<style scoped>
.card-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.card-heading h3{margin:0}.card-heading>span,.muted{font-size:13px;color:#8a94a4}.interview-row{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:20px 0;border-bottom:1px solid #edf0f5}.interview-row:last-of-type{border-bottom:0;padding-bottom:0}.interview-summary{min-width:0}.interview-summary p{margin:8px 0 0;color:#768196;font-size:13px;line-height:1.6;overflow-wrap:anywhere}.interview-title{display:flex;align-items:center;flex-wrap:wrap;gap:10px;color:#273244;font-size:14px}.interview-title>span:last-child{font-size:12px;color:#8993a3}.interview-conclusion{color:#34445c}.interview-detail{max-width:1100px;margin:0 auto;min-height:160px}.record-text{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8}.transcript{padding:14px 0;border-top:1px solid #edf0f5}.transcript strong{font-size:13px;color:#6b7688}@media(max-width:720px){.interview-row{align-items:flex-start;flex-direction:column;gap:12px}.interview-row>.el-button{align-self:flex-end}}
</style>

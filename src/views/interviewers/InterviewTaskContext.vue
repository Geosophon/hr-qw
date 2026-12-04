<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import {computed} from 'vue'
import type {Row} from '@skzz/libs-base'
import {conclusionSummary} from '../recruitment/applications/conclusionSummary'
import ScreeningConclusion from '../recruitment/applications/ScreeningConclusion.vue'
import JobRecommendationResults from '../recruitment/applications/JobRecommendationResults.vue'
import InterviewEvaluationReport from '../recruitment/InterviewEvaluationReport.vue'
const props=defineProps<{record:Row}>()
const summaries=computed(()=>conclusionSummary({...props.record,snapshot:{job:props.record.job}}))
const screens=computed(()=>summaries.value.filter(item=>item.target.startsWith('screen')))
const interviews=computed(()=>summaries.value.filter(item=>item.target.startsWith('interview-')).map(item=>({...item,record:(props.record.interviewRecords||[]).find((record:Row)=>`interview-${record.id}`===item.target)})))
const recommendations=computed(()=>(props.record.ai||[]).filter((item:Row)=>item.kind==='recommend'))
const latestScreen=computed(()=>(props.record.ai||[]).find((item:Row)=>item.kind==='screen'))
const screeningRecords=computed(()=>latestScreen.value?[{...latestScreen.value,report:['succeeded','needs_review'].includes(latestScreen.value.state)?latestScreen.value.report:undefined}]:[])
const states:Record<string,string>={pending:'等待推荐',running:'正在比较职位',retry_wait:'等待重试',succeeded:'推荐已完成',blocked:'待配置',failed:'推荐未完成',unknown:'结果待核查',cancelled:'任务已取消'}
function review(target:string){return (props.record.events||[]).find((item:Row)=>`screen-review-${item.id}`===target)}
function stamp(value:unknown){if(!value)return '—';const raw=String(value).replace(' ','T'),date=new Date(/[zZ]|[+-]\d\d:\d\d$/.test(raw)?raw:raw+'Z');return Number.isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)}
function recommendation(record:Row){const selection=record.report?.selection,first=record.state==='succeeded'?record.report?.rankings?.[0]:undefined;return selection?.state==='applied'?`已${selection.mode==='auto'?'自动':'人工'}选择：${selection.jobTitle||'推荐岗位'}`:first?`首选：${first.jobTitle||'职位'}${first.score==null?'（未评分）':` · 匹配度 ${first.score} / 100`}`:states[record.state]||'暂无可用推荐结论'}
</script>
<template>
 <div class="task-context">
  <section class="hr-detail-section" aria-label="面试过程"><h3>面试过程</h3>
   <p v-if="!record.interviewRecords" class="context-note">面试资料尚未加载，请刷新详情。</p><p v-else-if="!interviews.length" class="context-note">暂无面试记录。</p>
   <details v-for="item in interviews" :key="item.target" class="context-details"><summary>{{item.text}}<span>点击查看详情</span></summary>
    <p class="context-note">{{interviewTime(item.record.startAt)}} — {{interviewTime(item.record.endAt)}}</p>
    <InterviewEvaluationReport v-if="item.record.resultId||item.record.legacyEvaluation" :model-value="{...item.record,score:item.record.score==null?null:Number(item.record.score)/10}"/><p v-else class="context-note">正式评价尚未提交或生成。</p>
   </details>
  </section>
  <section class="hr-detail-section" aria-label="初筛结论"><h3>初筛结论</h3>
   <p v-if="!record.ai" class="context-note">初筛资料尚未加载，请刷新详情。</p>
   <template v-else><details v-for="item in screens" :key="item.target" class="context-details"><summary>{{item.text}}<span>点击查看详情</span></summary>
    <template v-if="item.target.startsWith('screen-review-')"><p class="context-text">{{review(item.target)?.reason||'未填写复核说明'}}</p><p class="context-note">{{review(item.target)?.founderName}} · {{stamp(review(item.target)?.foundTime)}}</p></template>
    <template v-else><ScreeningConclusion :records="screeningRecords"/><p v-if="record.screeningScore?.finalScore!=null">最终得分：{{record.screeningScore.finalScore}} / 100</p>
     <template v-if="latestScreen&&['succeeded','needs_review'].includes(latestScreen.state)"><div v-for="field in (['strengths','gaps'] as const)" :key="field"><template v-if="latestScreen.report?.[field]?.length"><h4>{{field==='strengths'?'匹配点':'差距'}}</h4><ul><li v-for="(text,index) in latestScreen.report[field]" :key="index">{{text}}</li></ul></template></div></template>
    </template>
   </details></template>
  </section>
  <section class="hr-detail-section" aria-label="推荐职位情况"><h3>推荐职位情况</h3><p class="context-note">当前面试职位：{{record.job?.title||'未记录'}}</p>
   <p v-if="!record.ai" class="context-note">推荐资料尚未加载，请刷新详情。</p><p v-else-if="!recommendations.length" class="context-note">暂无职位推荐记录。</p>
   <details v-for="(item,index) in recommendations" :key="item.id" class="context-details"><summary>{{item.origin==='offline'?'收录时职位推荐':index===0?'最近一次职位推荐':'历史职位推荐'}} · {{recommendation(item)}}<span>点击查看详情</span></summary><JobRecommendationResults :records="[item]"/></details>
  </section>
 </div>
</template>
<style scoped>
.task-context{min-width:0}.task-context h3{margin-top:0}.context-details{border-top:1px solid var(--el-border-color-lighter);padding:12px 0;font-size:14px;line-height:1.8;overflow-wrap:anywhere}.context-details summary{cursor:pointer;color:var(--el-text-color-primary)}.context-details summary:focus-visible{outline:2px solid var(--el-color-primary);outline-offset:4px}.context-details summary span{display:block;color:var(--el-color-primary);font-size:12px}.context-details[open]>summary span{display:none}.context-note{font-size:13px;color:var(--el-text-color-secondary);line-height:1.8}.context-text{white-space:pre-wrap}.context-details :deep(.screening-conclusion){border:0;margin-top:0}.context-details ul{padding-left:20px}
</style>

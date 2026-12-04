<script setup lang="ts">
import {computed} from 'vue'
import type {Row} from '@skzz/libs-base'
import {evaluationFactors,evaluationRecommendations,evaluationSalaryText,parseEvaluationDetails} from './evaluationTemplate'

// Callers pass the displayed score on a ten-point scale, just like the editor.
const props=defineProps<{modelValue:Row}>()
const details=computed(()=>parseEvaluationDetails(props.modelValue.evaluationDetails))
const recommendation=computed(()=>props.modelValue.recommendation||props.modelValue.conclusion)
const conclusion=computed(()=>props.modelValue.conclusionLabel||evaluationRecommendations.find(item=>item.value===recommendation.value)?.label||({pass:'通过',hold:'历史建议：待议',review:'历史建议：复核'} as Record<string,string>)[recommendation.value]||'未填写结论')
const tone=computed(()=>({hire:'positive',pass:'positive',reject:'negative',reserve:'pending',hold:'pending',review:'pending'} as Record<string,string>)[recommendation.value]||'neutral')
const score=computed(()=>props.modelValue.score!=null&&Number.isFinite(Number(props.modelValue.score))?Number(props.modelValue.score).toFixed(1):undefined)
const identity=computed(()=>[
  {label:'应聘人',value:details.value.candidateName},
  {label:'应聘职位',value:details.value.jobTitle},
  {label:'性别',value:details.value.gender},
  {label:'年龄',value:details.value.age},
  {label:'工作年限',value:details.value.workYears},
].filter(item=>present(item.value)))
const factors=computed(()=>evaluationFactors.filter(item=>present(details.value[item.key])))
const salary=computed(()=>evaluationSalaryText(details.value))
const evaluator=computed(()=>details.value.evaluatorName||props.modelValue.employeeName||props.modelValue.founderName)
function present(value:unknown){return value!=null&&String(value).trim()!==''}
function stamp(value:unknown){
  if(!value)return ''
  const raw=String(value).replace(' ','T'),date=new Date(/[zZ]|[+-]\d\d:\d\d$/.test(raw)?raw:raw+'Z')
  return Number.isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)
}
</script>
<template>
 <article class="interview-evaluation-report" aria-label="面试评价报告">
  <header class="report-heading">
   <div><span class="report-kicker">面试评价<span v-if="modelValue.state==='draft'"> · 草稿</span></span><h4 class="report-conclusion" :class="tone">{{conclusion}}</h4></div>
   <div class="report-score"><template v-if="score!==undefined"><strong>{{score}}</strong><span> / 10分</span></template><span v-else>未评分</span></div>
  </header>
  <dl v-if="identity.length" class="report-identity"><div v-for="item in identity" :key="item.label"><dt>{{item.label}}</dt><dd>{{item.value}}</dd></div></dl>
  <section class="report-section report-overview"><h5>综合评语</h5><p>{{modelValue.content||'未记录综合评语'}}</p></section>
  <section v-if="factors.length" class="report-section"><h5>能力与岗位匹配</h5><dl class="report-factors"><div v-for="factor in factors" :key="factor.key"><dt>{{factor.label}}</dt><dd>{{details[factor.key]}}</dd></div></dl></section>
  <section v-if="present(details.jobResponsibilities)" class="report-section"><h5>入职后岗位职责</h5><p>{{details.jobResponsibilities}}</p></section>
  <dl v-if="present(details.suggestedLevel)||salary" class="report-suggestions"><div v-if="present(details.suggestedLevel)"><dt>建议职级</dt><dd>{{details.suggestedLevel}}</dd></div><div v-if="salary"><dt>建议薪资</dt><dd>{{salary}}</dd></div></dl>
  <footer v-if="evaluator||details.evaluatorTitle||details.interviewTime||modelValue.submittedAt" class="report-footer"><span v-if="evaluator">评价人：{{evaluator}}<template v-if="details.evaluatorTitle"> · {{details.evaluatorTitle}}</template></span><span v-else-if="details.evaluatorTitle">评价人职务：{{details.evaluatorTitle}}</span><span v-if="details.interviewTime">面试时间：{{stamp(details.interviewTime)}}</span><span v-if="modelValue.submittedAt">提交时间：{{stamp(modelValue.submittedAt)}}</span></footer>
 </article>
</template>
<style scoped>
.interview-evaluation-report{min-width:0;padding:20px 0;color:var(--el-text-color-primary,#273244);font-size:14px;line-height:1.8;overflow-wrap:anywhere}.report-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--el-border-color-lighter,#edf0f5)}.report-kicker{display:block;font-size:12px;letter-spacing:.06em;color:var(--el-text-color-secondary,#7b8798)}.report-conclusion{font-size:22px;line-height:1.4;margin:5px 0 0;font-weight:600}.report-conclusion.positive{color:#237a58}.report-conclusion.negative{color:#b54747}.report-conclusion.pending{color:#9a681b}.report-conclusion.neutral{color:var(--el-color-primary,#2563eb)}.report-score{flex-shrink:0;color:var(--el-text-color-secondary,#7b8798);font-size:12px}.report-score strong{font-size:32px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;color:var(--el-text-color-primary,#273244)}.report-identity{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));gap:14px 24px;margin:20px 0}.report-identity dt,.report-suggestions dt{font-size:12px;color:var(--el-text-color-secondary,#7b8798)}.report-identity dd,.report-suggestions dd{margin:3px 0 0}.report-section{margin:22px 0 0}.report-section h5{font-size:14px;font-weight:600;margin:0 0 10px;color:var(--el-text-color-primary,#273244)}.report-section p{white-space:pre-wrap;margin:0!important;color:var(--el-text-color-regular,#475569)}.report-overview{padding:16px 18px;background:var(--el-fill-color-lighter,#f8fafc);border-radius:8px}.report-factors{margin:0}.report-factors>div{padding:14px 0;border-bottom:1px solid var(--el-border-color-lighter,#edf0f5)}.report-factors>div:first-child{padding-top:0}.report-factors>div:last-child{border-bottom:0;padding-bottom:0}.report-factors dt{font-size:13px;font-weight:500;margin-bottom:5px}.report-factors dd{margin:0;white-space:pre-wrap;color:var(--el-text-color-regular,#475569)}.report-suggestions{display:flex;flex-wrap:wrap;gap:16px 40px;margin:22px 0 0;padding-top:16px;border-top:1px solid var(--el-border-color-lighter,#edf0f5)}.report-footer{display:flex;flex-wrap:wrap;gap:4px 20px;margin-top:24px;padding-top:14px;border-top:1px solid var(--el-border-color-lighter,#edf0f5);font-size:12px;color:var(--el-text-color-secondary,#7b8798)}
</style>

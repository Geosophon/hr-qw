<script setup lang="ts">
import type { Row } from '@skzz/libs-base'
import ResumeDataEditor from '@/components/resume/ResumeDataEditor.vue'
import ResumeFilePreview from '@/components/resume/ResumeFilePreview.vue'
import ScreeningConclusion from './ScreeningConclusion.vue'
import { normalizeResumeData } from '../../../domain/resumeData'
defineProps<{records:Row[]}>()
function label(value:string){return ({completed:'已完成',confirmed:'已确认',proposed:'待确认',cancelled:'已取消',replaced:'已改期',no_show:'未参加',expired:'已过期',draft:'草稿',sent:'已发出',accepted:'已接受',declined:'已拒绝',revoked:'已撤销',pass:'通过',reject:'不通过',reserve:'储备',hold:'待议'} as Record<string,string>)[value]||value}
function stamp(value:string){return value?new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):''}
</script>
<template>
 <section v-if="records.length" class="hr-detail-section merge-history"><h3>归并投递历史</h3><p>以下投递已归档，原简历、初筛、面试和 Offer 历史保留。后续从当前主投递继续处理。</p>
  <details v-for="record in records" :key="record.id"><summary>{{record.snapshot?.profile?.name||'候选人'}} · {{record.snapshot?.job?.title||'原职位'}} · 归档投递 {{record.id}}</summary>
   <details v-if="record.snapshot?.assetId"><summary>原始简历图片</summary><div class="history-preview"><ResumeFilePreview :files="[{assetId:String(record.snapshot.assetId),fileName:'归并前的简历'}]"/></div></details>
   <ResumeDataEditor v-if="record.snapshot?.resumeData" :model-value="normalizeResumeData(record.snapshot.resumeData)" disabled/>
   <ScreeningConclusion :records="record.ai||[]"/>
   <article v-for="interview in record.interviews||[]" :key="interview.id"><strong>第 {{interview.roundNo}} 轮面试 · {{label(interview.state)}}</strong><p v-if="interview.conclusion">结论：{{label(interview.conclusion)}}<span v-if="interview.score!=null"> · 评分：{{(Number(interview.score)/10).toFixed(1)}} / 10分</span></p><p>{{interview.content}}</p></article>
   <article v-for="offer in record.offers||[]" :key="offer.id"><strong>历史 Offer {{offer.id}}</strong><p>状态：{{label(offer.state)}}</p></article>
   <details><summary>原投递处理时间线</summary><article v-for="(event,index) in record.events||[]" :key="index"><p>{{event.reason||'状态更新'}}</p><small>{{stamp(event.foundTime)}}</small></article></details>
  </details>
 </section>
</template>
<style scoped>
.merge-history>p{color:var(--el-text-color-secondary);line-height:1.7}.merge-history details{padding:12px;margin:10px 0;border:1px solid var(--el-border-color);border-radius:6px}.merge-history summary{cursor:pointer;font-weight:600}.merge-history article{padding:12px 0;border-bottom:1px solid var(--el-border-color-lighter);overflow-wrap:anywhere}.history-preview{height:60vh;margin-top:12px}
</style>

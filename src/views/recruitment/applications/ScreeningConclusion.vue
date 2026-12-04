<script setup lang="ts">
import {computed} from 'vue'
import type {Row} from '@skzz/libs-base'
const props=defineProps<{records?:Row[]}>()
// The detail endpoint returns executions newest first. Never fall back to an older success.
const latest=computed(()=>props.records?.find(record=>record.kind==='screen'))
const report=computed(()=>latest.value?.report)
// Keep the original wording; only separate existing lines, numbered points and sentences.
const paragraphs=computed(()=>typeof report.value?.summary==='string'?report.value.summary
 .replace(/\r\n?/g,'\n')
 .replace(/(?<=[。；;：:\s])(?=(?:[（(](?:\d{1,2}|[一二三四五六七八九十]{1,3})[）)]|[一二三四五六七八九十]{1,3}、|\d{1,2}[、）]|\d{1,2}\.(?!\d)))/g,'\n')
 .replace(/([；;。！？])([”’」』）]?)[ \t]*(?=\S)/g,'$1$2\n')
 .split(/\n+/).map(text=>text.trim()).filter(Boolean):[])
const states:Record<string,string>={pending:'等待初筛',running:'初筛进行中',retry_wait:'等待重试',succeeded:'初筛已完成，待人工复核',needs_review:'报告需核验',failed:'初筛未完成',blocked:'初筛待配置',unknown:'初筛结果待核查',cancelled:'初筛已取消'}
const recommendations:Record<string,string>={recommend_pass:'建议通过',recommend_review:'建议人工核验',insufficient:'信息不足'}
</script>

<template>
 <section class="screening-conclusion" aria-label="初筛结论">
  <h3>初筛结论</h3>
  <p v-if="!latest" class="screening-note">尚未发起智能体初筛，暂无初筛结论。</p>
  <template v-else>
   <p class="screening-status">最近一次初筛 · {{states[latest.state]||latest.state}}</p>
   <p v-if="latest.errorMessage">{{latest.errorMessage}}</p>
   <template v-if="report?.summary">
    <div class="screening-summary">
     <strong v-if="report.recommendation">{{recommendations[report.recommendation]||report.recommendation}}</strong>
     <span v-if="report.score!=null">参考评分：{{report.score}} / 100</span>
    </div>
    <div class="screening-text"><p v-for="(paragraph,index) in paragraphs" :key="index">{{paragraph}}</p></div>
    <template v-if="report.missing?.length"><h4>待补充信息</h4><ul><li v-for="(item,index) in report.missing" :key="index">{{item}}</li></ul></template>
    <p v-if="report.review?.valid===false">报告需核验：{{report.review.issues?.join('；')||'请核对原始报告'}}</p>
    <p class="screening-note">以上为智能体初筛参考，最终结论以人工复核为准。</p>
   </template>
   <p v-else class="screening-note">{{['pending','running','retry_wait'].includes(latest.state)?'初筛尚未完成，暂无初筛结论。':'本次暂无可用的初筛结论，请核对初筛状态及调用记录。'}}</p>
  </template>
 </section>
</template>

<style scoped>
.screening-conclusion{margin-top:20px;padding-top:16px;border-top:1px solid var(--el-border-color,#e2e8f0);font-size:14px;line-height:1.7;overflow-wrap:anywhere}
.screening-conclusion h3{margin:0 0 12px;font-size:16px}.screening-conclusion h4{margin:12px 0 4px;font-size:14px}.screening-conclusion p{margin:8px 0}.screening-conclusion ul{margin:4px 0;padding-left:20px}.screening-summary{display:flex;flex-wrap:wrap;gap:8px 20px}.screening-text{white-space:pre-wrap}.screening-note{color:var(--el-text-color-secondary,#64748b);font-size:13px}.screening-status{font-weight:500}
</style>

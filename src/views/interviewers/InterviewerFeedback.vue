<script setup lang="ts">
import type {Row} from '@skzz/libs-base'
defineProps<{feedback?:Row}>()
function stamp(value:string){return new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}
</script>
<template><section v-if="feedback?.type" class="interviewer-feedback">
  <h3>面试官反馈 · {{feedback.type==='reject'?'拒绝':'建议他人面试'}}</h3>
  <el-tag :type="feedback.resolution?'info':'warning'">{{feedback.resolution?'HR 已处理':'待 HR 处理'}}</el-tag>
  <p class="feedback-reason">{{feedback.reason}}</p>
  <p v-if="feedback.recommendedInterviewers?.length">推荐面试官：{{feedback.recommendedInterviewers.map((p:Row)=>p.name).join('、')}}</p>
  <p v-else-if="feedback.type==='recommend'">未指定推荐面试官，由 HR 安排。</p>
  <small>{{feedback.actorName}} · {{stamp(feedback.respondedAt)}}</small>
  <template v-if="feedback.resolution"><p class="feedback-reason">HR 处理意见：{{feedback.resolution.reason}}</p><small>{{feedback.resolution.actorName}} · {{stamp(feedback.resolution.handledAt)}}</small></template>
</section></template>
<style scoped>.interviewer-feedback{margin:18px 0;padding:16px;border:1px solid var(--el-border-color);border-radius:8px}.feedback-reason{white-space:pre-wrap;overflow-wrap:anywhere}.interviewer-feedback small{color:var(--el-text-color-secondary)}</style>

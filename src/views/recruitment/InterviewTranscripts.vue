<script setup lang="ts">
import type {Row} from '@skzz/libs-base'
defineProps<{records?:Row[]}>()
function stamp(value:unknown){
  if(!value)return '保存时间未知'
  const date=new Date(String(value))
  return isNaN(date.getTime())?'保存时间未知':date.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})
}
</script>
<template>
  <section class="hr-detail-section interview-transcripts">
    <h3>面试文字转写记录</h3>
    <p class="transcript-note">AI 评价时导入或粘贴的原文，按保存时间从新到旧排列。</p>
    <p v-if="!records?.length" class="transcript-note">暂无已保存的文字转写记录。导入或粘贴的文字会在提交 AI 评价时保存。</p>
    <details v-for="(record,index) in records||[]" :key="record.id" :open="index===0" class="transcript-record">
      <summary>{{record.interviewerName||'面试官'}} · {{stamp(record.foundTime)}}</summary>
      <pre>{{record.transcript}}</pre>
    </details>
  </section>
</template>
<style scoped>
.transcript-note{color:var(--el-text-color-secondary);font-size:13px;line-height:1.7}.transcript-record{margin:12px 0;border:1px solid var(--el-border-color);border-radius:8px;padding:12px 16px}.transcript-record summary{cursor:pointer;color:var(--el-color-primary);line-height:1.8}.transcript-record pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.8;margin:12px 0 0}
</style>

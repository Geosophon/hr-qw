<script setup lang="ts">
import { resumeParts, type ResumeData } from '../../domain/resumeData'
import ResumeValueView from './ResumeValueView.vue'

defineProps<{ modelValue: ResumeData }>()
</script>

<template>
  <div class="resume-document">
    <section v-for="(title, key) in resumeParts" :key="key" class="resume-document-section">
      <h4>{{ title }}</h4>
      <ResumeValueView :model-value="modelValue[key] ?? null" :path="key" />
    </section>
  </div>
</template>

<style scoped>
.resume-document{width:100%;min-width:0;color:var(--el-text-color-primary,#303133);font-size:14px;line-height:1.85}
.resume-document-section{padding:20px 0;border-bottom:1px solid var(--el-border-color-lighter,#ebeef5)}
.resume-document-section:first-child{padding-top:8px}
.resume-document-section:last-child{border-bottom:0}
.resume-document-section h4{margin:0 0 14px;font-size:15px;font-weight:600;line-height:1.6}
@media(max-width:720px){.resume-document-section{padding:16px 0}}
</style>

<script setup lang="ts">
import { computed } from 'vue'
import { fieldLabels, type ResumeValue } from '../../domain/resumeData'

const props = defineProps<{ modelValue: ResumeValue; path: string }>()
const items = computed(() => Array.isArray(props.modelValue) ? props.modelValue : null)
const entries = computed(() => props.modelValue !== null && typeof props.modelValue === 'object' && !Array.isArray(props.modelValue)
  ? Object.entries(props.modelValue) : null)
const simpleList = computed(() => items.value?.every(value => value === null || typeof value !== 'object'))
const text = computed(() => {
  const value = props.modelValue
  if (value === null || typeof value === 'string' && !value.trim()) return '未提供'
  if (typeof value === 'boolean') return value ? '是' : '否'
  return String(value)
})
function label(key: string) {
  if (key === 'name' && !props.path.startsWith('baseInfo')) {
    return props.path.startsWith('projects') ? '项目名称' : props.path.startsWith('certificates') ? '证书／成果名称' : '名称'
  }
  return fieldLabels[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2')
}
</script>

<template>
  <template v-if="items">
    <p v-if="!items.length" class="resume-reading-empty">未提供</p>
    <ul v-else-if="simpleList" class="resume-reading-list">
      <li v-for="(value, index) in items" :key="index">
        <ResumeValueView :model-value="value" :path="path + '.' + index" />
      </li>
    </ul>
    <div v-else class="resume-reading-records">
      <article v-for="(value, index) in items" :key="index" class="resume-reading-record">
        <ResumeValueView :model-value="value" :path="path + '.' + index" />
      </article>
    </div>
  </template>
  <template v-else-if="entries">
    <p v-if="!entries.length" class="resume-reading-empty">未提供</p>
    <dl v-else class="resume-reading-fields">
      <div v-for="([key, value]) in entries" :key="key" class="resume-reading-field">
        <dt>{{ label(key) }}</dt>
        <dd><ResumeValueView :model-value="value" :path="path + '.' + key" /></dd>
      </div>
    </dl>
  </template>
  <p v-else class="resume-reading-text">{{ text }}</p>
</template>

<style scoped>
.resume-reading-fields{margin:0}
.resume-reading-field{display:grid;grid-template-columns:7em minmax(0,1fr);gap:8px 16px;margin:0 0 10px}
.resume-reading-field:last-child{margin-bottom:0}
.resume-reading-field dt{color:var(--el-text-color-secondary,#909399);overflow-wrap:anywhere}
.resume-reading-field dd{margin:0;min-width:0}
.resume-reading-text,.resume-reading-empty{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.resume-reading-empty{color:var(--el-text-color-secondary,#909399)}
.resume-reading-list{margin:0;padding-left:1.3em}
.resume-reading-list li+li{margin-top:4px}
.resume-reading-record+.resume-reading-record{margin-top:18px;padding-top:18px;border-top:1px dashed var(--el-border-color-lighter,#ebeef5)}
@media(max-width:720px){.resume-reading-field{grid-template-columns:1fr;gap:2px;margin-bottom:12px}}
</style>

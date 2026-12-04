<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ records?: Array<{ kind?: string; report?: { strengths?: unknown; gaps?: unknown } }> }>()
const report = computed(() => props.records?.find(record => record.kind === 'screen')?.report)
function points(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean))].slice(0, 2) : []
}
const groups = computed(() => [
  { title: '主要得分项', items: points(report.value?.strengths) },
  { title: '主要失分项', items: points(report.value?.gaps) }
])
</script>

<template>
  <section class="screening-highlights" aria-label="初筛得失分要点">
    <div v-for="group in groups" :key="group.title">
      <h3>{{ group.title }}</h3>
      <ul v-if="group.items.length"><li v-for="item in group.items" :key="item">{{ item }}</li></ul>
      <p v-else>暂无评价</p>
    </div>
  </section>
</template>

<style scoped>
.screening-highlights{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-bottom:20px;padding:16px;border:1px solid var(--el-border-color,#e2e8f0);border-radius:8px;font-size:14px;line-height:1.6;overflow-wrap:anywhere}
.screening-highlights h3{margin:0 0 8px;font-size:14px;font-weight:600}.screening-highlights ul{margin:0;padding-left:18px}.screening-highlights li+li{margin-top:4px}.screening-highlights p{margin:0;color:var(--el-text-color-secondary,#64748b)}
@media(max-width:600px){.screening-highlights{grid-template-columns:1fr;gap:12px}}
</style>

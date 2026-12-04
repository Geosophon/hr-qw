<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
type JobOption = { value: string; label: string; categoryId?: string; categoryName?: string; archived?: boolean }
const model = defineModel<string[]>({ required: true })
const props = defineProps<{ options: JobOption[]; disabled?: boolean }>()
const category = ref('')
const categories = computed(() => [...new Map(props.options.filter(job => job.categoryId).map(job => [String(job.categoryId), { value: String(job.categoryId), label: job.categoryName || '未命名分类' }])).values()])
const visible = computed(() => props.options.filter(job => !category.value || String(job.categoryId) === category.value))
function selectVisible() {
  const ids = [...new Set([...model.value, ...visible.value.filter(job => !job.archived).map(job => job.value)])]
  if (ids.length > 1000) { ElMessage.warning('最多选择1000个职位，请缩小筛选范围'); return }
  model.value = ids
}
</script>
<template><div class="job-scope-picker"><div class="scope-tools"><el-select v-model="category" clearable filterable placeholder="按分类筛选" aria-label="筛选职位分类" :disabled="disabled"><el-option v-for="item in categories" :key="item.value" :label="item.label" :value="item.value" /></el-select><el-button :disabled="disabled || !visible.length" @click="selectVisible">添加筛选出的职位</el-button></div><el-select v-model="model" multiple filterable clearable :multiple-limit="1000" :disabled="disabled" placeholder="搜索并选择具体职位" aria-label="可面试职位"><el-option v-for="job in options" :key="job.value" :label="job.label" :value="job.value" :disabled="job.archived && !model.includes(job.value)" v-show="!category || String(job.categoryId) === category || model.includes(job.value)" /></el-select><p>仅匹配已选职位；未选择时不参与新排期。按分类添加只包含当前职位，新增职位需另行配置。</p></div></template>
<style scoped>.job-scope-picker{width:100%}.job-scope-picker>.el-select{width:100%}.scope-tools{display:flex;gap:8px;margin-bottom:8px}.scope-tools>.el-select{min-width:0;flex:1}.job-scope-picker p{margin:6px 0 0;font-size:12px;line-height:1.6;color:#64748b}@media(max-width:720px){.scope-tools{flex-wrap:wrap}}</style>

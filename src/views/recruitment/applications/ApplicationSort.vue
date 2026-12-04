<script setup lang="ts">
import { computed, ref, watch } from 'vue'
type Sort = { field: string; direction: 'asc' | 'desc' }
const props = defineProps<{
  bindingCodeEnabled?: boolean
  fieldOptions?: { value: string; label: string }[]
  sequential?: boolean
}>()
const emit = defineEmits<{ change: [sorts: Sort[]] }>()
const fields = [
  ['candidateName', '应聘人'], ['title', '投递职位'], ['state', '阶段'],
  ['screenState', '初筛状态'], ['screenScore', '初筛得分'], ['revision', '修订'], ['foundTime', '投递时间'],
  ['gender', '性别'], ['phone', '电话'], ['education', '学历'], ['school', '学校'], ['major', '专业'],
  ['experience', '工作经验'], ['targetJob', '目标岗位'], ['location', '意向地点'],
  ['salaryMin', '薪资下限'], ['salaryMax', '薪资上限'], ['sourceType', '来源'], ['bindingCode', '绑定码']
]
const visibleFields = computed(() => props.fieldOptions?.map(({ value, label }) => [value, label])
  ?? fields.filter(([field]) => field !== 'bindingCode' || props.bindingCodeEnabled))
const emptySort = (): Sort => ({ field: '', direction: 'asc' })
const sorts = ref<Sort[]>(Array.from({ length: 3 }, emptySort))
watch(() => props.bindingCodeEnabled, enabled => {
  if (!enabled && sorts.value.some(sort => sort.field === 'bindingCode')) {
    sorts.value = sorts.value.map(sort => sort.field === 'bindingCode' ? { field: '', direction: 'asc' } : sort)
    changed()
  }
})
function changed() {
  const selected = sorts.value.filter(sort => sort.field)
  if (props.sequential) sorts.value = [...selected, ...Array.from({ length: 3 - selected.length }, emptySort)]
  emit('change', selected.map(sort => ({ ...sort })))
}
function reset() {
  sorts.value = Array.from({ length: 3 }, emptySort)
  changed()
}
</script>
<template>
  <div class="application-sort" role="group" aria-label="按第一、第二、第三字段依次排序" title="按第一、第二、第三字段依次排序">
    <div v-for="(sort, index) in sorts" :key="index" class="application-sort__level">
      <el-select v-model="sort.field" clearable size="small" class="application-sort__field" :placeholder="`第${index + 1}字段`" :aria-label="`第${index + 1}排序字段`" :disabled="sequential && index > 0 && !sorts[index - 1]?.field" @change="changed">
        <el-option v-for="[field, label] in visibleFields" :key="field" :value="field" :label="label" :disabled="sorts.some((other, otherIndex) => otherIndex !== index && other.field === field)" />
      </el-select>
      <el-select v-model="sort.direction" size="small" class="application-sort__direction" :disabled="!sort.field" :aria-label="`第${index + 1}排序方向`" @change="changed">
        <el-option label="升序" value="asc" /><el-option label="降序" value="desc" />
      </el-select>
    </div>
    <el-button link type="primary" size="small" :disabled="!sorts.some(sort => sort.field)" @click="reset">重置排序</el-button>
  </div>
</template>
<style scoped>
.application-sort{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px;min-width:0;padding:7px 0}
.application-sort__level{display:flex;align-items:center;gap:4px}
.application-sort__field{width:100px}.application-sort__direction{width:58px}
@media(max-width:720px){.application-sort{justify-content:flex-start;gap:6px}.application-sort__field{width:130px}}
</style>

<script setup lang="ts">
import type { ScoreAdjustment } from './screeningScores'
const props = defineProps<{ modelValue: ScoreAdjustment; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: ScoreAdjustment] }>()
function update(patch: Partial<ScoreAdjustment>) { emit('update:modelValue', { ...props.modelValue, ...patch }) }
</script>
<template>
  <div class="score-adjustment-fields">
    <el-checkbox :model-value="modelValue.enabled" :disabled="disabled" @update:model-value="update({enabled: !!$event})">人工调整得分</el-checkbox>
    <template v-if="modelValue.enabled">
      <label class="score-field"><span>调整后得分（百分制）</span><el-input-number :model-value="modelValue.score" :min="0" :max="100" :precision="1" :step="1" :disabled="disabled" aria-label="调整后得分" @update:model-value="update({score:$event})" /></label>
      <label class="score-field"><span>改分理由（必填，仅内部可见）</span><el-input :model-value="modelValue.reason" type="textarea" :rows="3" :maxlength="2000" show-word-limit :disabled="disabled" placeholder="请填写改分依据，例如简历中遗漏的相关项目经验" aria-label="改分理由" @update:model-value="update({reason:$event})" /></label>
    </template>
  </div>
</template>
<style scoped>
.score-adjustment-fields{display:grid;gap:12px;margin:12px 0}.score-field{display:grid;gap:6px;font-size:14px;line-height:1.6}.score-field :deep(.el-input-number){max-width:100%;width:180px}
</style>

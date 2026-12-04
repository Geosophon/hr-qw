<script setup lang="ts">
import { ref } from 'vue'
const included = defineModel<number[]>('included', { default: () => [] })
const excluded = defineModel<number[]>('excluded', { default: () => [] })
const round = ref(4)
const extra = ref<number[]>([])
function label(value: number) { return ({ 1: '初面', 2: '二面', 3: '三面' } as Record<number, string>)[value] || `第${value}轮面试` }
function options() { return [...new Set([1, 2, 3, ...extra.value, ...(included.value || []), ...(excluded.value || [])])].sort((a, b) => a - b) }
function add() { if (round.value >= 1 && round.value <= 10000 && Number.isInteger(round.value)) extra.value = [...new Set([...extra.value, round.value])] }
</script>
<template>
  <section class="interview-rounds" aria-label="面试轮次">
    <h3>面试轮次</h3>
    <p>默认留空表示不限轮次。填写参加轮次后仅参加所选轮次；排除轮次不参与排期。</p>
    <el-form label-position="top">
      <div class="round-selects">
        <el-form-item label="参加轮次"><el-select v-model="included" multiple clearable placeholder="不限轮次" aria-label="参加轮次"><el-option v-for="value in options()" :key="value" :value="value" :label="label(value)" :disabled="(excluded || []).includes(value)"/></el-select></el-form-item>
        <el-form-item label="排除轮次"><el-select v-model="excluded" multiple clearable placeholder="不排除任何轮次" aria-label="排除轮次"><el-option v-for="value in options()" :key="value" :value="value" :label="label(value)" :disabled="(included || []).includes(value)"/></el-select></el-form-item>
      </div>
      <div class="round-add"><span>其他轮次</span><el-input-number v-model="round" :min="1" :max="10000" :precision="0" :step="1" step-strictly aria-label="其他面试轮次"/><el-button @click="add">添加到可选轮次</el-button></div>
    </el-form>
  </section>
</template>
<style scoped>
.interview-rounds{margin:20px 0}.interview-rounds h3{font-size:16px}.interview-rounds p{font-size:13px;color:var(--el-text-color-secondary);line-height:1.8}.round-selects{display:grid;grid-template-columns:1fr 1fr;gap:24px}.round-selects .el-select{width:100%}.round-add{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:13px}@media(max-width:720px){.round-selects{grid-template-columns:1fr;gap:0}}
</style>

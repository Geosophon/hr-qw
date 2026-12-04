<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useDataService, type Row } from '@skzz/libs-base'
import { ElMessageBox } from 'element-plus'
import { evolutionStates, useScreeningEvolution } from './useScreeningEvolution'
const props = defineProps<{ agent: Row }>()
const vm = reactive(useScreeningEvolution(() => props.agent, useDataService('agentList')))
const targetVersion = ref('')
const roles: Record<string, string> = { training: '归因案例', low: '低分通过', high: '高分通过', negative: '面试不通过', outside: '其它岗位对照' }
const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const fields = [
  { key: 'screenThreshold', label: '初筛低于', min: 1, max: 100 },
  { key: 'interviewThreshold', label: '面试达到（百分制）', min: 1, max: 100 },
  { key: 'minSupport', label: '同方向支持人数', min: 3, max: 40 },
  { key: 'sampleLimit', label: '每批分析人数上限', min: 3, max: 40 },
  { key: 'callBudget', label: '每批模型请求上限', min: 1, max: 2000 }
]
async function restore() {
  if (!targetVersion.value.trim()) return
  try {
    const { value } = await ElMessageBox.prompt('填写恢复原因，系统将在夜间校验并发布所选历史版本。', '恢复初筛版本',
      { inputType: 'textarea', inputValidator: value => !!value?.trim() || '请填写原因' })
    await vm.restore(targetVersion.value.trim(), value)
  } catch (e) { if (e !== 'cancel' && e !== 'close') vm.error = e instanceof Error ? e.message : '恢复申请未完成' }
}
onMounted(() => vm.load(true))
</script>
<template>
  <section class="evolution" aria-label="初筛每周自进化">
    <p>每周对照初筛原始分和正式面试反馈，分析低估原因，回测通过后自动发布新规则。所有时间均为北京时间。</p>
    <el-alert v-if="vm.error" :title="vm.error" type="error" :closable="false" />
    <el-alert v-if="vm.detail.schemaReady === false" title="初筛自进化数据库升级待完成" type="info" :closable="false" />
    <el-alert v-else-if="vm.detail.deploymentEnabled === false" title="初筛自进化服务待启用，可先查看和保存配置" type="info" :closable="false" />
    <el-form v-if="vm.detail.config" label-position="top" :disabled="vm.busy || !vm.detail.schemaReady" class="evolution-form">
      <el-form-item label="每周复盘"><el-switch v-model="vm.form.enabled" /></el-form-item>
      <el-form-item label="回测通过后自动发布"><el-switch v-model="vm.form.autoPublish" /></el-form-item>
      <el-form-item label="每周执行日"><el-select v-model="vm.form.weekday"><el-option v-for="(day, index) in weekdays" :key="day" :label="`周${day}`" :value="index + 1" /></el-select></el-form-item>
      <el-form-item label="执行时刻（整点）"><el-input-number v-model="vm.form.hour" :min="0" :max="5" /></el-form-item>
      <el-form-item label="夜间窗口开始（整点）"><el-input-number v-model="vm.form.windowStart" :min="0" :max="5" /></el-form-item>
      <el-form-item label="夜间窗口结束（整点）"><el-input-number v-model="vm.form.windowEnd" :min="1" :max="6" /></el-form-item>
      <el-form-item v-for="field in fields" :key="field.key" :label="field.label"><el-input-number v-model="vm.form[field.key]" :min="field.min" :max="field.max" /></el-form-item>
    </el-form>
    <p>面试80分等同于十分制8分。白天发起的任务进入夜间队列，补跑也按夜间窗口执行。</p>
    <div class="evolution-actions" :inert="vm.busy">
      <zz-button menu-id="agentList" :btn="{ buttonId: 'evolutionSave', label: '保存复盘配置' }" :handler="vm.save" />
      <zz-button menu-id="agentList" :btn="{ buttonId: 'evolutionTrigger', label: '排队复盘' }" :handler="vm.trigger" />
      <el-button @click="vm.load()">刷新进度</el-button>
    </div>
    <p>下次执行 {{ vm.time(vm.detail.nextDueAt) }}</p>
    <h3>复盘历史</h3>
    <p v-if="!vm.runs.datas?.length">暂无复盘记录</p>
    <article v-for="run in vm.runs.datas" :key="run.id" class="evolution-run">
      <strong>{{ vm.time(run.foundTime) }} · {{ evolutionStates[run.state] || run.state }}</strong>
      <p>已用 {{ run.callsUsed }} 次模型请求 · {{ run.errorMessage || '等待执行结果' }}</p>
      <zz-button menu-id="agentList" :btn="{ buttonId: 'evolutionRunDetail', label: '查看复盘' }" :handler="() => vm.show(run)" />
    </article>
    <div v-if="Number(vm.runs.total) > 20" class="evolution-actions"><el-button :disabled="vm.page === 1" @click="vm.page--; vm.load()">上一页</el-button><span>第{{ vm.page }}页</span><el-button :disabled="vm.page * 20 >= Number(vm.runs.total)" @click="vm.page++; vm.load()">下一页</el-button></div>
    <section v-if="vm.selected" class="evolution-detail">
      <h3>本期复盘详情</h3>
      <p>{{ evolutionStates[vm.selected.state] || vm.selected.state }} · {{ vm.selected.errorMessage }}</p>
      <article v-for="finding in vm.selected.report?.findings || []" :key="finding.caseId">
        <h4>案例 {{ finding.caseId }}</h4><p>{{ finding.reason }}</p><blockquote v-for="(evidence, index) in finding.evidence" :key="index">{{ evidence.quote }}</blockquote>
      </article>
      <article v-for="(rule, index) in vm.selected.report?.rules || []" :key="index"><h4>拟采用规则</h4><p>{{ rule.text }}</p><p>支持案例 {{ rule.supportCaseIds.join('、') }}</p></article>
      <details><summary>本期案例与回测</summary>
        <article v-for="sample in vm.selected.cases || []" :key="sample.id"><strong>{{ roles[sample.role] }} · {{ sample.snapshot.input?.job?.title }}</strong><p>初筛 {{ sample.snapshot.screenScore }} / 100，面试 {{ sample.snapshot.interviewScore }} / 100</p><p>{{ sample.snapshot.screenReport?.summary }}</p><p>{{ sample.snapshot.interview?.content }}</p></article>
        <article v-for="model in vm.selected.result?.models || []" :key="model.modelId"><strong>{{ model.valid ? '回测通过' : '回测未通过' }}</strong><p v-for="issue in model.issues || []" :key="issue">{{ issue }}</p><p v-for="item in model.details || []" :key="item.caseId">案例{{ item.caseId }} · {{ roles[item.role] }} · 原版{{ item.before }}分 → 修订版{{ item.after }}分</p></article>
      </details>
      <details><summary>已搜集案例（含待核查资料）</summary><article v-for="sample in vm.selected.pool || []" :key="sample.id"><p>投递{{ sample.applicationRecordId }} · 初筛{{ sample.snapshot.screenScore ?? '待核实' }}分 · 面试{{ sample.snapshot.interviewScore ?? '待核实' }}分</p><p>{{ sample.snapshot.issues?.join('，') || '资料关联完整' }}</p></article><div class="evolution-actions"><el-button :disabled="vm.poolPage === 1" @click="vm.show(vm.selected!, vm.poolPage - 1)">上一页</el-button><el-button :disabled="vm.poolPage * 20 >= Number(vm.selected.poolTotal)" @click="vm.show(vm.selected!, vm.poolPage + 1)">下一页</el-button></div></details>
      <details><summary>提示词版本对照</summary><h4>原版</h4><pre>{{ vm.selected.baselinePrompt }}</pre><h4>修订版</h4><pre>{{ vm.selected.candidatePrompt || '本期尚无候选修订' }}</pre></details>
    </section>
    <h3>恢复历史版本</h3><p>从智能体版本历史选择版本ID，校验后形成新的发布记录。</p>
    <div class="evolution-actions"><el-input v-model="targetVersion" placeholder="历史版本ID" aria-label="历史版本ID" /><zz-button menu-id="agentList" :btn="{ buttonId: 'evolutionRestore', label: '排队恢复版本' }" :handler="restore" /></div>
  </section>
</template>
<style scoped>
.evolution{font-size:14px;line-height:1.7;overflow-wrap:anywhere}.evolution-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 20px}.evolution-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0}.evolution-actions .el-input{max-width:280px}.evolution-run,.evolution-detail article{border-bottom:1px solid var(--el-border-color-lighter);padding:12px 0}.evolution blockquote{border-left:3px solid var(--el-border-color);padding-left:12px;margin:8px 0;color:var(--el-text-color-secondary)}.evolution pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:12px}.evolution details{margin:18px 0}.evolution h3{margin-top:24px}@media(max-width:720px){.evolution-form{grid-template-columns:1fr}}
</style>

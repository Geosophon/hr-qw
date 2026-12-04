<script setup lang="ts">
import { ref, watch } from 'vue'
import { useDataService, type Row } from '@skzz/libs-base'
import { ElMessage } from 'element-plus'
import ScoreAdjustmentFields from './ScoreAdjustmentFields.vue'
import { emptyAdjustment, adjustmentError, adjustmentInput } from './screeningScores'
const props = defineProps<{ record: Row; menu: string }>()
const emit = defineEmits<{ changed: [] }>()
const service = useDataService(props.menu)
const editing = ref(false), busy = ref(false), form = ref(emptyAdjustment())
watch(() => [props.record.id, props.record.revision], () => { editing.value = false; form.value = emptyAdjustment() })
function edit() { form.value = { enabled: true, score: props.record.screeningScore?.finalScore == null ? undefined : Number(props.record.screeningScore.finalScore), reason: '' }; editing.value = true }
async function save() {
  if (busy.value || !props.record.screeningScore?.canAdjust) return
  const issue = adjustmentError(form.value, props.record.screeningScore.finalScore)
  if (!form.value.enabled || issue) { ElMessage.error(issue || '请勾选人工调整得分'); return }
  busy.value = true
  try {
    await service.button('audit').exec({ 'recruitment.screen': { id: props.record.id, expectedRevision: props.record.revision, action: 'adjustScore', ...adjustmentInput(form.value) } })
    editing.value = false; ElMessage.success('评分已调整'); emit('changed')
  } catch (e: unknown) { ElMessage.error(e instanceof Error ? e.message : '改分失败，请刷新详情后重试') }
  finally { busy.value = false }
}
function stamp(value: unknown) {
  if (!value) return '—'
  const raw = String(value).replace(' ', 'T'), date = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(raw) ? raw : raw + 'Z')
  return isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
</script>
<template>
  <section class="screening-score-panel" aria-label="初筛评分与改分记录">
    <h3>初筛评分</h3>
    <div class="score-overview"><span>初筛分：{{record.screeningScore?.initialScore??'—'}}</span><strong>最终得分：{{record.screeningScore?.finalScore??'—'}}</strong><span>满分100分</span></div>
    <p v-if="record.screeningScore?.lockedReason" class="score-note">{{record.screeningScore.lockedReason}}</p>
    <zz-button v-if="record.screeningScore?.canAdjust&&!editing" :btn="{buttonId:'audit',label:'调整评分'}" :handler="edit" />
    <template v-if="editing">
      <ScoreAdjustmentFields v-model="form" :disabled="busy" />
      <div class="score-actions"><el-button :disabled="busy" @click="editing=false">取消</el-button><el-button type="primary" :loading="busy" @click="save">保存改分</el-button></div>
    </template>
    <h4>改分记录</h4>
    <p v-if="!record.screeningScore?.history?.length" class="score-note">暂无改分记录</p>
    <article v-for="event in [...(record.screeningScore?.history||[])].reverse()" :key="event.id" class="score-history">
      <strong>{{event.payload?.previousScore??'未评分'}} → {{event.payload?.score}} 分</strong>
      <p class="score-reason">{{event.reason}}</p><small>{{event.founderName}} · {{stamp(event.foundTime)}}</small>
      <p class="score-note">当次初筛分：{{event.payload?.initialScore??'未评分'}}</p>
    </article>
  </section>
</template>
<style scoped>
.screening-score-panel{font-size:14px;line-height:1.7;overflow-wrap:anywhere}.screening-score-panel h3{margin:0 0 12px;font-size:16px}.screening-score-panel h4{margin:16px 0 8px}.score-overview,.score-actions{display:flex;gap:12px 24px;flex-wrap:wrap;align-items:center}.score-note,.score-history small{color:var(--el-text-color-secondary);font-size:13px}.score-history{padding:12px 0;border-top:1px solid var(--el-border-color-lighter)}.score-history p{margin:6px 0}.score-reason{white-space:pre-wrap}
</style>

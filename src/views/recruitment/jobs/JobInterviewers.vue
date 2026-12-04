<script setup lang="ts">
import { ref, watch } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import { ElMessage } from 'element-plus'
const open = defineModel<boolean>({ required: true })
const props = defineProps<{ jobId?: string }>()
const emit = defineEmits<{ saved: [] }>()
const service = useDataService('jobList'), form = ref<Row>({}), busy = ref(false), error = ref('')
function value(response: unknown, key: string): Row { const result: any = dataset(response as any, key); return result?.data ?? result ?? {} }
function rounds(option: Row) { return `${option.includedRounds?.length ? '参加第' + option.includedRounds.join('、') + '轮' : '不限轮次'}${option.excludedRounds?.length ? '；排除第' + option.excludedRounds.join('、') + '轮' : ''}${option.disabled ? ' · 已停用或无确认权限' : ''}` }
let generation = 0
watch(() => [open.value, props.jobId], async () => {
  const current = ++generation
  if (!open.value || !props.jobId) { busy.value = false; return }
  busy.value = true; error.value = ''; form.value = {}
  try { const result = value(await service.button('configureInterviewers').query({ 'job.interviewers': { id: props.jobId } }), 'job.interviewers'); if (current === generation) form.value = result }
  catch (failure: any) { if (current === generation) error.value = failure?.message || '面试官配置读取失败，请关闭后重试' }
  finally { if (current === generation) busy.value = false }
})
async function save() {
  if (busy.value || !form.value.id) return
  busy.value = true
  try {
    await service.button('configureInterviewers').exec({ 'job.saveInterviewers': { id: form.value.id, expectedInterviewerRevision: form.value.interviewerRevision, interviewerIds: form.value.interviewerIds } })
    ElMessage.success('面试官配置已保存'); open.value = false; emit('saved')
  } catch (failure: any) { ElMessage.error(failure?.message || '面试官配置未保存') }
  finally { busy.value = false }
}
</script>
<template><el-dialog v-model="open" :title="(form.title || '职位') + ' · 配置面试官'" class="hr-content-dialog" width="min(720px,96vw)" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" destroy-on-close><div v-loading="busy"><el-alert v-if="error" :title="error" type="error" :closable="false"/><template v-if="form.id"><p>名单独立保存，撤销或重新发布职位后仍保留；调整仅影响后续新匹配，已有任务和安排继续保留。</p><el-form label-position="top"><el-form-item label="面试官"><el-select v-model="form.interviewerIds" multiple filterable clearable :multiple-limit="1000" :disabled="busy" placeholder="输入姓名搜索，可选择多人" style="width:100%" aria-label="职位面试官"><el-option v-for="option in form.options" :key="option.value" :value="option.value" :label="option.label" :disabled="option.disabled && !form.interviewerIds.includes(option.value)"><span>{{ option.label }}</span><small style="margin-left:12px;color:#64748b">{{ rounds(option) }}</small></el-option></el-select></el-form-item></el-form><el-empty v-if="!form.options?.length" description="暂无面试官，请先配置员工面试确认权限"/><p v-if="!form.interviewerIds.length">该职位尚未配置面试官，暂不参与人工面试匹配。</p></template></div><template #footer><el-button :disabled="busy" @click="open=false">取消</el-button><zz-button :btn="{buttonId:'configureInterviewers',label:'保存配置'}" :disabled="busy || !form.id" :handler="save" /></template></el-dialog></template>

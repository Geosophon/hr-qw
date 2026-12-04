<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { dataset, useDataService, type Row } from '@skzz/libs-base'

const props = defineProps<{ record: Row }>()
const emit = defineEmits<{ close: [] }>()
const service = useDataService('appointmentList')
const preview = ref<{ stage: string; text: string; token: string; recipients: { name: string }[] }>()
const text = ref('')
const loading = ref(true)
const sending = ref(false)
const error = ref('')
const input = { id: String(props.record.id), kind: props.record.recordKind || 'appointment' }
const requestKey = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')

onMounted(async () => {
  try {
    const response = await service.button('remind').query({ 'appointmentReminder.preview': input }, { skipErrorMessage: true })
    const result = dataset(response, 'appointmentReminder.preview') as Row
    preview.value = result.data ?? result
    text.value = preview.value!.text
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '无法读取当前催办环节'
  } finally {
    loading.value = false
  }
})

async function send() {
  if (!preview.value || !text.value.trim() || sending.value) return
  sending.value = true
  error.value = ''
  try {
    const response = await service.button('remind').exec({
      'appointmentReminder.send': { ...input, token: preview.value.token, text: text.value.trim(), requestKey },
    }, { skipErrorMessage: true })
    const result = dataset(response, 'appointmentReminder.send') as Row
    ElMessage.success(`已提交催办，涉及 ${(result.data ?? result).recipientCount} 位办理人`)
    emit('close')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '催办提交失败，请重试'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <el-dialog :model-value="true" title="面试安排催办" width="min(520px, 96vw)" class="hr-content-dialog"
    append-to-body :close-on-click-modal="false" :close-on-press-escape="!sending" :show-close="!sending"
    @close="emit('close')">
    <el-alert v-if="error" :title="error" role="alert" type="error" :closable="false" />
    <p v-if="loading" role="status">正在读取当前环节…</p>
    <el-form v-if="preview" label-position="top" :disabled="sending">
      <el-form-item label="当前环节">{{ preview.stage }}</el-form-item>
      <el-form-item label="办理人">{{ preview.recipients.map(person => person.name).join('、') }}</el-form-item>
      <el-form-item label="催办事项" required>
        <el-input v-model="text" aria-label="催办事项" type="textarea" :rows="4" maxlength="240" show-word-limit />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button :disabled="sending" @click="emit('close')">取消</el-button>
      <el-button type="primary" :loading="sending" :disabled="!preview || !text.trim()" @click="send">发送催办</el-button>
    </template>
  </el-dialog>
</template>

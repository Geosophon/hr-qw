<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { clearLoginSession, ssoDataset } from '@/service/wecom-login'
const password = ref('')
const confirmation = ref('')
const error = ref('')
const busy = ref(false)
const router = useRouter()
async function submit() {
  if (busy.value) return
  if (!password.value || password.value !== confirmation.value) { error.value = '请输入新密码，并确保两次输入一致'; return }
  busy.value = true
  error.value = ''
  try {
    await ssoDataset('modify', 'user.modifyPassword', { oldPassword: '', password: password.value, rePassword: confirmation.value })
    clearLoginSession()
    await router.replace('/login')
  } catch (cause) { error.value = cause instanceof Error ? cause.message : '修改密码失败，请重试' }
  finally { busy.value = false; password.value = ''; confirmation.value = '' }
}
</script>
<template>
  <main class="login-page"><section class="login-panel">
    <h1>修改初始密码</h1><p>首次登录请先设置新密码，完成后重新登录。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-form label-position="top" @submit.prevent="submit">
      <el-form-item label="新密码"><el-input v-model="password" type="password" autocomplete="new-password" show-password /></el-form-item>
      <el-form-item label="确认新密码"><el-input v-model="confirmation" type="password" autocomplete="new-password" show-password /></el-form-item>
      <el-button native-type="submit" type="primary" :loading="busy">保存并重新登录</el-button>
    </el-form>
  </section></main>
</template>

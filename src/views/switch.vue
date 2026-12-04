<script setup lang="ts">
import { useSsoService } from '@skzz/libs-base'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { HR_APPLICATION_ID, HR_TENANT_ID, resolveHrContext } from '@/service/hr-context'

const router = useRouter()
const title = import.meta.env.VITE_APP_TITLE
const loading = ref(false)
const error = ref('')

async function enter() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const sso = useSsoService()
    resolveHrContext(await sso.listApplicationsWithTenants())
    await sso.switchContext(HR_TENANT_ID, HR_APPLICATION_ID)
    await router.replace('/')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '进入 HR 失败，请重试。'
  } finally {
    loading.value = false
  }
}

onMounted(enter)
</script>

<template>
  <main class="switch-page">
    <section class="tenant-switch-panel" :aria-busy="loading">
      <h1>进入{{ title }}</h1>
      <p v-if="loading" role="status">正在进入 HR…</p>
      <template v-if="error">
        <p class="switch-error" role="alert">{{ error }}</p>
        <el-button type="primary" :loading="loading" @click="enter">重试</el-button>
      </template>
    </section>
  </main>
</template>

<style scoped>
.switch-error { color:#dc2626; font-size:14px; }
</style>

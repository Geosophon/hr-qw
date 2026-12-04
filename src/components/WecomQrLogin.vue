<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { forgetAttempt, prepareWecomQrLogin } from '@/service/wecom-login'
import { wecomQrCallback } from '@/service/login-policy'

const props = defineProps<{ target: string }>()
const emit = defineEmits<{ authorized: [callback: { state: string; code: string; error: string }] }>()
const frame = ref<HTMLIFrameElement>()
const prepared = ref<Awaited<ReturnType<typeof prepareWecomQrLogin>>>()
const loading = ref(false)
const loaded = ref(false)
const error = ref('')
const expired = ref(false)
let generation = 0
let handedOff = false
let expiryTimer: ReturnType<typeof setTimeout> | undefined
let loadTimer: ReturnType<typeof setTimeout> | undefined

function clearTimers() { clearTimeout(expiryTimer); clearTimeout(loadTimer) }

async function refresh() {
  const current = ++generation
  clearTimers()
  if (prepared.value) forgetAttempt(prepared.value.state)
  prepared.value = undefined
  loading.value = true
  loaded.value = false
  expired.value = false
  error.value = ''
  try {
    const result = await prepareWecomQrLogin(props.target)
    if (current !== generation) { forgetAttempt(result.state); return }
    prepared.value = result
    loadTimer = setTimeout(() => { if (!loaded.value) error.value = '二维码加载超时，请刷新重试' }, 15000)
    expiryTimer = setTimeout(() => {
      expired.value = true
      forgetAttempt(result.state)
    }, Math.max(0, result.expiresAt - Date.now()))
  } catch (cause) {
    if (current === generation) error.value = cause instanceof Error ? cause.message : '二维码加载失败，请重试'
  } finally { if (current === generation) loading.value = false }
}

function frameLoaded() {
  loaded.value = true
  clearTimeout(loadTimer)
  // 与企业微信官方 WwLogin 的内嵌登录握手一致。
  frame.value?.contentWindow?.postMessage('ask_usePostMessage', 'https://open.work.weixin.qq.com')
}

function authorized(event: MessageEvent) {
  const attempt = prepared.value
  if (!attempt || !loaded.value || expired.value || handedOff || Date.now() >= attempt.expiresAt) return
  if (event.origin !== 'https://open.work.weixin.qq.com' || event.source !== frame.value?.contentWindow) return
  const callback = wecomQrCallback(event.data, attempt.callback, attempt.state)
  if (!callback) return
  handedOff = true
  clearTimers()
  emit('authorized', callback)
}

onMounted(() => { window.addEventListener('message', authorized); void refresh() })
onBeforeUnmount(() => {
  generation++
  clearTimers()
  window.removeEventListener('message', authorized)
  if (prepared.value && !handedOff) forgetAttempt(prepared.value.state)
})
</script>

<template>
  <div class="wecom-qr-login">
    <h2>企业微信扫码登录</h2>
    <p class="qr-description">打开企业微信，使用「扫一扫」登录</p>
    <div class="qr-frame" :aria-busy="loading || (!!prepared && !loaded)">
      <iframe v-if="prepared && !expired && !error" ref="frame" :src="prepared.frameUrl" title="企业微信登录二维码" scrolling="no" referrerpolicy="no-referrer" @load="frameLoaded" @error="error = '二维码加载失败，请刷新重试'" />
      <div v-if="loading || (!loaded && !error && !expired)" class="qr-overlay" role="status"><span class="qr-spinner" />正在加载二维码…</div>
      <div v-if="error || expired" class="qr-overlay qr-feedback" role="status">
        <strong>{{ expired ? '二维码已过期' : '二维码暂不可用' }}</strong>
        <p>{{ expired ? '请刷新后重新扫码' : error }}</p>
        <el-button type="primary" plain :icon="Refresh" @click="refresh">刷新二维码</el-button>
      </div>
    </div>
    <el-button v-if="prepared && !error && !expired" text :icon="Refresh" @click="refresh">刷新二维码</el-button>
    <p class="qr-security">使用企业身份安全登录</p>
  </div>
</template>

<style scoped>
.wecom-qr-login { text-align: center; }
h2 { margin: 0 0 8px; color: var(--wecom-ink); font-size: 19px; font-weight: 600; }
.qr-description { margin: 0 0 12px; color: var(--wecom-ink-2); font-size: 13px; line-height: 1.6; }
.qr-frame { position: relative; width: 300px; max-width: 100%; height: 360px; margin: 0 auto; }
iframe { position: absolute; left: 50%; display: block; width: 300px; height: 400px; border: 0; transform: translateX(-50%) scale(.9); transform-origin: top center; }
.qr-overlay { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 20px; background: white; color: var(--wecom-ink-2); font-size: 13px; }
.qr-feedback strong { color: var(--wecom-ink); font-size: 16px; font-weight: 600; }
.qr-feedback p { margin: 0 0 4px; line-height: 1.8; overflow-wrap: anywhere; }
.qr-spinner { width: 26px; height: 26px; border: 3px solid var(--wecom-primary-soft); border-top-color: var(--wecom-primary); border-radius: 50%; animation: qr-spin .8s linear infinite; }
.qr-security { margin: 8px 0 0; color: var(--wecom-ink-3); font-size: 12px; }
@keyframes qr-spin { to { transform: rotate(360deg); } }
@media (max-width: 360px) {
  .qr-frame { height: 328px; }
  iframe { transform: translateX(-50%) scale(.82); transform-origin: top center; }
}
@media (prefers-reduced-motion: reduce) { .qr-spinner { animation: none; } }
</style>

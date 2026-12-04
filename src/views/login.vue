<script setup lang="ts">
import { useCaptchaService, useSessionStore } from '@skzz/libs-base'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Monitor } from '@element-plus/icons-vue'
import WecomQrLogin from '@/components/WecomQrLogin.vue'
import { beginWecomLogin, bindWecomLogin, clearLoginSession, currentLoginMode, enterHrContext, finishWecomLogin, forgetAttempt, loginAttempt, LoginError, passwordLogin } from '@/service/wecom-login'
import { oauthParameters, safeLoginTarget } from '@/service/login-policy'

const route = useRoute()
const router = useRouter()
const appTitle = import.meta.env.VITE_APP_TITLE
const mode = currentLoginMode()
const loginView = ref<'password' | 'qr'>(mode === 'qr' ? 'qr' : 'password')
const loading = ref(false)
const error = ref('')
const status = ref('正在检查登录状态…')
const captcha = ref('')
const binding = ref<{ state: string; accountId: string | number }>()
const form = reactive({ username: '', password: '', captcha: '', captchaId: '' })
const showPassword = computed(() => (mode !== 'wecom' && loginView.value === 'password') || !!binding.value)
const target = ref(safeLoginTarget(route.query.redirect))
let captchaRequest = 0

async function loadCaptcha() {
  const request = ++captchaRequest
  try {
    const result = await useCaptchaService().gen()
    if (request !== captchaRequest || !showPassword.value) return
    captcha.value = result?.captcha ?? ''
    form.captchaId = result?.captchaId ?? ''
  } catch { if (request === captchaRequest && showPassword.value) error.value = '验证码加载失败，请点击刷新' }
}

async function enter() {
  const passwordPage = await enterHrContext()
  await router.replace(passwordPage || target.value)
}

async function login() {
  if (loading.value || !showPassword.value) return
  loading.value = true
  error.value = ''
  try {
    await passwordLogin({ ...form })
    if (binding.value) {
      await bindWecomLogin(binding.value.accountId, binding.value.state)
      forgetAttempt(binding.value.state)
      binding.value = undefined
    }
    await enter()
    form.password = ''
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '登录失败，请重试'
  } finally {
    form.captcha = ''
    loading.value = false
    if (showPassword.value) await loadCaptcha()
  }
}

async function start(suppliedCallback?: ReturnType<typeof oauthParameters>) {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const callback = suppliedCallback || oauthParameters(location.href)
    if (callback.error) throw new LoginError('企微授权未完成，请重新授权', 400)
    if (callback.state) {
      const attempt = loginAttempt(callback.state)
      target.value = attempt.target
      // 地址仅保留 state 以恢复 NEED_BIND，一次性 code 不进入日志。
      const cleaned = new URL(location.href)
      cleaned.search = ''
      cleaned.hash = `/login/wecom?state=${encodeURIComponent(callback.state)}`
      history.replaceState(history.state, '', cleaned)
      status.value = '正在验证企业微信身份…'
      const result = await finishWecomLogin(callback.state, callback.code)
      if (result.status === 'SUCCESS' && result.session?.sessionId) {
        forgetAttempt(callback.state)
        await enter()
      } else if (result.status === 'NEED_BIND' && result.account?.id) {
        binding.value = { state: callback.state, accountId: result.account.id }
        status.value = '请登录已有平台账号并确认绑定企业微信'
        await loadCaptcha()
      } else if (result.status !== 'NEED_AUTH') {
        throw new LoginError(result.message || '企微登录未完成，请重新授权')
      }
      return
    }
    if (useSessionStore().getSessionId) {
      try { await enter(); return }
      catch (cause) {
        if (!(cause instanceof LoginError) || cause.code !== 401) throw cause
        clearLoginSession()
      }
    }
    if (mode === 'wecom') {
      status.value = '正在前往企业微信授权…'
      await beginWecomLogin(target.value)
    } else {
      status.value = '使用企业平台账号登录'
      if (showPassword.value) await loadCaptcha()
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '登录服务暂不可用，请重试'
  } finally { loading.value = false }
}

async function switchLogin() {
  if (loading.value || binding.value) return
  captchaRequest++
  try {
    const callback = oauthParameters(location.href)
    if (callback.state) forgetAttempt(callback.state)
  } catch { /* 参数冲突时切换到全新的登录请求。 */ }
  resetCallbackAddress()
  loginView.value = loginView.value === 'password' ? 'qr' : 'password'
  error.value = ''
  form.password = ''
  form.captcha = ''
  if (showPassword.value) await loadCaptcha()
}

async function reauthorize() {
  if (binding.value) forgetAttempt(binding.value.state)
  binding.value = undefined
  // 显式重新授权必须丢弃旧会话，否则损坏的服务端缓存会让重试反复失败。
  clearLoginSession()
  resetCallbackAddress()
  await start()
}

function resetCallbackAddress() {
  const url = new URL(location.href)
  url.search = ''
  url.hash = `/login?redirect=${encodeURIComponent(target.value)}`
  history.replaceState(history.state, '', url)
}

onMounted(async () => {
  if (route.query.authError) {
    error.value = String(route.query.authError)
    if (showPassword.value) await loadCaptcha()
    return
  }
  await start()
})
</script>

<template>
  <main class="login-page">
    <section class="login-panel" :class="{ 'is-qr': mode !== 'wecom' && !showPassword }">
      <el-tooltip v-if="mode !== 'wecom' && !binding" :content="showPassword ? '切换到企业微信扫码登录' : '切换到账号密码登录'" placement="left">
        <button class="login-mode-toggle" type="button" :aria-label="showPassword ? '切换到企业微信扫码登录' : '切换到账号密码登录'" :disabled="loading" @click="switchLogin">
          <svg v-if="showPassword" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3z" /><path d="M12 3v3m0 3v3H3m3 0v3m6 0v6m3-9h6m-6 3h3v6m3-6v6m-9-9h-1" class="qr-icon-lines" /></svg>
          <el-icon v-else><Monitor /></el-icon>
        </button>
      </el-tooltip>
      <div class="login-brand">
        <span class="brand-mark">H</span><strong>{{ appTitle }}</strong>
        <span>{{ binding ? '登录并绑定企业微信' : '企微管理端 · 欢迎登录' }}</span>
      </div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon class="login-message" />
      <el-form v-if="showPassword" label-position="top" @submit.prevent="login">
        <el-form-item label="账号"><el-input v-model="form.username" autocomplete="username" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="form.password" type="password" autocomplete="current-password" show-password /></el-form-item>
        <el-form-item label="验证码">
          <div class="captcha-row">
            <el-input v-model="form.captcha" @keyup.enter="login" />
            <button class="captcha-image" type="button" @click="loadCaptcha">
              <img v-if="captcha" :src="captcha" alt="验证码" /><span v-else>刷新</span>
            </button>
          </div>
        </el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading">{{ binding ? '登录并绑定' : '登录' }}</el-button>
      </el-form>
      <WecomQrLogin v-else-if="mode !== 'wecom' && !loading && !error" :target="target" @authorized="start" />
      <p v-else class="login-footnote" role="status">{{ loading ? status : error ? '登录尚未完成' : status }}</p>
      <el-button v-if="mode !== 'wecom' && !showPassword && error && !loading" text @click="reauthorize">重新扫码 / 重试</el-button>
      <el-button v-if="mode === 'wecom' && !loading" text @click="reauthorize">{{ binding ? '取消绑定并重新授权' : '重新授权 / 重试' }}</el-button>
    </section>
  </main>
</template>

<style scoped>
.login-panel { position: relative; overflow: hidden; }
.login-brand { padding-right: 20px; }
.is-qr .login-brand .brand-mark { display: none; }
.is-qr .login-brand { margin-bottom: 24px; }
.login-mode-toggle { position: absolute; top: 0; right: 0; display: flex; justify-content: flex-end; align-items: flex-start; width: 66px; height: 66px; padding: 12px; border: 0; border-radius: 0 15px 0 0; background: linear-gradient(45deg, transparent 49%, var(--wecom-primary-soft) 50%); color: var(--wecom-primary); cursor: pointer; }
.login-mode-toggle svg, .login-mode-toggle .el-icon { width: 25px; height: 25px; font-size: 25px; }
.login-mode-toggle svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
.qr-icon-lines { stroke-linecap: square; }
.login-mode-toggle:hover { color: var(--wecom-primary-strong); }
.login-mode-toggle:focus-visible { outline: 2px solid var(--wecom-primary); outline-offset: -5px; }
.login-mode-toggle:disabled { opacity: .5; cursor: wait; }
.login-message { margin-bottom: 20px; }
@media (max-width: 480px) {
  .login-page { padding: 12px; }
  .login-panel { padding: 24px; }
}
</style>

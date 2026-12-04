import axios from 'axios'
import { useSessionStore, useSsoService, type Session } from '@skzz/libs-base'
import { getBusinessBaseUrl } from './index'
import { HR_APPLICATION_ID, HR_TENANT_ID, resolveHrContext } from './hr-context'
import { loginMode, parseLoginAttempt, safeLoginTarget, wecomOAuthUrl, wecomQrUrl, type LoginAttempt } from './login-policy'

export class LoginError extends Error {
  constructor(message: string, public code = 500) { super(message) }
}

export interface ExternalResult {
  status: string
  state?: string
  authUrl?: string
  message?: string
  account?: { id?: string | number }
  session?: Session
}
interface SessionCheck { valid: boolean; needSwitchContext: boolean; user?: { requirePasswordChange?: boolean } }
const attemptPrefix = 'hr.wecom.attempt.'
const realm = import.meta.env.VITE_APP_WECOM_REALM || 'redacted-example'
const method = import.meta.env.VITE_APP_WECOM_METHOD || 'app_100000000000000001'

export function currentLoginMode() {
  let code: string | null = null
  try { code = sessionStorage.getItem('code') } catch { /* 存储不可用时生产不开放调试入口。 */ }
  return loginMode(import.meta.env.VITE_APP_ENV, navigator.userAgent, code)
}

/** 仍调用平台 Dataset；独立 transport 避免旧 SDK 的 401 拦截清空调试码及待绑定 proof。 */
export async function ssoDataset<T>(button: string, dataset: string, params: Record<string, unknown> = {}): Promise<T> {
  try {
    const response = await axios.post(`${getBusinessBaseUrl()}/hr/qw/sso/${button}`, { [dataset]: params }, {
      timeout: Number(import.meta.env.VITE_APP_REQUEST_TIMEOUT || 30000),
      headers: { sessionId: useSessionStore().getSessionId || '' },
    })
    const body = response.data
    if (body?.code !== 200) throw new LoginError(body?.msg || '登录请求失败，请重试', Number(body?.code || 500))
    return (body.data?.[dataset] ?? body.data) as T
  } catch (cause) {
    if (cause instanceof LoginError) throw cause
    if (axios.isAxiosError(cause)) throw new LoginError(cause.response?.data?.msg || '登录服务暂不可用，请稍后重试', cause.response?.status || 503)
    throw cause
  }
}

/** 清理平台缓存时保留当前标签页的显式调试开关及尚未完成的外部授权。 */
export function clearLoginSession() {
  const saved: [string, string][] = []
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i)!
      if (key === 'code' || key.startsWith(attemptPrefix)) saved.push([key, sessionStorage.getItem(key)!])
    }
  } catch { /* 存储异常不阻止注销平台会话。 */ }
  useSessionStore().clearSession()
  try { for (const [key, value] of saved) sessionStorage.setItem(key, value) } catch { /* 下次授权会明确检查存储。 */ }
}

export async function enterHrContext() {
  const check = await ssoDataset<SessionCheck>('checkSession', 'auth.checkSession', { tenantId: HR_TENANT_ID, applicationId: HR_APPLICATION_ID })
  if (!check?.valid) throw new LoginError('登录会话无效', 401)
  if (check.user?.requirePasswordChange) return '/login/initial-password'
  const sso = useSsoService()
  resolveHrContext(await sso.listApplicationsWithTenants())
  if (check.needSwitchContext) await sso.switchContext(HR_TENANT_ID, HR_APPLICATION_ID)
  return ''
}

export async function passwordLogin(params: Record<string, unknown>) {
  clearLoginSession()
  const session = await ssoDataset<Session>('login', 'auth.login', params)
  if (!session?.sessionId) throw new LoginError('登录服务未返回有效会话')
  useSessionStore().addSession(session)
}

export function callbackUrl() {
  const path = import.meta.env.VITE_APP_WECOM_REDIRECT_PATH?.trim() || location.pathname
  if (!path.startsWith('/') || path.startsWith('//') || /[\\?#\u0000-\u0020]/.test(path)) {
    throw new LoginError('企微回调路径配置无效，请填写以 / 开头的应用部署路径')
  }
  return `${location.origin}${path.replace(/\/+$/, '')}/#/login/wecom`
}

function checkedAuthUrl(value: string, state: string, forQr = false) {
  const url = new URL(value)
  const oauth = url.origin === 'https://open.weixin.qq.com' && url.pathname === '/connect/oauth2/authorize'
  const qr = url.origin === 'https://open.work.weixin.qq.com' && url.pathname === '/wwopen/sso/qrConnect'
  if ((!oauth && !qr) || url.username || url.password || url.searchParams.get('state') !== state) throw new LoginError('企微应用未配置有效的授权登录，请联系管理员')
  const configuredCallback = url.searchParams.get('redirect_uri') || ''
  if (configuredCallback !== callbackUrl()) {
    // 开发内嵌扫码由官方 iframe 的消息交回当前标签页，仍校验平台正式回调及原始 proof。
    const callback = new URL(configuredCallback)
    const local = new URL(callbackUrl())
    const developmentEmbed = forQr && import.meta.env.VITE_APP_ENV === 'development' &&
      callback.protocol === 'https:' && !callback.username && !callback.password && !callback.search &&
      callback.pathname === local.pathname && callback.hash === local.hash
    if (!developmentEmbed) throw new LoginError('企微回调地址与当前环境不一致，请管理员配置本环境的 HR 登录应用')
  }
  return forQr ? url.href : wecomOAuthUrl(url.href)
}

async function prepareWecomLogin(target: string, qr = false) {
  const result = await ssoDataset<{ state: string; requestProof: string; expiresIn: number; authUrl: string }>(
    'extLoginPrepare', 'auth.extLoginPrepare', { realmCode: realm, methodCode: method })
  if (!result?.state || !result.requestProof || !Number.isFinite(result.expiresIn) || result.expiresIn <= 0 || result.expiresIn > 1800) throw new LoginError('外部登录服务版本不匹配，请更新服务')
  const url = checkedAuthUrl(result.authUrl, result.state, qr)
  const frameUrl = qr ? wecomQrUrl(url) : ''
  const attempt: LoginAttempt = { proof: result.requestProof, target: safeLoginTarget(target), expiresAt: Date.now() + result.expiresIn * 1000 }
  try { sessionStorage.setItem(attemptPrefix + result.state, JSON.stringify(attempt)) }
  catch { throw new LoginError('当前浏览器无法保存授权状态，请允许站点存储后重试') }
  return { state: result.state, url, frameUrl, callback: new URL(url).searchParams.get('redirect_uri')!, expiresAt: attempt.expiresAt }
}

export async function beginWecomLogin(target: string) {
  const result = await prepareWecomLogin(target)
  location.assign(result.url)
}

export async function prepareWecomQrLogin(target: string) { return prepareWecomLogin(target, true) }

export function loginAttempt(state: string) {
  const attempt = parseLoginAttempt(sessionStorage.getItem(attemptPrefix + state))
  if (!attempt) throw new LoginError('授权状态缺失或已过期，请重新授权', 400)
  return attempt
}

export function forgetAttempt(state: string) { sessionStorage.removeItem(attemptPrefix + state) }

export async function finishWecomLogin(state: string, code: string): Promise<ExternalResult> {
  const attempt = loginAttempt(state)
  const result = await ssoDataset<ExternalResult>('extLoginCallback', 'auth.extLoginCallback', { state, code, requestProof: attempt.proof })
  if (result.status === 'NEED_AUTH' && result.authUrl) location.assign(checkedAuthUrl(result.authUrl, state))
  if (result.status === 'SUCCESS' && result.session?.sessionId) useSessionStore().addSession(result.session)
  return result
}

export async function bindWecomLogin(accountId: string | number, state: string) {
  const attempt = loginAttempt(state)
  const result = await ssoDataset<ExternalResult>('extBind', 'auth.extBind', { accountId, state, requestProof: attempt.proof })
  if (result.status !== 'SUCCESS' || !result.session?.sessionId) throw new LoginError(result.message || '外部账号绑定失败')
  useSessionStore().addSession(result.session)
  return result
}

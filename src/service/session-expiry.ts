import axios, { type AxiosInstance } from 'axios'
import { useSessionStore } from '@skzz/libs-base'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { Router } from 'vue-router'
import { safeLoginTarget } from './login-policy'
import { clearLoginSession, currentLoginMode, LoginError } from './wecom-login'

export class SessionExpiredError extends LoginError {
  constructor() { super('登录已超时，请重新登录', 401) }
}

let recover: (sessionId?: string, target?: string) => Promise<void> = async () => {}

export function recoverExpiredSession(sessionId?: string, target?: string) {
  return recover(sessionId, target)
}

/** 在 SDK 响应拦截器之前识别 401，避免其直接跳转或反复弹窗。保留其他响应处理。 */
export function installSessionExpiryTransport(client: AxiosInstance, onExpired: (sessionId: string) => void) {
  const adapter = axios.getAdapter(client.defaults.adapter)
  client.defaults.adapter = async config => {
    const sessionId = config.headers.get('sessionId')
    const noSession = config.headers.get('noSession')
    // 票据过期、登录凭据错误等 401 交回原调用者，只有带平台会话的请求触发重登。
    const authenticated = typeof sessionId === 'string' && !!sessionId && noSession !== true && noSession !== 'true'
    let response
    try {
      response = await adapter(config)
    } catch (cause) {
      if (!authenticated || !axios.isAxiosError(cause) || cause.response?.status !== 401) throw cause
      if (isFileTicketError(await responseBody(cause.response.data))) throw cause
      onExpired(sessionId)
      // 不向旧 SDK 传递带 response.status=401 的异常，防止再次触发它的跳转逻辑。
      throw new SessionExpiredError()
    }
    if (!authenticated) return response
    const body = await responseBody(response.data)
    if (!isFileTicketError(body) && (response.status === 401 || Number(body?.code) === 401)) {
      onExpired(sessionId)
      throw new SessionExpiredError()
    }

    function isFileTicketError(body: { msg?: string }) {
      // 邮件下载先校验员工会话，再校验短期票据；票据过期也使用 401，但无需重登。
      return config.headers.has('X-HR-Mail-Ticket') && body?.msg === '文件授权已过期'
    }
    return response
  }
}

async function responseBody(value: any) {
  // adapter 执行时 Axios 尚未运行 transformResponse，普通 JSON 响应通常仍是字符串。
  try {
    if (typeof value === 'string') return JSON.parse(value)
    if (value instanceof Blob && value.type.includes('json')) return JSON.parse(await value.text())
  } catch { /* 非 JSON 内容保持原处理。 */ }
  return value
}

/** 登录页面自动完成企微授权，并使用 redirect 返回原业务地址。 */
export function installSessionExpiryHandling(router: Router) {
  let pending: Promise<void> | undefined
  recover = (sessionId = useSessionStore().getSessionId, target = router.currentRoute.value.matched.length
    ? router.currentRoute.value.fullPath : location.hash.slice(1)) => {
    const isCurrentSession = () => !!sessionId && useSessionStore().getSessionId === sessionId
    if (!isCurrentSession() || router.currentRoute.value.path.startsWith('/login')) return Promise.resolve()
    if (pending) return pending
    const redirect = safeLoginTarget(target)
    pending = Promise.resolve().then(async () => {
      if (currentLoginMode() !== 'wecom') {
        await ElMessageBox.alert('登录已超时，请点击确认重新登录。', '登录超时', {
          type: 'warning', confirmButtonText: '确认', showClose: false,
          closeOnClickModal: false, closeOnPressEscape: false,
        })
      }
      // 迟到的旧会话响应或等待确认期间的新登录不能清除新会话。
      if (!isCurrentSession()) return
      clearLoginSession()
      await router.replace({ path: '/login', query: { redirect } })
    }).catch(cause => {
      ElMessage.error(cause instanceof Error ? cause.message : '跳转登录失败，请重试')
    }).finally(() => { pending = undefined })
    return pending
  }
  const onExpired = (sessionId: string) => { void recoverExpiredSession(sessionId) }
  installSessionExpiryTransport((window as unknown as { apiClient: AxiosInstance }).apiClient, onExpired)
  // 独立 SSO、带会话的文件请求也使用相同处理；无 sessionId 的文件票据错误不视为会话过期。
  installSessionExpiryTransport(axios, onExpired)
}

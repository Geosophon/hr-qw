/** HR 环境入口策略；未知环境按生产处理。 */
export function loginMode(environment: string, userAgent: string, debugCode: string | null) {
  if (/\bwxwork\b/i.test(userAgent)) return 'wecom'
  const production = environment !== 'development' && environment !== 'test'
  if (production && debugCode === '002005008') return 'password'
  return production ? 'qr' : 'password'
}

/** 企微内复用已校验的同应用扫码参数发起网页授权；已配置 OAuth 时保留原 scope。 */
export function wecomOAuthUrl(authUrl: string) {
  const source = new URL(authUrl)
  if (source.origin === 'https://open.weixin.qq.com' && source.pathname === '/connect/oauth2/authorize') return source.href
  if (source.origin !== 'https://open.work.weixin.qq.com' || source.pathname !== '/wwopen/sso/qrConnect') {
    throw new Error('企微应用未配置有效的授权登录，请联系管理员')
  }
  const url = new URL('https://open.weixin.qq.com/connect/oauth2/authorize')
  for (const name of ['appid', 'agentid', 'redirect_uri', 'state']) {
    const value = source.searchParams.get(name)
    if (!value) throw new Error('平台企微应用登录参数不完整，请联系管理员')
    url.searchParams.set(name, value)
  }
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'snsapi_base')
  url.hash = 'wechat_redirect'
  return url.href
}

/** 只将平台返回的同一企微应用授权转换为官方内嵌扫码页，不另配 CorpID/Secret。 */
export function wecomQrUrl(authUrl: string) {
  const source = new URL(authUrl)
  const url = new URL('https://open.work.weixin.qq.com/wwopen/sso/qrConnect')
  for (const name of ['appid', 'agentid', 'redirect_uri', 'state']) {
    const value = source.searchParams.get(name)
    if (!value) throw new Error('平台企微应用登录参数不完整，请联系管理员')
    url.searchParams.set(name, value)
  }
  url.searchParams.set('lang', 'zh')
  // 官方页的 version 仅用于 SDK 版本上报；埋点未初始化时会直接读取 aegis.reportEvent。
  // 此处直接嵌入 iframe，不传 SDK 版本，避免刷新时触发该上报分支。
  url.searchParams.set('login_type', 'jssdk')
  return url.href
}

/** 官方 iframe 通过 postMessage 返回完整回调 URL；仅接受本次发起的回调。 */
export function wecomQrCallback(value: unknown, callback: string, state: string) {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    const expected = new URL(callback)
    if (url.origin !== expected.origin || url.pathname !== expected.pathname) return undefined
    if (url.hash.split('?')[0] !== expected.hash.split('?')[0]) return undefined
    const parameters = oauthParameters(value)
    if (parameters.state !== state || (!parameters.code && !parameters.error)) return undefined
    return parameters
  } catch { return undefined }
}

/** 回跳只允许本应用内业务路由，避免外部跳转及登录循环。 */
export function safeLoginTarget(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u0020]/.test(value)) return '/dashboard'
  if (/^\/(login|switch|401)(?:[/?#]|$)/.test(value)) return '/dashboard'
  return value
}

/** 企微有时把授权参数放在 hash 之前；拒绝两侧相互冲突的参数。 */
export function oauthParameters(href: string) {
  const url = new URL(href)
  const hash = new URLSearchParams(url.hash.includes('?') ? url.hash.slice(url.hash.indexOf('?') + 1) : '')
  const read = (name: string) => {
    const left = url.searchParams.get(name)
    const right = hash.get(name)
    if (left && right && left !== right) throw new Error('授权回调参数不一致，请重新授权')
    return right || left || ''
  }
  return { code: read('code'), state: read('state'), error: read('error') }
}

export interface LoginAttempt { proof: string; target: string; expiresAt: number }
export function parseLoginAttempt(value: string | null, now = Date.now()): LoginAttempt | undefined {
  try {
    const attempt = JSON.parse(value || 'null')
    if (!attempt || typeof attempt.proof !== 'string' || !attempt.proof || !Number.isFinite(attempt.expiresAt) || attempt.expiresAt <= now) return undefined
    return { proof: attempt.proof, target: safeLoginTarget(attempt.target), expiresAt: attempt.expiresAt }
  } catch { return undefined }
}

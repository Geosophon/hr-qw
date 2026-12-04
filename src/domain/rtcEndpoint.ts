/** A configured development proxy keeps signaling on the page's own HTTP(S) origin. */
export function rtcSignalUrl(configuredUrl: string, proxyPath = import.meta.env?.VITE_RTC_SIGNAL_PROXY_PATH, pageUrl = globalThis.location?.href): string {
  if (!proxyPath) return configuredUrl
  if (!/^\/(?!\/)[a-zA-Z0-9/_-]+$/.test(proxyPath)) throw new Error('视频信令代理路径配置无效')
  const page = new URL(pageUrl || '')
  if (!['http:', 'https:'].includes(page.protocol)) throw new Error('视频面试页面地址无效')
  return `${page.protocol === 'https:' ? 'wss:' : 'ws:'}//${page.host}${proxyPath.replace(/\/$/, '')}`
}

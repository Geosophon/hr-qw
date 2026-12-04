/** Decide before loading the PC router, so mobile starts its own login flow. */
export function mobileEntryUrl(href: string, userAgent: string, maxTouchPoints = 0, configuredEntry = ''): string | null {
  const mobile = /Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  if (!mobile) return null
  const source = new URL(href)
  const hashQuery = new URLSearchParams(source.hash.split('?').slice(1).join('?'))
  // An OAuth response belongs to the app that stored its proof/state. Never move it.
  if (['code', 'state', 'error'].some(key => source.searchParams.has(key) || hashQuery.has(key))) return null

  let target: URL
  if (configuredEntry.trim()) {
    try { target = new URL(configuredEntry.trim(), source.origin) } catch { return null }
    if (target.protocol !== source.protocol || target.hostname !== source.hostname ||
      target.username || target.password || target.search || target.hash) return null
  } else {
    if (!/\/hr-qw(?:-test)?(?:\/index\.html)?\/?$/.test(source.pathname)) return null
    target = new URL(source.href)
    target.pathname = source.pathname.replace(/\/hr-qw(-test)?(?:\/index\.html)?\/?$/, '/hr-mobile$1/')
  }
  const directory = (path: string) => path.replace(/\/index\.html$/, '/').replace(/\/+$/, '')
  if (target.origin === source.origin && directory(target.pathname) === directory(source.pathname)) return null
  target.pathname = directory(target.pathname) + '/'
  target.search = source.search
  target.hash = source.hash
  return target.href
}

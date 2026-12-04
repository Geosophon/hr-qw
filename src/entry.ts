import { mobileEntryUrl } from './service/device-entry'

let mobileEntry = import.meta.env.VITE_APP_MOBILE_ENTRY_URL || ''
if (!mobileEntry && import.meta.env.DEV) {
  const developmentEntry = new URL(import.meta.env.BASE_URL, location.origin)
  developmentEntry.port = '1240'
  developmentEntry.pathname = developmentEntry.pathname.replace(/\/hr-qw(-test)?\/?$/, '/hr-mobile$1/')
  mobileEntry = developmentEntry.href
}
const target = mobileEntryUrl(location.href, navigator.userAgent, navigator.maxTouchPoints, mobileEntry)
if (target) location.replace(target)
else void import('./main')

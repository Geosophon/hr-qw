import { setupApiClient } from '@skzz/libs-base'

export default function setupService() {
  const timeout = Number(import.meta.env.VITE_APP_REQUEST_TIMEOUT || 30000)
  setupApiClient({ baseURL: getBusinessBaseUrl(), timeout })
}

export function getBusinessBaseUrl() {
  return normalizeBaseUrl(window.APP_CONFIG?.baseURL ?? window.APP_CONFIG?.baseUrl) || normalizeBaseUrl(import.meta.env.VITE_APP_BUSI_HOST) || ''
}

function normalizeBaseUrl(value?: string) {
  const normalized = value?.trim().replace(/^['"]|['"]$/g, '').trim()
  return !normalized || normalized === '{{baseUrl}}' ? '' : normalized
}

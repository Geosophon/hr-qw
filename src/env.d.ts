/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_MOBILE_ENTRY_URL?: string
  readonly VITE_APP_WECOM_REDIRECT_PATH?: string
}

interface Window {
  APP_CONFIG?: {
    baseURL?: string
    baseUrl?: string
  }
}

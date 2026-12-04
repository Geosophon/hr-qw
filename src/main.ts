import * as ElementIcons from '@element-plus/icons-vue'
import installZZForm from '@skzz/components-base'
import ElementPlus from 'element-plus'
import VxeUITable from 'vxe-table'
import 'vxe-table/lib/style.css'
import zhCn from 'element-plus/dist/locale/zh-cn.mjs'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import setupService from './service'
import { installSessionAccessReset } from './service/session-access'
import { installSessionExpiryHandling } from './service/session-expiry'
import { installPlatformBusiness } from './components/platform/install'
import '@skzz/components-base/dist/index.css'
import 'element-plus/dist/index.css'
import '@skzz/packages-base/dist/index.css'
import '@skzz/packages-platform/dist/index.css'
import './styles.css'
import './components/platform/platform.css'
import './components/platform/dialogs.css'

setupService()

const app = createApp(App)
app.use(createPinia())
installSessionAccessReset(router)
installSessionExpiryHandling(router)
app.use(VxeUITable)
app.use(installZZForm)
app.use(ElementPlus, { locale: zhCn })
app.use(installPlatformBusiness)
app.use(router)

for (const component of Object.values(ElementIcons)) {
  app.component((component as { name: string }).name, component)
}

app.mount('#app')

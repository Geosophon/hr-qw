import { defineComponent, h, markRaw, type App, type Component } from 'vue'
import { useBusiComponentStore } from '@skzz/libs-base'
import { constantList, constantIncrease, installPackageBase } from '@skzz/packages-base'
import { userList, userIncrease, organization, buttonList, menuList, menuIncrease, roleList, roleIncrease, permission, positionList, rankList, installPackagePlatform } from '@skzz/packages-platform'
import BusinessHost from './BusinessHost.vue'
import EomPage from './EomPage.vue'
import EomForm from './EomForm.vue'
import EomTable from './EomTable.vue'
import EomButton from './EomButton.vue'
import EomPagination from './EomPagination.vue'
import EomNativeTable from './EomNativeTable'
export function installPlatformBusiness(app: App) {
  app.use(installPackageBase)
  app.use(installPackagePlatform)
  // Only public global presentation components are adapted. Shared business code remains intact.
  for (const name of ['ZZPage', 'zz-page']) app.component(name, EomPage)
  for (const name of ['ZZForm', 'zz-form']) app.component(name, EomForm)
  for (const name of ['ZZTable', 'zz-table']) app.component(name, EomTable)
  for (const name of ['ZZButton', 'zz-button']) app.component(name, EomButton)
  app.component('pagination', EomPagination)
  for (const name of ['ElTable', 'el-table']) app.component(name, EomNativeTable)
  const registry: Record<string, Component> = { userList, userIncrease, constantList, constantIncrease, organization, buttonList, menuList, menuIncrease, roleList, roleIncrease, permission, positionList, rankList }
  const store = useBusiComponentStore()
  for (const [name, business] of Object.entries(registry)) {
    store.addBusiComponent(name, markRaw(defineComponent({
      name: `HrBusiness_${name}`,
      setup: () => () => h(BusinessHost, { business: markRaw(business), standaloneHeading: name === 'organization' }),
    })))
  }
}

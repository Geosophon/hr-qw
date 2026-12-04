import { useMenuStore, usePageParamStore, usePlatformStore, useSessionStore, useTagsViewStore } from '@skzz/libs-base'
import { watch } from 'vue'
import type { Router, RouteRecordRaw } from 'vue-router'

/** Install before the first navigation so every login method shares the same reset. */
export function installSessionAccessReset(router: Router) {
  const session = useSessionStore()
  const menus = useMenuStore()
  const pageParams = usePageParamStore()
  const platform = usePlatformStore()
  const tags = useTagsViewStore()
  // Include public routes registered by the SDK, and retain nested static routes.
  const initialRoutes = router.getRoutes()
  const publicRoutes = initialRoutes.filter(route => !initialRoutes.some(parent => parent !== route &&
    parent.children.some(child => child.name ? child.name === route.name :
      (child.path.startsWith('/') ? child.path : `${parent.path.replace(/\/$/, '')}/${child.path}`) === route.path)
  )) as unknown as RouteRecordRaw[]

  const accessKey = () => JSON.stringify([
    session.getSessionId,
    session.getUser?.id,
    session.getSession?.tenant?.tenantId,
    session.getSession?.application?.applicationId,
    session.getRoleIds,
  ])
  let previousKey = accessKey()
  const resetIfChanged = () => {
    const key = accessKey()
    if (key === previousKey) return
    previousKey = key
    // Page parameters and button operations also survive logout in localStorage.
    const menuIds = Object.keys(menus.getMenuMap() || {})
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('pageParam_') || menuIds.includes(key)) localStorage.removeItem(key)
      }
    } catch { /* Unavailable storage must not prevent clearing in-memory permissions. */ }
    menus.clear()
    pageParams.$reset()
    tags.$reset()
    platform.$patch({ applications: [], application: {}, tenant: {}, managedApplicationId: '' })
    // Clearing the matcher also removes unnamed routes and restores static routes
    // that a previous user's dynamic routes may have replaced by name.
    router.clearRoutes()
    publicRoutes.forEach(route => router.addRoute(route))
  }
  // SDK actions update reactive state before browser storage. Reading its fallback
  // getters mid-action would cache the old identity, so reset after each action.
  const stopActions = session.$onAction(({ after }) => { after(resetIfChanged) }, true)
  const stopWatch = watch(accessKey, resetIfChanged)
  return () => { stopActions(); stopWatch() }
}

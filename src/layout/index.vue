<script setup lang="ts">
import { useDataService, useMenuStore, useSessionStore, useSsoService } from '@skzz/libs-base'
import { ElMessage, ElMessageBox } from 'element-plus'
import { computed, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { House, Search, Fold, Expand, Setting, ArrowDown, Close, SwitchButton, Refresh, ArrowLeft, ArrowRight, MoreFilled } from '@element-plus/icons-vue'
import { normalizeMenus, visibleMenus, menuTrail, type NavigationSource, type NavigationItem } from '../navigation'
const menuStore = useMenuStore(), route = useRoute(), router = useRouter()
const collapsed = ref(false), search = ref(''), mobileOpen = ref(false), userOpen = ref(false)
const sessionStore = useSessionStore()
interface UserProfile { name?: string; code?: string; roleIds?: string[]; roleNames?: string[] }
const profile = ref<UserProfile>()
const profileService = useDataService('userProfile')
const currentUser = computed(() => profile.value?.name?.trim() || sessionStore.getUser?.name?.trim()
  || sessionStore.getUser?.nickname?.trim() || profile.value?.code?.trim() || sessionStore.getUser?.code?.trim() || '未获取用户')
const currentLoginName = computed(() => profile.value?.code?.trim() || sessionStore.getUser?.code?.trim() || '未获取登录名')
const roleChoice = Math.random()
const currentRole = computed(() => {
  const ids = profile.value?.roleIds ?? sessionStore.getRoleIds ?? []
  const names = profile.value?.roleNames ?? []
  const roles = ids.length
    ? ids.map((id, index) => ({ id, name: names[index]?.trim() || id }))
    : names.map(name => ({ id: '', name: name.trim() }))
  const visible = roles.filter(role => role.id !== 'user' && role.name && role.name !== '普通用户')
  return visible[Math.floor(roleChoice * visible.length)]?.name || ''
})
const userInitial = computed(() => Array.from(currentUser.value)[0])
watch(() => [sessionStore.getSessionId, sessionStore.getUser?.id,
  sessionStore.getSession?.tenant?.tenantId, sessionStore.getSession?.application?.applicationId,
  JSON.stringify(sessionStore.getRoleIds)], async (_, __, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  profile.value = undefined
  if (!sessionStore.getSessionId) return
  try {
    const result = await profileService.button('detail').invoke({ 'userProfile.detail': {} })
    const raw = result?.['userProfile.detail']
    if (active) profile.value = raw?.data ?? raw
  } catch { /* Keep the current session identity if the profile is unavailable. */ }
}, { immediate: true })
const menuTree = computed(() => normalizeMenus((menuStore.getMenuTree || []) as NavigationSource[]))
const groups = computed(() => visibleMenus(menuTree.value).filter(m => m.id !== 'dashboard'))
const activeGroup = computed(() => menuTrail(menuTree.value, String(route.meta.menuId || ''), route.path)[0]?.id)
const expanded = ref<Record<string, boolean>>({})
try {
  const saved = JSON.parse(localStorage.getItem('hr-qw:menu-groups') || '{}')
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    for (const [id, value] of Object.entries(saved)) if (typeof value === 'boolean') expanded.value[id] = value
  }
} catch { /* Ignore damaged display preference. */ }
watch(expanded, value => localStorage.setItem('hr-qw:menu-groups', JSON.stringify(value)), { deep: true })
watch(activeGroup, id => { if (id) expanded.value[id] = true }, { immediate: true })
const filtered = computed(() => groups.value.map(g => ({ ...g,
  children: !search.value || g.title.includes(search.value) ? g.children : g.children.filter(m => m.title.includes(search.value))
})).filter(g => !search.value || g.title.includes(search.value) || g.children.length))
function isExpanded(group: NavigationItem) { return Boolean(search.value || expanded.value[group.id]) }
function openGroup(group: NavigationItem) {
  if (!group.children.length) { router.push(group.path); return }
  if (collapsed.value) { collapsed.value = false; expanded.value[group.id] = true; return }
  expanded.value[group.id] = !expanded.value[group.id]
}
const visited = ref([{ path: '/dashboard', title: '工作台' }])
watch(() => route.path, path => {
  if (!visited.value.some(t => t.path === path)) visited.value.push({ path, title: String(route.meta.title || '系统管理') })
  mobileOpen.value = false
}, { immediate: true })
function refreshPage() { window.dispatchEvent(new Event('hr:refresh-page')) }
function closeOtherTabs() { visited.value = visited.value.filter(t => t.path === '/dashboard' || t.path === route.path) }
function closeTab(path: string) { visited.value = visited.value.filter(t => t.path !== path); if (route.path === path) router.push('/dashboard') }
const loggingOut = ref(false)
async function logout() {
  if (loggingOut.value) return
  loggingOut.value = true
  userOpen.value = false
  try {
    try {
      await ElMessageBox.confirm('确定要退出登录吗？', '退出登录', {
        confirmButtonText: '退出登录',
        cancelButtonText: '取消',
        type: 'warning',
      })
    } catch {
      return
    }
    if (await useSsoService().logout()) {
      await router.replace('/login')
    } else {
      ElMessage.error('退出登录失败，请重试。')
    }
  } catch {
    ElMessage.error('退出登录失败，请重试。')
  } finally {
    loggingOut.value = false
  }
}
</script>
<template>
  <div class="app-shell" :class="{ 'is-collapsed': collapsed, 'mobile-open': mobileOpen }">
    <button v-if="mobileOpen" class="sidebar-scrim" aria-label="关闭导航" @click="mobileOpen = false" />
    <aside class="app-sidebar">
      <div class="sidebar-brand"><span class="brand-mark">H</span><div v-if="!collapsed" class="brand-text"><strong>HR 招聘管理</strong><span>智子HR招聘系统</span></div></div>
      <label v-if="!collapsed" class="menu-search"><el-icon><Search /></el-icon><input v-model="search" placeholder="搜索菜单" aria-label="搜索菜单" /></label>
      <nav class="nav-scroll" aria-label="主导航">
        <button class="nav-item" :class="{ 'is-active': route.path === '/dashboard' }" title="工作台" @click="router.push('/dashboard')"><el-icon><House /></el-icon><span v-if="!collapsed" class="nav-label">工作台</span></button>
        <div v-for="group in filtered" :key="group.id" class="nav-group">
          <button class="nav-item" :class="{ 'is-active': activeGroup === group.id }" :title="group.title" :aria-expanded="group.children.length ? isExpanded(group) : undefined" @click="openGroup(group)"><el-icon><component :is="group.icon || 'Setting'" /></el-icon><span v-if="!collapsed" class="nav-label">{{ group.title }}</span><el-icon v-if="!collapsed && group.children.length" class="nav-chevron" :style="{ transform: isExpanded(group) ? 'rotate(180deg)' : '' }"><ArrowDown /></el-icon></button>
          <div v-if="!collapsed && group.children.length && isExpanded(group)" class="nav-submenu"><button v-for="menu in group.children" :key="menu.id" class="nav-subitem" :class="{ 'is-active': route.path === menu.path }" @click="router.push(menu.path)"><el-icon v-if="menu.icon"><component :is="menu.icon" /></el-icon><span class="nav-subitem__label">{{ menu.title }}</span></button></div>
        </div>
      </nav>
      <div class="sidebar-footer"><button class="nav-item collapse-toggle" :aria-label="collapsed ? '展开导航' : '收起导航'" @click="collapsed = !collapsed"><el-icon><Expand v-if="collapsed" /><Fold v-else /></el-icon></button><span v-if="!collapsed" class="sidebar-hint">企微工作台</span></div>
    </aside>
    <div class="app-main-col">
      <nav class="app-tabs" aria-label="已打开页面页签">
        <button class="icon-button mobile-menu" aria-label="打开导航" @click="mobileOpen = true"><el-icon><Expand /></el-icon></button>
        <div class="tabs-scroll"><button v-for="item in visited" :key="item.path" class="tab-item" :class="{ 'is-active': route.path === item.path }" @click="router.push(item.path)"><el-icon v-if="item.path === '/dashboard'"><House /></el-icon>{{ item.title }}<span v-if="item.path !== '/dashboard'" class="tab-close" role="button" :aria-label="'关闭'+item.title" @click.stop="closeTab(item.path)"><el-icon><Close /></el-icon></span></button></div>
        <div class="tabs-actions"><button class="tabs-action-btn" title="刷新当前页面" aria-label="刷新当前页面" @click="refreshPage"><el-icon><Refresh /></el-icon></button><button class="tabs-action-btn" title="返回上一页" aria-label="返回上一页" @click="router.back()"><el-icon><ArrowLeft /></el-icon></button><button class="tabs-action-btn" title="前进" aria-label="前进" @click="router.forward()"><el-icon><ArrowRight /></el-icon></button><el-popover placement="bottom-end" width="160" trigger="click"><template #reference><button class="tabs-action-btn" title="页签管理" aria-label="页签管理"><el-icon><MoreFilled /></el-icon></button></template><div class="hr-view-preferences"><button @click="closeOtherTabs">关闭其他页签</button><button @click="visited = [{ path: '/dashboard', title: '工作台' }]; router.push('/dashboard')">返回工作台</button></div></el-popover></div><div class="workspace-tools"><div class="workspace-user"><button class="user-chip" aria-label="用户菜单" :aria-expanded="userOpen" @click="userOpen = !userOpen"><span class="user-avatar">{{ userInitial }}</span></button><div v-if="userOpen" class="user-menu"><div class="user-menu__identity"><strong v-if="currentRole" aria-label="当前角色" :title="currentRole">{{ currentRole }}</strong><small aria-label="当前用户" :title="currentUser">{{ currentUser }}</small><small aria-label="用户登录名" :title="currentLoginName">{{ currentLoginName }}</small></div><button @click="router.push('/switch')">切换租户与应用</button><button @click="logout"><el-icon><SwitchButton /></el-icon> 退出登录</button></div></div></div>
      </nav>
      <main class="app-content"><RouterView /></main>
    </div>
  </div>
</template>

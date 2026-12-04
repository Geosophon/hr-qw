<script setup lang="ts">
import { computed, inject, provide, ref, useSlots, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Refresh, Setting, List, Grid } from '@element-plus/icons-vue'
import BusinessHeading from './BusinessHeading.vue'
import EomConditions from './EomConditions'
import { pagePresentationKey, refreshBusinessKey, type DisplayColumn } from './presentation'
defineOptions({ inheritAttrs: false })
const props = defineProps<{ viewMode?: 'table' | 'cards'; listTitle?: string; listCount?: number; tableOnly?: boolean }>()
const slots = useSlots(), route = useRoute()
const defaultView = ref<'table' | 'cards'>()
const selectedView = ref<'table' | 'cards'>()
const viewMode = computed(() => selectedView.value || props.viewMode || 'table')
const columns = ref<DisplayColumn[]>([]), hidden = ref<string[]>([]), count = ref<number>()
const displayCount = computed(() => props.listCount ?? count.value)
const density = ref<'compact' | 'normal' | 'relaxed'>('normal'), settings = ref(false)
const key = `hr-qw:business:${String(route.meta.menuId)}`
try {
  const saved = JSON.parse(localStorage.getItem(key) || '{}')
  if (['table', 'cards'].includes(saved.defaultView)) { defaultView.value = saved.defaultView; selectedView.value = saved.defaultView }
  hidden.value = Array.isArray(saved.hidden) ? saved.hidden : []
  if (['compact', 'normal', 'relaxed'].includes(saved.density)) density.value = saved.density
} catch { /* A damaged display preference must not prevent opening the page. */ }
watch([hidden, density, defaultView], () => localStorage.setItem(key, JSON.stringify({ hidden: hidden.value, density: density.value, defaultView: defaultView.value })), { deep: true })
const refresh = inject(refreshBusinessKey, () => {})
provide(pagePresentationKey, { columns, hidden, density, count, refresh })
const hasKnownIssue = computed(() => ['positionList', 'rankList'].includes(String(route.meta.menuId || '')))
const isEditor = computed(() => String(route.meta.menuId || '').endsWith('Increase'))
const title = computed(() => String(route.meta.title || '系统管理').replace('管理', ''))
const displayFields = computed(() => columns.value.filter(c => c.field && c.title && c.visible !== false))
const shownFields = computed({ get: () => displayFields.value.filter(c => !hidden.value.includes(c.field!)).map(c => c.field!), set: (fields: string[]) => { hidden.value = displayFields.value.filter(c => !fields.includes(c.field!)).map(c => c.field!) } })
</script>
<template>
  <section v-bind="$attrs" class="page-shell feature-page primary-list-page hr-shared-page" :class="{ 'is-editor': isEditor }">
    <slot name="ceiling" />
    <BusinessHeading><template v-if="slots.description" #description><slot name="description" /></template><slot name="btn" /></BusinessHeading>
    <div v-if="slots.titleLeft" class="hr-editor-subtitle"><slot name="titleLeft" /></div>
    <slot name="top" />
    <el-alert v-if="hasKnownIssue" title="该模块待修复" description="已发现保存后列表刷新失败的问题，修复前请暂停录入正式资料。" type="warning" :closable="false" show-icon />
    <template v-if="slots.default"><div class="hr-shared-custom"><slot /></div></template>
    <template v-else>
      <section v-if="slots.condition" class="hr-shared-filter"><EomConditions><slot name="condition" /></EomConditions></section>
      <div class="hr-shared-columns" :class="{ 'has-left': slots.leftSide, 'has-right': slots.rightSide }">
        <aside v-if="slots.leftSide" class="hr-shared-side"><slot name="leftSide" /></aside>
        <section class="hr-shared-main" :class="'density-' + density">
          <header v-if="slots.grid && !isEditor" class="section-card__head hr-shared-toolbar">
            <slot name="listTabs"><div class="list-section-tabs"><span class="is-active">{{ props.listTitle || title+'列表' }}<em v-if="displayCount !== undefined">{{ displayCount }}</em></span></div></slot>
            <slot name="listTools" />
            <div class="feature-head-actions"><span v-if="displayCount !== undefined" class="record-count">共 {{ displayCount }} 条</span><div v-if="props.viewMode && !props.tableOnly" class="list-view-switch" role="group" aria-label="列表视图"><button :class="{ 'is-active': viewMode === 'table' }" :aria-pressed="viewMode === 'table'" @click="selectedView = 'table'"><el-icon><List /></el-icon>表格</button><button :class="{ 'is-active': viewMode === 'cards' }" :aria-pressed="viewMode === 'cards'" @click="selectedView = 'cards'"><el-icon><Grid /></el-icon>卡片</button></div><span v-else class="hr-table-mode"><el-icon><List /></el-icon>表格</span><button v-if="columns.length && !props.tableOnly" class="icon-button hr-list-settings" aria-label="列表设置" title="列表设置" @click="settings = true"><el-icon><Setting /></el-icon></button><button class="icon-button" title="刷新列表" aria-label="刷新列表" @click="refresh"><el-icon><Refresh /></el-icon></button></div>
          </header>
          <div v-if="slots.grid" class="hr-shared-grid" :class="{ 'is-card-view': viewMode === 'cards' }"><slot name="grid" :view-mode="viewMode" /></div>
          <footer v-if="slots.pagination" class="list-pagination"><slot name="pagination" /></footer>
          <slot name="footer" />
        </section>
        <aside v-if="slots.rightSide" class="hr-shared-side"><slot name="rightSide" /></aside>
      </div>
    </template>
    <slot name="floor" /><slot name="modal" />
    <el-dialog v-model="settings" title="列表显示设置" class="hr-content-dialog" width="min(560px, 96vw)" append-to-body>
      <div v-if="props.viewMode" class="hr-settings-section"><h3>默认展示</h3><el-radio-group :model-value="defaultView" @update:model-value="value => { defaultView = value as 'table' | 'cards'; selectedView = defaultView }"><el-radio-button value="cards">卡片</el-radio-button><el-radio-button value="table">表格</el-radio-button></el-radio-group></div>
      <div class="hr-settings-section"><h3>{{ viewMode === 'cards' ? '卡片密度' : '表格密度' }}</h3><el-radio-group v-model="density"><el-radio-button value="compact">紧凑</el-radio-button><el-radio-button value="normal">标准</el-radio-button><el-radio-button value="relaxed">宽松</el-radio-button></el-radio-group></div>
      <div class="hr-settings-section"><div class="settings-heading"><h3>显示字段</h3><button class="link-button" @click="hidden = []">恢复默认</button></div><el-checkbox-group v-model="shownFields"><el-checkbox v-for="column in displayFields" :key="column.field" :value="column.field">{{ column.title }}</el-checkbox></el-checkbox-group></div>
    </el-dialog>
  </section>
</template>

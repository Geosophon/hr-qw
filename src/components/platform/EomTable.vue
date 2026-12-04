<script setup lang="ts">
import { ZZTable } from '@skzz/components-base'
import { computed, inject, watch, ref, onMounted, onBeforeUnmount, onUpdated, nextTick } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { pagePresentationKey, type DisplayColumn } from './presentation'
import { actionColumnWidth } from './actionColumnWidth'
defineOptions({ inheritAttrs: false })
const props = defineProps<{ config?: Record<string, unknown> }>()
const page = inject(pagePresentationKey, undefined)
const { width } = useWindowSize()
const host = ref<HTMLElement>()
const operationWidth = ref(80)
const customOperationWidths = ref<Record<number, number>>({})
let observer: MutationObserver | undefined
let frame = 0
function measureOperations() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const groups = host.value?.querySelectorAll<HTMLElement>('.vxe-body--column .btns')
    let widest = 0
    groups?.forEach(group => {
      const buttons = Array.from(group.children).filter((child): child is HTMLElement => child instanceof HTMLElement && getComputedStyle(child).display !== 'none')
      const contentWidth = buttons.reduce((sum, button) => sum + button.getBoundingClientRect().width, 0)
      const gap = parseFloat(getComputedStyle(group).columnGap) || 0
      widest = Math.max(widest, contentWidth + Math.max(0, buttons.length - 1) * gap)
    })
    if (groups?.length) {
      const measured = Math.max(80, Math.ceil(widest + 24))
      if (operationWidth.value !== measured) operationWidth.value = measured
    }
    const columns = (props.config?.columns || []) as DisplayColumn[]
    columns.forEach((column, index) => {
      if (column.title !== '操作') return
      const cells = host.value?.querySelectorAll(`.vxe-body--column.hr-action-column-${index}`)
      const measured = cells && actionColumnWidth(cells)
      if (measured && customOperationWidths.value[index] !== measured) customOperationWidths.value[index] = measured
    })
  })
}
onMounted(() => {
  observer = new MutationObserver(measureOperations)
  if (host.value) observer.observe(host.value, { childList: true, subtree: true, characterData: true })
  measureOperations()
})
onUpdated(() => { void nextTick(measureOperations) })
onBeforeUnmount(() => { observer?.disconnect(); cancelAnimationFrame(frame) })
watch(() => props.config?.columns, columns => { if (page) page.columns.value = (columns || []) as DisplayColumn[] }, { immediate: true })
const config = computed(() => ({ ...props.config, border: false, stripe: false, fit: true, align: 'left', headerAlign: 'left', rowConfig: { isHover: true },
  opsWidth: operationWidth.value,
  checkboxConfig: { ...((props.config?.checkboxConfig || {}) as Record<string, unknown>), ...(width.value <= 720 ? { width: 32 } : {}) },
  seqConfig: { ...((props.config?.seqConfig || {}) as Record<string, unknown>), ...(width.value <= 720 ? { width: 36 } : {}) },
  size: page?.density.value === 'compact' ? 'mini' : page?.density.value === 'relaxed' ? 'medium' : 'small',
  columns: ((props.config?.columns || []) as DisplayColumn[]).map((column, index) => {
    const { width: configuredWidth, ...rest } = column
    const actionWidth = customOperationWidths.value[index] || configuredWidth || 120
    return { ...rest, minWidth: column.minWidth || configuredWidth || 120, ...(column.title === '操作' ? { className: [column.className, 'hr-table-actions', `hr-action-column-${index}`].filter(Boolean).join(' '), width: actionWidth, minWidth: actionWidth } : {}), visible: column.visible !== false && !page?.hidden.value.includes(column.field || '') }
  }),
}))
</script>
<template><div ref="host" class="hr-auto-table"><ZZTable v-bind="$attrs" :config="config"><template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope || {}" /></template></ZZTable></div></template>

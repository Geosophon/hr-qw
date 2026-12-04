import { ElTable, ElTableColumn } from 'element-plus'
import { cloneVNode, defineComponent, Fragment, h, inject, isVNode, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch, type VNode } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { pagePresentationKey, type DisplayColumn } from './presentation'
import { actionColumnWidth } from './actionColumnWidth'
function flatten(nodes: VNode[]): VNode[] {
  return nodes.flatMap(node => node.type === Fragment && Array.isArray(node.children) ? node.children.filter(isVNode).flatMap(child => flatten([child])) : [node])
}
export default defineComponent({
  name: 'HrEomNativeTable', inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const page = inject(pagePresentationKey, undefined)
    const { width } = useWindowSize()
    const table = ref<{ $el: HTMLElement }>()
    const operationWidth = ref<number>()
    let observer: MutationObserver | undefined, frame = 0
    function measureOperations() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const cells = table.value?.$el.querySelectorAll('td.hr-table-actions')
        const measured = cells && actionColumnWidth(cells)
        if (measured && operationWidth.value !== measured) operationWidth.value = measured
      })
    }
    onMounted(() => {
      observer = new MutationObserver(measureOperations)
      if (table.value?.$el) observer.observe(table.value.$el, { childList: true, subtree: true, characterData: true })
      measureOperations()
    })
    onUpdated(() => { void nextTick(measureOperations) })
    watch(width, measureOperations)
    onBeforeUnmount(() => { observer?.disconnect(); cancelAnimationFrame(frame) })
    return () => {
      const children = flatten(slots.default?.() || [])
      if (page) {
        const columns: DisplayColumn[] = children.filter(node => node.type === ElTableColumn && node.props?.prop)
          .map(node => ({ field: String(node.props!.prop), title: String(node.props!.label || node.props!.prop) }))
        if (JSON.stringify(page.columns.value) !== JSON.stringify(columns)) page.columns.value = columns
      }
      const visible = children.filter(node => !node.props?.prop || !page?.hidden.value.includes(String(node.props.prop)))
      return h(ElTable, { ...attrs, ref: table, ...(page ? { border: false, size: page.density.value === 'compact' ? 'small' : page.density.value === 'relaxed' ? 'large' : 'default' } : {}) }, {
        ...slots, default: () => visible.map(node => node.type === ElTableColumn ? cloneVNode(node, { showOverflowTooltip: true, ...(node.props?.label === '操作' ? { className: [node.props.className, 'hr-table-actions'].filter(Boolean).join(' '), ...(operationWidth.value ? { width: operationWidth.value, minWidth: operationWidth.value } : {}) } : {}), ...(width.value <= 720 && node.props?.fixed ? { fixed: false } : {}) }) : node),
      })
    }
  },
})

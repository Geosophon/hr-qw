import { ElButton, ElForm, ElFormItem, ElIcon } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'
import { cloneVNode, defineComponent, Fragment, h, isVNode, ref, type VNode, type Slots } from 'vue'

function flatten(nodes: unknown[]): VNode[] {
  return nodes.flatMap(node => !isVNode(node) ? [] : node.type === Fragment && Array.isArray(node.children) ? flatten(node.children) : [node])
}

/** Preserve the platform's native form and action VNodes; change presentation only. */
export default defineComponent({
  name: 'HrEomConditions',
  setup(_, { slots }) {
    const expanded = ref(false)
    return () => (slots.default?.() || []).map(node => {
      if (node.type !== ElForm || !node.children || typeof node.children !== 'object' || Array.isArray(node.children)) return node
      const originalSlots = node.children as Slots
      const children = flatten(originalSlots.default?.() || [])
      const fields = children.filter(child => child.type === ElFormItem)
      if (!fields.length) return node
      const actions = children.filter(child => child.type === ElButton)
        .sort((a, b) => Number(a.props?.type === 'primary') - Number(b.props?.type === 'primary'))
      const groups: VNode[] = []
      for (let index = 0; index < fields.length; index += 2) groups.push(h('div', { class: 'mobile-filter-group' }, fields.slice(index, index + 2)))
      const form = cloneVNode(node, { inline: false, labelPosition: 'top', class: 'hr-native-condition-form' })
      form.children = { ...originalSlots, default: () => [h('div', { class: ['mobile-filter-layout feature-filter-layout', { 'is-expanded': expanded.value }], style: { '--filter-groups': Math.min(groups.length || 1, expanded.value ? 3 : 2) } }, [
        ...groups, h('div', { class: 'mobile-filter-actions' }, [h('div', {}, actions)]),
      ])] }
      return h('div', { class: 'hr-eom-condition' }, [form, groups.length > 1 ? h('button', { type: 'button', class: ['mobile-filter-expand', { 'is-only-narrow': groups.length === 2 }], 'aria-expanded': expanded.value, onClick: () => { expanded.value = !expanded.value } }, [expanded.value ? '收起筛选' : '展开筛选', h(ElIcon, null, () => h(ArrowDown, { class: { 'is-expanded': expanded.value } }))]) : null])
    })
  },
})

<script setup lang="ts">
import { FormConfig, ZZForm } from '@skzz/components-base'
import { computed, inject, nextTick, ref, useAttrs } from 'vue'
import { Search, ArrowDown } from '@element-plus/icons-vue'
import { pagePresentationKey } from './presentation'
defineOptions({ inheritAttrs: false })
const props = defineProps<{ inline?: boolean; formConfig?: FormConfig; modelValue?: Record<string, unknown> }>()
const emit = defineEmits<{ 'update:modelValue': [value: Record<string, unknown>] }>()
const attrs = useAttrs(), presentation = inject(pagePresentationKey, undefined), original = ref<InstanceType<typeof ZZForm>>()
const expanded = ref(false)
const isFilter = computed(() => !!presentation && props.inline === true)
const groups = computed(() => {
  const fields = (props.formConfig?.configs || []).flatMap(row => row.formItems || []).filter(field => !field.isHidden)
  const result: FormConfig[] = []
  for (let index = 0; index < fields.length; index += 2) {
    result.push(FormConfig.fromRows([{ formItems: fields.slice(index, index + 2).map(field => ({ ...field, span: 12 })) }]))
  }
  return result
})
function call(handler: unknown, ...args: unknown[]) {
  if (Array.isArray(handler)) handler.forEach(fn => call(fn, ...args))
  else if (typeof handler === 'function') handler(...args)
}
function search() { call(attrs.onSubmit || attrs.onChange, props.modelValue) }
async function reset() { emit('update:modelValue', {}); await nextTick(); call(attrs.onReset) }
// Editing forms keep their original component and public validation API.
defineExpose({
  submit: () => original.value?.submit(), reset: () => original.value?.reset(), back: () => original.value?.back(),
  validate: () => original.value?.validate(), validateField: (field: string) => original.value?.validateField(field),
  resetFields: () => original.value?.resetFields(), clearValidate: (field?: string) => original.value?.clearValidate(field),
})
</script>
<template>
  <div v-if="isFilter" class="hr-eom-condition">
    <div class="mobile-filter-layout feature-filter-layout" :class="{ 'is-expanded': expanded }" :style="{ '--filter-groups': Math.min(groups.length || 1, expanded ? 3 : 2) }">
      <div v-for="(group, index) in groups" :key="index" class="mobile-filter-group">
        <ZZForm v-bind="attrs" :model-value="modelValue" :form-config="group" :inline="false" :hidden-submit="true" :show-reset="false" label-position="top" @update:model-value="emit('update:modelValue', $event)" @submit="search"><template #btns><span /></template><template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope || {}" /></template></ZZForm>
      </div>
      <div class="mobile-filter-actions"><div><button class="mobile-reset-link" @click="reset">重置条件</button><button class="button button--primary" @click="search"><el-icon><Search /></el-icon>查询</button></div></div>
    </div>
    <button v-if="groups.length > 1" class="mobile-filter-expand" :class="{ 'is-only-narrow': groups.length === 2 }" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起筛选' : '展开筛选' }}<el-icon><ArrowDown :class="{ 'is-expanded': expanded }" /></el-icon></button>
  </div>
  <ZZForm v-else ref="original" v-bind="{ ...attrs, ...props }" @update:model-value="emit('update:modelValue', $event)"><template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope || {}" /></template></ZZForm>
</template>

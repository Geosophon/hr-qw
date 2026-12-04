<script setup lang="ts">
import { computed, ref } from 'vue'
import { ZZButton } from '@skzz/components-base'
import type { Row } from '@skzz/libs-base'
import { withActionIcon } from './actionIcons'
defineOptions({ inheritAttrs: false })
const props = defineProps<{ btn?: Row }>()
const button = computed(() => {
  if (!props.btn) return
  const value = withActionIcon(props.btn)
  // Use Element Plus state colors instead of legacy blue-on-blue preview metadata.
  return value.buttonId === 'preview' ? { ...value, color: '', bgColor: '', style: '' } : value
})
const inner = ref<InstanceType<typeof ZZButton>>()
defineExpose({
  openModal: () => inner.value?.openModal(),
  closeModal: () => inner.value?.closeModal(),
})
</script>
<template><ZZButton ref="inner" v-bind="$attrs" :btn="button"><template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope || {}" /></template></ZZButton></template>

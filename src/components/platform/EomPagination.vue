<script setup lang="ts">
import { Pagination } from '@skzz/components-base'
import { inject, watch } from 'vue'
import { pagePresentationKey } from './presentation'
defineOptions({ inheritAttrs: false })
const props = defineProps<{ config?: { count?: number; total?: number; [key: string]: unknown } }>()
const page = inject(pagePresentationKey, undefined)
watch(() => props.config, config => { if (page) page.count.value = config?.count ?? config?.total }, { immediate: true, deep: true })
</script>
<template><Pagination v-if="(config?.count || 0) > 0" v-bind="$attrs" :config="config" /><el-pagination v-else :total="0" :current-page="1" :page-size="20" layout="total, prev, pager, next" /></template>

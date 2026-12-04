<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useMenuStore } from '@skzz/libs-base'
import { ArrowRight } from '@element-plus/icons-vue'
import { menuTrail, normalizeMenus, type NavigationSource } from '../../navigation'
const route = useRoute()
const menus = useMenuStore()
const trail = computed(() => menuTrail(normalizeMenus((menus.getMenuTree || []) as NavigationSource[]), String(route.meta.menuId || ''), route.path))
const title = computed(() => trail.value.at(-1)?.title || String(route.meta.title || '系统管理'))
const breadcrumbs = computed(() => trail.value.length ? trail.value : [{ id: route.path, title: title.value }])
</script>
<template>
  <header class="primary-compact-heading hr-business-heading">
    <div>
      <nav class="page-breadcrumb" aria-label="面包屑">
        <template v-for="(item, index) in breadcrumbs" :key="item.id">
          <el-icon v-if="index" aria-hidden="true"><ArrowRight /></el-icon>
          <span :aria-current="index === breadcrumbs.length - 1 ? 'page' : undefined">{{ item.title }}</span>
        </template>
      </nav>
      <div class="primary-compact-heading__title-row"><h1>{{ title }}</h1><div v-if="$slots.description" class="primary-compact-heading__description"><slot name="description" /></div></div>
    </div>
    <div class="hr-business-heading__actions"><slot /></div>
  </header>
</template>
<style scoped>
.page-breadcrumb{flex-wrap:wrap}
</style>

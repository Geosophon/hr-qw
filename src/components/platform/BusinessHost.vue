<script setup lang="ts">
import { onBeforeUnmount, onMounted, provide, ref, shallowRef, type Component } from 'vue'
import { QuestionFilled } from '@element-plus/icons-vue'
import { refreshBusinessKey } from './presentation'
import BusinessHeading from './BusinessHeading.vue'
const props = defineProps<{ business: Component; standaloneHeading?: boolean }>()
const revision = ref(0)
const host = ref<HTMLElement>()
const organizationTitle = shallowRef<HTMLElement | null>(null)
let titleObserver: MutationObserver | undefined
function refresh() { revision.value++ }
provide(refreshBusinessKey, refresh)
onMounted(() => {
  window.addEventListener('hr:refresh-page', refresh)
  if (!props.standaloneHeading || !host.value) return
  // The public organization component loads asynchronously and remounts on refresh.
  const syncTitle = () => {
    organizationTitle.value = host.value?.querySelector('.organization-page .tree-panel > .panel-header h3') ?? null
  }
  titleObserver = new MutationObserver(syncTitle)
  titleObserver.observe(host.value, { childList: true, subtree: true })
  syncTitle()
})
onBeforeUnmount(() => {
  window.removeEventListener('hr:refresh-page', refresh)
  titleObserver?.disconnect()
})
</script>
<template>
  <section ref="host" class="hr-business-host" :class="{ 'hr-business-host--standalone': props.standaloneHeading }">
    <BusinessHeading v-if="standaloneHeading" />
    <KeepAlive :max="1"><component :is="business" :key="revision" /></KeepAlive>
    <Teleport v-if="organizationTitle" :to="organizationTitle">
      <el-tooltip content="拖拽节点可调整顺序与层级" placement="top">
        <button type="button" class="organization-help" aria-label="组织机构拖拽说明">
          <QuestionFilled aria-hidden="true" />
        </button>
      </el-tooltip>
    </Teleport>
  </section>
</template>

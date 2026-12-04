<script setup lang="ts">
import {computed} from 'vue'
import type {Row} from '@skzz/libs-base'
import {conclusionSummary} from './conclusionSummary'
const props=defineProps<{detail:Row}>()
const emit=defineEmits<{navigate:[target:string]}>()
const links=computed(()=>conclusionSummary(props.detail))
</script>
<template>
 <nav class="conclusion-summary hr-detail-section" aria-label="初筛与面试结论">
  <h3>初筛与面试结论</h3>
  <ul><li v-for="link in links" :key="link.target"><a :href="'#'+link.target" @click.prevent="emit('navigate',link.target)">{{link.text}}</a></li></ul>
 </nav>
</template>
<style scoped>
.conclusion-summary h3{font-size:16px;margin:0 0 12px}.conclusion-summary ul{list-style:none;margin:0;padding:0}.conclusion-summary li+li{margin-top:10px}.conclusion-summary a{color:var(--el-color-primary);font-size:14px;line-height:1.8;overflow-wrap:anywhere;text-decoration:underline;text-underline-offset:3px}.conclusion-summary a:hover{color:var(--el-color-primary-light-3)}.conclusion-summary a:focus-visible{outline:2px solid var(--el-color-primary);outline-offset:3px;border-radius:2px}
</style>

<script setup lang="ts">
import type {Row} from '@skzz/libs-base'
defineProps<{row:Row}>()
const emit=defineEmits<{open:[row:Row]}>()
</script>
<template>
 <div class="offer-list-actions">
  <zz-button menu-id="offerList" :btn="{buttonId:'detail',label:'详情',link:true,text:true}" :handler="()=>emit('open',row)"/>
  <zz-button v-if="row.canApprove===true" menu-id="offerList" :btn="{buttonId:'approve',label:'审批',link:true,text:true}" :handler="()=>emit('open',row)"/>
 </div>
</template>
<style scoped>
.offer-list-actions{display:flex;align-items:center;gap:8px;white-space:nowrap}.offer-list-actions :deep(.el-button){height:24px;margin:0;padding:4px 6px;font-size:12px;font-weight:500}
</style>

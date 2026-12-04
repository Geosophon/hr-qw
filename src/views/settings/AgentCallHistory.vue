<script setup lang="ts">
import {computed} from 'vue'
import type {Row} from '@skzz/libs-base'
import AgentCallRecord from './AgentCallRecord.vue'
const props=defineProps<{history?:Row;busy?:boolean}>(),emit=defineEmits<{refresh:[page:number]}>()
const rows=computed<Row[]>(()=>props.history?.datas||[])
</script>
<template><section class="agent-call-history" aria-label="智能体调用记录"><header><div><h3>调用记录</h3><small>业务调用、发布校验和交互调试均保存在这里。</small></div><el-button :loading="busy" @click="emit('refresh',history?.page||1)">刷新记录</el-button></header><el-empty v-if="!rows.length" description="暂无调用记录"/><AgentCallRecord v-for="call in rows" :key="call.id" :call="call"/><el-pagination v-if="history?.total" :current-page="history.page" :page-size="history.pageSize" :total="history.total" layout="total, prev, pager, next" @current-change="emit('refresh',$event)"/></section></template>
<style scoped>.agent-call-history{margin-top:24px}.agent-call-history>header{display:flex;align-items:center;justify-content:space-between;gap:16px}.agent-call-history h3{margin:0 0 8px}.agent-call-history small{font-size:12px;color:#64748b;line-height:1.6}</style>

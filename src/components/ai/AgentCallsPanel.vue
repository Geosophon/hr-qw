<script setup lang="ts">
import {ref,watch} from 'vue'
import {getSessionId,type Row} from '@skzz/libs-base'
import {getBusinessBaseUrl} from '@/service'
import AgentCallLive from './AgentCallLive.vue'
const props=defineProps<{target:Row;title?:string;business?:boolean;defaultOpen?:boolean}>()
const open=ref(!!props.defaultOpen)
watch(()=>props.defaultOpen,value=>{if(value)open.value=true})
</script>
<template><details :open="open" class="agent-calls-panel" @toggle="open=($event.target as HTMLDetailsElement).open"><summary>{{title||'智能体调用过程与记录'}} · {{open?'收起':'展开'}}</summary><AgentCallLive v-if="open" :url="getBusinessBaseUrl().replace(/\/$/,'')+'/agent-calls/stream'" :headers="{sessionId:getSessionId()||'',applicationId:'hr',clientId:'qw'}" :target="target" :business="business"/></details></template>
<style scoped>.agent-calls-panel{margin:16px 0;border:1px solid var(--el-border-color-lighter);border-radius:8px;padding:12px}.agent-calls-panel>summary{color:var(--el-color-primary);cursor:pointer;font-size:14px;line-height:1.7}</style>

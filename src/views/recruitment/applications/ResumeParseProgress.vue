<script setup lang="ts">
import {getSessionId} from '@skzz/libs-base'
import {getBusinessBaseUrl} from '@/service'
import AgentCallLive from '../../../components/ai/AgentCallLive.vue'
defineProps<{intakeId:string;parseId:string;parseRevision:number}>()
</script>
<template><AgentCallLive :url="getBusinessBaseUrl().replace(/\/$/,'')+'/agent-calls/stream'" :headers="{sessionId:getSessionId()||'',applicationId:'hr',clientId:'qw'}" :target="{scope:'offline',id:intakeId,parseId,parseRevision}" business/></template>

<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import {ref,watch} from 'vue'
import {useRoute} from 'vue-router'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
const route=useRoute(),service=useDataService('meetingCopyView'),record=ref<Row>(),error=ref(''),busy=ref(false)
let seq=0
async function load(){const token=++seq;busy.value=true;record.value=undefined;error.value='';try{const r:any=dataset(await service.button('detail').query({'meetingArrangement.copyDetail':{sendId:String(route.params.sendId)}}),'meetingArrangement.copyDetail');if(token===seq)record.value=r?.data??r}catch(e){if(token===seq)error.value=e instanceof Error?e.message:'抄送安排读取失败'}finally{if(token===seq)busy.value=false}}
function time(v:unknown){return v?new Date(String(v)).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—'}
watch(()=>route.params.sendId,load,{immediate:true})
</script>
<template><section v-loading="busy" class="meeting-copy-detail"><h2>会议安排-抄送</h2><el-alert v-if="error" :title="error" type="error" :closable="false"/><el-button v-if="error" @click="load">重新加载</el-button><template v-if="record"><el-alert v-if="!record.active" title="此安排已变更或失效，请以最新安排为准" type="warning" :closable="false"/><h3>{{record.jobTitle}} · {{record.candidateName}}</h3><p>第{{record.roundNo}}轮 · {{interviewTime(record.startAt)}} — {{interviewTime(record.endAt)}}</p><p>面试方式：{{record.meetingMode==='offline'?'线下':'线上'}}</p><p v-if="record.meetingAddress" class="address">{{record.meetingAddress}}</p><a v-if="record.active&&record.meetingUrl" :href="record.meetingUrl" target="_blank" rel="noopener noreferrer">查看会议入口</a></template></section></template>
<style scoped>.meeting-copy-detail{padding:24px;background:white}.address{white-space:pre-wrap;overflow-wrap:anywhere}</style>

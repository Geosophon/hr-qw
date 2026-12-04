<script setup lang="ts">
import {computed} from 'vue'
import type {Row} from '@skzz/libs-base'
import {Check} from '@element-plus/icons-vue'
import {approvalSteps} from './approvalTimeline'
const props=defineProps<{detail:Row}>()
const steps=computed(()=>approvalSteps(props.detail))
function stamp(value:unknown){if(!value)return '';const date=new Date(String(value));return Number.isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)}
</script>
<template>
 <ol class="approval-timeline" aria-label="Offer审批流程">
  <li v-for="step in steps" :key="step.key" :class="['approval-step',step.kind]" :aria-current="step.kind==='active'?'step':undefined">
   <span class="step-marker" aria-hidden="true"><el-icon v-if="step.kind==='done'"><Check/></el-icon><span v-else class="step-dot"/></span>
   <div class="step-main"><div class="step-heading"><strong>{{step.title}}</strong><span class="step-state">{{step.status}}</span></div><p class="step-people">{{step.people}}</p><p v-if="step.target" class="step-people">{{step.target}}</p><p v-if="step.opinion" class="step-opinion">{{step.opinion}}</p><time v-if="step.time" class="step-time">{{stamp(step.time)}}</time></div>
  </li>
 </ol>
</template>
<style scoped>
.approval-timeline{list-style:none;margin:22px 0 8px;padding:0;max-width:760px}.approval-step{position:relative;display:flex;gap:14px;padding:0 0 28px;min-width:0}.approval-step:last-child{padding-bottom:4px}.approval-step:not(:last-child)::before{content:'';position:absolute;top:22px;bottom:1px;left:10px;width:2px;background:#edf0f5}.step-marker{position:relative;display:flex;align-items:center;justify-content:center;flex:0 0 22px;height:22px;border-radius:50%;background:#a0a7b4;color:white;margin-top:1px}.step-dot{width:6px;height:6px;border-radius:50%;background:white}.done .step-marker{background:#10b981}.active .step-marker{background:#2962ff;box-shadow:0 0 0 4px #e7edff}.warning .step-marker{background:#e6a23c}.step-main{min-width:0;flex:1}.step-heading{display:flex;justify-content:space-between;align-items:baseline;gap:16px;line-height:24px}.step-heading strong{color:#273244;font-size:14px;font-weight:600}.step-state,.step-time{font-size:12px;color:#929bab}.active .step-state{color:#2962ff}.warning .step-state{color:#b7791f}.step-people{font-size:13px;color:#7a8495;margin:4px 0;overflow-wrap:anywhere}.step-opinion{margin:8px 0;font-size:13px;line-height:1.7;color:#4b5563;white-space:pre-wrap;overflow-wrap:anywhere}.step-time{display:block;margin-top:5px}@media(max-width:480px){.step-heading{gap:8px}.step-state{flex-shrink:0}.approval-step{gap:12px}}
</style>

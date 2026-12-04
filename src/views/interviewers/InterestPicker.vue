<script setup lang="ts">
import type {Row} from '@skzz/libs-base'
defineProps<{open:boolean;people:Row[];choose:boolean}>()
const emit=defineEmits<{'update:open':[boolean];select:[Row|undefined]}>()
</script>
<template><el-dialog :model-value="open" :title="choose?'选择有意愿的面试官':'面试意愿'" width="min(600px,94vw)" append-to-body @update:model-value="emit('update:open',$event)"><el-empty v-if="!people.length" description="暂无有效面试意愿"/><div v-for="person in people" :key="String(person.employeeId)" class="interest-person"><div><strong>{{person.employeeName}}</strong><p>可面试职位：{{person.jobNames||'未配置'}}</p><p v-if="person.unavailableReason">{{person.unavailableReason}}</p></div><el-button v-if="choose" type="primary" link :disabled="!person.canSelect" @click="emit('select',person)">选择并安排</el-button></div><template #footer><el-button @click="emit('update:open',false)">关闭</el-button><el-button v-if="choose" type="primary" @click="emit('select',undefined)">忽略，按原流程匹配</el-button></template></el-dialog></template>
<style scoped>.interest-person{display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--el-border-color-light)}p{margin:6px 0;color:var(--el-text-color-secondary)}</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import ResumeValueEditor from './ResumeValueEditor.vue'
import ResumeDataView from './ResumeDataView.vue'
import { resumeParts, fieldSeeds, resumeFields, type ResumeData, type ResumeValue } from '../../domain/resumeData'
const props=defineProps<{modelValue:ResumeData;disabled?:boolean}>(),emit=defineEmits<{'update:modelValue':[value:ResumeData]}>()
const active=ref(['baseInfo','jobIntent','education'])
const fields=computed(()=>resumeFields(props.modelValue))
const labels:Record<string,string>={name:'姓名',gender:'性别',phone:'电话',education:'学历',school:'学校',major:'专业',experience:'工作经验',targetJob:'目标岗位',location:'意向地点',salaryMin:'薪资下限',salaryMax:'薪资上限'}
function seed(key:string){return key==='jobIntent'?{...fieldSeeds.jobIntent,salaryMin:fields.value.salaryMin,salaryMax:fields.value.salaryMax}:fieldSeeds[key]}
const display=(value:ResumeValue)=>value==null||value===''?'未提供':Array.isArray(value)?value.join('、'):String(value)
function change(key:string,value:ResumeValue){emit('update:modelValue',{...props.modelValue,[key]:value})}
</script>
<template><ResumeDataView v-if="disabled" :model-value="modelValue"/><div v-else class="resume-data-editor"><dl class="resume-facts"><div v-for="(label,key) in labels" :key="key"><dt>{{label}}</dt><dd>{{display(fields[key])}}</dd></div></dl><el-form label-position="top"><el-collapse v-model="active"><el-collapse-item v-for="(title,key) in resumeParts" :key="key" :title="title" :name="key"><ResumeValueEditor :model-value="modelValue[key]" :path="key" :disabled="disabled" :seed="seed(key)" :item-seed="key==='skills'?'':fieldSeeds[key]" @update:model-value="change(key,$event)"/></el-collapse-item></el-collapse></el-form></div></template>
<style scoped>.resume-data-editor{width:100%}.resume-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 20px;margin:16px 0 24px;padding:16px;background:#f8fafc;border-radius:8px}.resume-facts dt{color:#64748b;font-size:12px;margin-bottom:5px}.resume-facts dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;color:#334155}.resume-data-editor :deep(.el-collapse-item__header){font-weight:600}.resume-data-editor :deep(.el-collapse-item__content){padding:12px 0 18px}@media(max-width:720px){.resume-facts{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}}</style>

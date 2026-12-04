<script setup lang="ts">
import {computed,ref} from 'vue'
import type {Row} from '@skzz/libs-base'
import InterviewEvaluationAI from './InterviewEvaluationAI.vue'
import {applyGeneratedEvaluation,type EvaluationAIContext} from './evaluationAI'
import {evaluationFactors,evaluationRecommendations,evaluationLevelGroups,evaluationLevels,evaluationSalaryPeriods,evaluationSalaryText,parseEvaluationDetails} from './evaluationTemplate'
const props=defineProps<{modelValue:Row,disabled?:boolean,ai?:EvaluationAIContext}>()
const emit=defineEmits<{(event:'update:modelValue',value:Row):void;(event:'generating',value:boolean):void}>()
const generating=ref(false)
function generationBusy(value:boolean){generating.value=value;emit('generating',value)}
function applyEvaluation(value:Row){emit('update:modelValue',applyGeneratedEvaluation(props.modelValue,value))}
const details=computed(()=>parseEvaluationDetails(props.modelValue.evaluationDetails))
function update(key:string,value:unknown){emit('update:modelValue',{...props.modelValue,[key]:value})}
function updateDetail(key:string,value:unknown){update('evaluationDetails',{...details.value,[key]:value})}
function updateSalary(key:string,value:unknown){update('evaluationDetails',{...details.value,[key]:value,suggestedSalary:''})}
function stamp(raw:unknown){if(!raw)return '—';const date=new Date(String(raw));return isNaN(date.getTime())?String(raw):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)}
const identity=[{key:'candidateName',label:'应聘人姓名',max:200},{key:'gender',label:'性别',max:40},{key:'age',label:'年龄',max:40},{key:'jobTitle',label:'应聘职位',max:200},{key:'workYears',label:'工作年限',max:200}]
</script>
<template>
<InterviewEvaluationAI v-if="ai&&modelValue.state!=='submitted'" :context="ai" :disabled="disabled" @busy="generationBusy" @generated="applyEvaluation"/>
<el-form label-position="top" :disabled="disabled||generating" class="interview-evaluation-form">
  <template v-if="details.version">
    <h3>应聘人及岗位信息</h3>
    <div class="evaluation-grid"><el-form-item v-for="field in identity" :key="field.key" :label="field.label"><el-input :model-value="details[field.key]" :maxlength="field.max" @update:model-value="updateDetail(field.key,$event)"/></el-form-item></div>
    <el-form-item label="岗位职责（入职后的工作内容，不是JD）" required><el-input :model-value="details.jobResponsibilities" type="textarea" :rows="4" maxlength="4000" show-word-limit placeholder="请填写入职后实际承担的工作内容" @update:model-value="updateDetail('jobResponsibilities',$event)"/></el-form-item>
    <h3>个人基本素质及专业知识评价</h3>
    <el-form-item v-for="(factor,index) in evaluationFactors" :key="factor.key" :label="`${index+1}、${factor.label}`" required><el-input :model-value="details[factor.key]" type="textarea" :rows="2" maxlength="2000" show-word-limit placeholder="请填写面试观察及具体依据" @update:model-value="updateDetail(factor.key,$event)"/></el-form-item>
  </template>
  <h3>评价结果及建议</h3>
  <el-form-item label="评价结果" required><el-radio-group :model-value="modelValue.recommendation" class="evaluation-options" @update:model-value="update('recommendation',$event)"><el-radio v-for="option in evaluationRecommendations" :key="option.value" :value="option.value">{{option.label}}</el-radio><el-radio v-if="disabled&&['pass','hold','review'].includes(modelValue.recommendation)" :value="modelValue.recommendation">{{({pass:'通过',hold:'历史建议：待议',review:'历史建议：复核'} as Record<string,string>)[modelValue.recommendation]}}</el-radio></el-radio-group></el-form-item>
  <p v-if="!disabled&&modelValue.recommendation==='reserve'" class="evaluation-note">储备将保留候选人，等待HR后续决定。</p>
  <template v-if="details.version"><div class="evaluation-grid evaluation-suggestions"><el-form-item label="建议职级"><el-input v-if="disabled" :model-value="details.suggestedLevel" disabled/><el-select v-else :model-value="details.suggestedLevel" clearable filterable placeholder="请选择职级" @update:model-value="updateDetail('suggestedLevel',$event)"><el-option v-if="details.suggestedLevel&&!evaluationLevels.includes(details.suggestedLevel)" :label="`${details.suggestedLevel}（历史值，请重新选择）`" :value="details.suggestedLevel" disabled/><el-option-group v-for="group in evaluationLevelGroups" :key="group.label" :label="group.label"><el-option v-for="level in group.levels" :key="level" :label="level" :value="level"/></el-option-group></el-select></el-form-item><el-form-item label="建议薪资（元）"><el-input v-if="disabled" :model-value="evaluationSalaryText(details)" disabled/><template v-else><div class="evaluation-salary"><el-input-number :model-value="details.suggestedSalaryAmount" :min="0.01" :max="999999999.99" :precision="2" :step="1000" controls-position="right" placeholder="请输入金额" aria-label="建议薪资金额（元）" @update:model-value="updateSalary('suggestedSalaryAmount',$event)"/><el-select :model-value="details.suggestedSalaryPeriod" clearable placeholder="薪资单位" aria-label="建议薪资单位" @update:model-value="updateSalary('suggestedSalaryPeriod',$event)"><el-option v-for="period in evaluationSalaryPeriods" :key="period.value" :label="period.label" :value="period.value"/></el-select></div><p v-if="details.suggestedSalary&&details.suggestedSalaryAmount==null" class="evaluation-note">历史建议薪资：{{details.suggestedSalary}}。重新填写后更新。</p></template></el-form-item></div></template>
  <el-form-item label="综合评语" required><el-input :model-value="modelValue.content" type="textarea" :rows="4" maxlength="10000" show-word-limit @update:model-value="update('content',$event)"/></el-form-item>
  <el-form-item label="评分（0–10分）" :required="!disabled"><el-input-number :model-value="modelValue.score" :min="0" :max="10" :step="0.1" :precision="1" placeholder="请输入评分" @update:model-value="update('score',$event)"/></el-form-item>
  <template v-if="details.version"><h3>评价人信息</h3><div class="evaluation-grid"><el-form-item label="评价人姓名"><el-input :model-value="details.evaluatorName" disabled/></el-form-item><el-form-item label="职务"><el-input :model-value="details.evaluatorTitle" maxlength="200" @update:model-value="updateDetail('evaluatorTitle',$event)"/></el-form-item><el-form-item label="面试时间"><span>{{stamp(details.interviewTime)}}</span></el-form-item></div></template>
</el-form>
</template>
<style scoped>
.interview-evaluation-form h3{font-size:15px;margin:20px 0 16px;color:var(--el-text-color-primary)}.interview-evaluation-form h3:first-child{margin-top:0}.evaluation-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 16px}.evaluation-suggestions{grid-template-columns:repeat(2,minmax(0,1fr))}.evaluation-salary{display:grid;grid-template-columns:minmax(0,1fr) 110px;gap:8px;width:100%}.evaluation-salary :deep(.el-input-number){width:100%}.evaluation-options{display:flex;flex-wrap:wrap;gap:4px 20px}.evaluation-options :deep(.el-radio){margin-right:0}.evaluation-note{color:var(--el-text-color-secondary);font-size:13px;margin:0 0 16px}.interview-evaluation-form :deep(.el-form-item__content){min-width:0}.interview-evaluation-form :deep(.el-textarea.is-disabled .el-textarea__inner),.interview-evaluation-form :deep(.el-input.is-disabled .el-input__inner){color:var(--el-text-color-regular);-webkit-text-fill-color:var(--el-text-color-regular)}@media(max-width:720px){.evaluation-grid{grid-template-columns:1fr}.evaluation-options{align-items:flex-start}.evaluation-options :deep(.el-radio){width:calc(50% - 10px)}}
</style>

<script setup lang="ts">
import type {Question} from '@/domain/interviewQuestions'
import {questionMinutes} from '@/domain/interviewQuestions'
defineProps<{question:Question;disabled?:boolean}>()
const emit=defineEmits<{change:[];minutes:[value:number|undefined]}>()
</script>
<template>
  <el-form label-position="top" :disabled="disabled" class="interview-question-editor">
    <el-form-item label="题干">
      <el-input v-model="question.text" type="textarea" :autosize="{minRows:2,maxRows:6}" maxlength="4000" @input="emit('change')"/>
    </el-form-item>
    <el-form-item label="参考答案 / 评分要点">
      <el-input v-model="question.reference" type="textarea" :autosize="{minRows:3,maxRows:12}" maxlength="12000" @input="emit('change')"/>
    </el-form-item>
    <el-form-item label="建议用时（分钟）">
      <el-input-number :model-value="questionMinutes(question.seconds)" :min="0.5" :max="30" :step="0.5" :precision="1" controls-position="right" @change="emit('minutes',$event)"/>
    </el-form-item>
  </el-form>
</template>
<style scoped>
.interview-question-editor :deep(.el-textarea__inner){line-height:1.8}
.interview-question-editor :deep(.el-form-item:last-child){margin-bottom:0}
</style>

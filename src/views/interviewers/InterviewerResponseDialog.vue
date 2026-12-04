<script setup lang="ts">
import {ref,watch} from 'vue'
import {ElMessage} from 'element-plus'
const props=defineProps<{open:boolean;type:'reject'|'recommend';options:{value:string;label:string}[];busy:boolean}>()
const emit=defineEmits<{'update:open':[value:boolean];submit:[value:{response:string;reason:string;recommendedInterviewerIds:string[]}]}>()
const reason=ref(''),people=ref<string[]>([])
watch(()=>props.open,open=>{if(open){reason.value='';people.value=[]}})
function submit(){if(props.busy)return;if(!reason.value.trim()){ElMessage.warning('请填写原因');return}emit('submit',{response:props.type,reason:reason.value.trim(),recommendedInterviewerIds:props.type==='recommend'?people.value:[]})}
</script>
<template>
  <el-dialog :model-value="open" :title="type==='reject'?'拒绝':'建议他人面试'" width="min(560px,94vw)" append-to-body :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @update:model-value="emit('update:open',$event)">
    <p>反馈将提交至面试安排，由 HR 处理后续安排。</p>
    <el-form label-position="top" :disabled="busy">
      <el-form-item label="原因" required><el-input v-model="reason" type="textarea" :rows="4" maxlength="1000" show-word-limit :placeholder="type==='reject'?'请说明认为简历不合格的原因':'请说明建议交由其他面试官或部门面试的原因'"/></el-form-item>
      <el-form-item v-if="type==='recommend'" label="推荐面试官（选填，可多选）"><el-select v-model="people" multiple filterable clearable :multiple-limit="30" placeholder="可不选，由 HR 安排" style="width:100%"><el-option v-for="person in options" :key="person.value" :value="person.value" :label="person.label"/></el-select></el-form-item>
    </el-form>
    <template #footer><el-button :disabled="busy" @click="emit('update:open',false)">取消</el-button><el-button type="primary" :loading="busy" @click="submit">提交反馈</el-button></template>
  </el-dialog>
</template>

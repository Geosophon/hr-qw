<script setup lang="ts">
import {ref,watch} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
const props=defineProps<{appointment:Row;modelValue:string[];disabled?:boolean}>()
const emit=defineEmits<{'update:modelValue':[value:string[]]}>()
const service=useDataService('appointmentList'),options=ref<Row[]>([]),busy=ref(false),error=ref('')
let sequence=0
async function load(keyword=''){const token=++sequence;busy.value=true;error.value='';try{const result:any=dataset(await service.button('detail').query({'meetingArrangement.recipients':{id:props.appointment.id,keyword,pageSize:50,selectedIds:props.modelValue}}),'meetingArrangement.recipients');if(token===sequence)options.value=result?.data??result??[]}catch(e){if(token===sequence)error.value=e instanceof Error?e.message:'人员读取失败'}finally{if(token===sequence)busy.value=false}}
watch(()=>props.appointment.id,()=>load(),{immediate:true})
</script>
<template><section class="meeting-copies"><h4>抄送人（选填）</h4><p>发送后自动为安排 HR 保留日程，提前15分钟提醒；已有面试官或抄送日程时不重复创建。</p><el-select :model-value="modelValue" @update:model-value="emit('update:modelValue',$event)" multiple filterable remote :remote-method="load" :loading="busy" :disabled="disabled" :multiple-limit="50" placeholder="搜索并选择员工" style="width:100%"><el-option v-for="person in options" :key="String(person.value)" :label="person.label" :value="String(person.value)"/></el-select><p>抄送人同样收到通知及日程，标题追加“-抄送”，仅可查看本次安排。</p><el-alert v-if="error" :title="error" type="error" :closable="false"/></section></template>
<style scoped>.meeting-copies{margin:16px 0}.meeting-copies p{font-size:13px;color:var(--el-text-color-secondary);line-height:1.6}</style>

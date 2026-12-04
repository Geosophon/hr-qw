<script setup lang="ts">
import { computed } from 'vue'
import { fieldLabels, type ResumeValue } from '../../domain/resumeData'
const props=defineProps<{modelValue:ResumeValue;path:string;disabled?:boolean;seed?:Record<string,ResumeValue>;itemSeed?:ResumeValue}>()
const emit=defineEmits<{'update:modelValue':[value:ResumeValue]}>()
const isArray=computed(()=>Array.isArray(props.modelValue)),isObject=computed(()=>!!props.modelValue&&typeof props.modelValue==='object'&&!isArray.value)
const alias:Record<string,string[]>={gender:['sex'],phone:['mobile','telephone'],targetJob:['position','desiredPosition','jobTitle'],location:['preferredLocation','locations','city'],school:['university','institution'],degree:['education','educationLevel','qualification'],salaryExpectation:['expectedSalary','salary']}
// Keep seeded fields in place when their first edit adds them to modelValue.
// Moving the focused input's DOM node would make the browser drop focus.
const keys=computed<string[]>((previous)=>{
 const existing=Object.keys(props.modelValue as Record<string,ResumeValue>||{})
 const available=[...new Set([...existing,...Object.keys(props.seed||{}).filter(key=>!alias[key]?.some(other=>existing.includes(other)))])]
 const retained=(previous||[]).filter(key=>available.includes(key))
 return [...retained,...available.filter(key=>!retained.includes(key))]
})
function label(key:string){if(key==='name'&&!props.path.startsWith('baseInfo'))return props.path.startsWith('projects')?'项目名称':props.path.startsWith('certificates')?'证书／成果名称':'名称';return fieldLabels[key]||key.replace(/([a-z])([A-Z])/g,'$1 $2')}
function changeKey(key:string,value:ResumeValue){emit('update:modelValue',{...(props.modelValue as Record<string,ResumeValue>),[key]:value})}
function changeItem(i:number,value:ResumeValue){emit('update:modelValue',(props.modelValue as ResumeValue[]).map((item,n)=>n===i?value:item))}
function add(){const value=props.itemSeed??(typeof (props.modelValue as ResumeValue[])[0]==='object'?{}:'');emit('update:modelValue',[...(props.modelValue as ResumeValue[]),JSON.parse(JSON.stringify(value))])}
function remove(i:number){emit('update:modelValue',(props.modelValue as ResumeValue[]).filter((_,n)=>n!==i))}
function numeric(value:string){const text=value.trim();emit('update:modelValue',!text?null:/^\d+(?:\.\d+)?$/.test(text)&&Number.isFinite(Number(text))?Number(text):text)}
const maxLength=computed(()=>props.path==='baseInfo.name'?80:/^baseInfo\.(phone|mobile|telephone)$/.test(props.path)?40:props.path==='baseInfo.email'?200:6000)
</script>
<template>
 <div v-if="isArray" class="resume-array"><p v-if="!(modelValue as ResumeValue[]).length" class="resume-empty">未提供</p><article v-for="(value,i) in modelValue as ResumeValue[]" :key="i" class="resume-array-item"><ResumeValueEditor :model-value="value" :path="path+'.'+i" :disabled="disabled" @update:model-value="changeItem(i,$event)"/><el-button v-if="!disabled" link type="danger" @click="remove(i)">删除该条</el-button></article><el-button v-if="!disabled&&(modelValue as ResumeValue[]).length<40" link type="primary" @click="add">＋ 添加一条</el-button></div>
 <div v-else-if="isObject" class="resume-object"><p v-if="!keys.length" class="resume-empty">未提供</p><el-form-item v-for="key in keys" :key="key" :label="label(key)"><ResumeValueEditor :model-value="(modelValue as Record<string,ResumeValue>)[key]??seed?.[key]??''" :path="path+'.'+key" :disabled="disabled" @update:model-value="changeKey(key,$event)"/></el-form-item></div>
 <el-input v-else-if="typeof modelValue==='number'||/\.(salaryMin|salaryMax|minSalary|maxSalary)$/.test(path)" :model-value="modelValue==null?'':String(modelValue)" :disabled="disabled" inputmode="decimal" :aria-label="path" placeholder="未注明请留空" @update:model-value="numeric"/>

 <el-switch v-else-if="typeof modelValue==='boolean'" :model-value="modelValue" :disabled="disabled" :aria-label="path" @update:model-value="emit('update:modelValue',!!$event)"/>
 <el-input v-else :model-value="modelValue==null?'':String(modelValue)" type="textarea" :autosize="{minRows:1,maxRows:6}" :maxlength="maxLength" :disabled="disabled" :aria-label="path" placeholder="未提供，可核对补充" @update:model-value="emit('update:modelValue',$event)"/>
</template>
<style scoped>.resume-object{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px;width:100%}.resume-object .el-form-item{min-width:0;margin-bottom:14px}.resume-object :deep(.el-form-item__content){display:block}.resume-array{width:100%}.resume-array-item{padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:12px}.resume-empty{color:#94a3b8;font-size:13px;margin:8px 0}.el-input-number{max-width:100%;width:100%}@media(max-width:720px){.resume-object{grid-template-columns:1fr}}</style>

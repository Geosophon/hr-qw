<script setup lang="ts">
import {onMounted,onActivated,ref} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import TimeWindows from './TimeWindows.vue'
import InterviewJobs from './InterviewJobs.vue'
import InterviewRounds from './InterviewRounds.vue'
const timeRef=ref<InstanceType<typeof TimeWindows>>()
const service=useDataService('myAvailability'),form=ref<Row>(),busy=ref(false),error=ref(''),notice=ref('')
function value(res:any,key:string){const d:any=dataset(res,key);return d?.data??d}
async function load(){busy.value=true;error.value='';notice.value='';try{const result=value(await service.button('search').query({'interviewer.mine':{}}),'interviewer.mine');form.value=result?.configured===false?undefined:result;notice.value=result?.configured===false?result.message:''}catch(e:any){form.value=undefined;error.value=e?.message||e?.msg||e?.response?.data?.msg||'面试设置读取失败，请刷新重试'}finally{busy.value=false}}
async function save(){if(!form.value||busy.value)return;if(timeRef.value?.validate()===false){ElMessage.error('请先修正一般可面试时间设置');return}busy.value=true;try{await service.button('save').exec({'interviewer.saveMine':{expectedRevision:form.value.revision,jobIds:form.value.jobIds,weeklyLimit:form.value.weeklyLimit,includedRounds:form.value.includedRounds,excludedRounds:form.value.excludedRounds,windows:form.value.windows,exceptions:form.value.exceptions}});await load();ElMessage.success('面试设置已保存')}catch(e:any){ElMessage.error(e.message||'面试设置未保存')}finally{busy.value=false}}
onMounted(load);onActivated(load)
</script>
<template><zz-page class="personal-time-page" list-title="面试设置" v-loading="busy"><template #btn><zz-button v-if="form" :btn="{buttonId:'save'}" :handler="save"/></template><template #description><p v-if="form" class="personal-time-hint">{{form.employeeName}} · 北京时间</p></template><template #top><el-alert v-if="error || notice" :title="error || notice" :type="error ? 'error' : 'info'" :closable="false"/></template><template #grid><section v-if="form" class="personal-time-card"><p>在这里维护本人可面试的具体职位、面试轮次、每周次数和时间安排，与 HR 在面试官管理中维护的是同一份设置。</p><el-form label-position="top"><div class="personal-preferences"><el-form-item label="可面试职位"><InterviewJobs v-model="form.jobIds" :options="form.jobs||[]"/></el-form-item><el-form-item label="每周最多面试次数"><el-input-number v-model="form.weeklyLimit" :min="1" :max="30" :step="1" step-strictly :precision="0" :value-on-clear="3" aria-label="每周最多面试次数"/></el-form-item></div></el-form><InterviewRounds v-model:included="form.includedRounds" v-model:excluded="form.excludedRounds"/><TimeWindows ref="timeRef" v-model="form"/></section></template></zz-page></template>
<style scoped>.personal-time-hint{font-size:13px;color:#94a3b8}.personal-time-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:20px}.personal-time-card>p{font-size:13px;color:#64748b;line-height:1.8}.personal-preferences{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:24px}@media(max-width:720px){.personal-preferences{grid-template-columns:minmax(0,1fr);gap:0}}</style>
<style scoped>
.personal-time-page :deep(.hr-shared-grid){overflow:auto}
</style>

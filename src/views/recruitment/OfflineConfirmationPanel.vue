<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import {computed,ref,watch} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import InterviewTimeSelector from '@/views/interviewers/InterviewTimeSelector.vue'
const props=defineProps<{modelValue:boolean;proposal:Row}>()
const emit=defineEmits<{ 'update:modelValue':[value:boolean];changed:[result:Row] }>()
const service=useDataService('appointmentList'),busy=ref(false),error=ref(''),target=ref('both'),optionId=ref(''),verified=ref(false),invalidate=ref(false)
const timeSelector=ref<InstanceType<typeof InterviewTimeSelector>>()
const communications=ref<Row>({})
const channels=[{value:'phone',label:'电话'},{value:'wechat',label:'微信'},{value:'in_person',label:'当面'},{value:'other',label:'其他'}]
const open=computed({get:()=>props.modelValue,set:(value:boolean)=>{if(!busy.value)emit('update:modelValue',value)}})
const sides=computed(()=>target.value==='both'?['staff','candidate']:[target.value])
const usesOptions=computed(()=>props.proposal.mode==='digital'||props.proposal.state==='awaiting_candidate')
const options=computed<Row[]>(()=>(props.proposal.options||[]).filter((slot:Row)=>slot.staffState==='accepted'))
const sideName=(side:string)=>side==='staff'?'面试官':'应聘者'
function stamp(raw:any){return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(raw))}
watch(()=>props.modelValue,value=>{if(value){target.value=usesOptions.value?'candidate':props.proposal.candidateSelection?'staff':'both';optionId.value='';verified.value=false;invalidate.value=false;error.value='';communications.value=Object.fromEntries(['staff','candidate'].map(side=>[side,{channel:'phone',communicatedAt:new Date(),note:''}]))}},{immediate:true})
watch(target,()=>{verified.value=false;invalidate.value=false;error.value=''})
async function save(){
  if(busy.value)return
  error.value=''
  if(!verified.value){error.value='请确认已与所选人员沟通并同意所填具体时间';return}
  const input:Row={id:props.proposal.id,expectedRevision:props.proposal.revision,target:target.value,verified:true,communications:{}}
  if(usesOptions.value){if(!optionId.value){error.value='请选择已沟通确认的具体时段';return}input.optionId=optionId.value}
  else{const selections=timeSelector.value?.validate();if(!selections)return;if(target.value==='staff')input.selections=selections;else input.selection=selections[0]}
  for(const side of sides.value){const value=communications.value[side];if(!value?.channel||!value.communicatedAt){error.value=`请填写${sideName(side)}的沟通方式和时间`;return}if(value.channel==='other'&&!String(value.note||'').trim()){error.value='其他沟通方式请填写备注说明';return}input.communications[side]={channel:value.channel,communicatedAt:new Date(value.communicatedAt).toISOString(),note:String(value.note||'').trim()}}
  if(invalidate.value)input.invalidateCandidateConfirmation=true
  busy.value=true
  try{const response=await service.button('registerConfirmation').exec({'schedule.registerConfirmation':input});const result:any=dataset(response,'schedule.registerConfirmation');const value=result?.data??result;ElMessage.success(value.state==='booked'?'已登记并生成正式预约':'已登记，等待另一方确认');emit('changed',value);emit('update:modelValue',false)}catch(e:any){error.value=e?.message||'登记失败，请刷新确认进度后重试'}finally{busy.value=false}
}
</script>
<template>
  <el-dialog v-model="open" title="登记线下确认" class="hr-content-dialog offline-confirmation-dialog" fullscreen append-to-body :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" destroy-on-close>
    <section class="offline-confirmation" v-loading="busy">
      <p>{{proposal.candidateName||'应聘者'}} · {{proposal.jobTitle||'本次面试'}} · {{proposal.mode==='digital'?'数字人':'人工'}}面试</p>
      <p class="confirmation-hint">{{proposal.mode==='digital'?'登记应聘者已经同意的具体时间，保存后形成正式预约；登记时仍会校验时段冲突。':'登记已经沟通同意的具体时间。双方确认同一时段后形成正式预约；登记时仍会校验冲突和面试官额度。'}}</p>
      <el-alert v-if="error" :title="error" type="error" :closable="false"/>
      <el-form label-position="top">
        <el-form-item label="已沟通确认的对象">
          <el-radio-group v-model="target" :disabled="usesOptions">
            <el-radio-button v-if="!usesOptions" value="staff">面试官</el-radio-button>
            <el-radio-button value="candidate">应聘者</el-radio-button>
            <el-radio-button v-if="!usesOptions" value="both">双方</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-alert v-if="proposal.candidateSelection" title="应聘者已确认以下时间" :description="interviewTime(proposal.candidateSelection.startAt)+' — '+interviewTime(proposal.candidateSelection.endAt)" type="info" :closable="false"/>
        <el-form-item v-if="usesOptions" label="已确认的具体时段">
          <el-radio-group v-model="optionId" class="confirmation-options"><el-radio v-for="slot in options" :key="slot.id" :value="String(slot.id)">{{interviewTime(slot.startAt)}} — {{interviewTime(slot.endAt)}}</el-radio></el-radio-group>
          <el-empty v-if="!options.length" description="没有可选的具体时段，请重新安排"/>
        </el-form-item>
        <InterviewTimeSelector v-else ref="timeSelector" :ranges="proposal.availableRanges||[]" :default-duration="proposal.durationMinutes??30" :single="target!=='staff'" :initial-slot="proposal.candidateSelection"/>
        <el-checkbox v-if="target==='staff'&&proposal.candidateSelection" v-model="invalidate" class="confirmation-check">如果面试官确认了不同时间，使应聘者的旧确认失效，重新请应聘者确认</el-checkbox>
        <section v-for="side in sides" :key="side" class="communication-section">
          <h3>{{sideName(side)}}沟通记录</h3>
          <div class="communication-fields">
            <el-form-item label="沟通方式" required><el-select v-model="communications[side].channel" :aria-label="sideName(side)+'沟通方式'"><el-option v-for="item in channels" :key="item.value" :label="item.label" :value="item.value"/></el-select></el-form-item>
            <el-form-item label="实际沟通时间（北京时间）" required><el-date-picker v-model="communications[side].communicatedAt" type="datetime" format="YYYY-MM-DD HH:mm" :show-seconds="false" :aria-label="sideName(side)+'沟通时间'"/></el-form-item>
          </div>
          <el-form-item label="备注" :required="communications[side].channel==='other'"><el-input v-model="communications[side].note" type="textarea" :rows="2" maxlength="1000" show-word-limit :aria-label="sideName(side)+'沟通备注'" placeholder="可填写沟通情况；选择其他方式时请说明"/></el-form-item>
        </section>
        <el-checkbox v-model="verified" class="confirmation-check">我已与所选人员沟通，并确认对方同意所填的具体面试时间</el-checkbox>
      </el-form>
    </section>
    <template #footer><el-button :disabled="busy" @click="open=false">取消</el-button><el-button type="primary" :loading="busy" @click="save">保存线下确认</el-button></template>
  </el-dialog>
</template>
<style scoped>
.offline-confirmation{max-width:900px;margin:0 auto}.confirmation-hint{color:var(--el-text-color-secondary);font-size:13px;line-height:1.8}.communication-section{margin-top:24px;border-top:1px solid var(--el-border-color-lighter);padding-top:12px}.communication-section h3{font-size:15px}.communication-fields{display:grid;grid-template-columns:1fr 2fr;gap:16px}.communication-fields :deep(.el-select),.communication-fields :deep(.el-date-editor){width:100%}.confirmation-options{display:flex;flex-direction:column;align-items:flex-start;gap:10px}.confirmation-options :deep(.el-radio),.confirmation-check{height:auto;white-space:normal;line-height:1.8}.confirmation-options :deep(.el-radio__label),.confirmation-check :deep(.el-checkbox__label){white-space:normal;overflow-wrap:anywhere}.confirmation-check{margin-top:16px}@media(max-width:720px){.communication-fields{grid-template-columns:1fr;gap:0}}
</style>

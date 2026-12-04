<script setup lang="ts">
import { computed,onBeforeUnmount,ref,watch } from 'vue'
import { dataset,useDataService,type Row } from '@skzz/libs-base'
import { ElMessage,ElMessageBox } from 'element-plus'
import ResumeWorkspace from '@/components/resume/ResumeWorkspace.vue'
import AgentCallsPanel from '@/components/ai/AgentCallsPanel.vue'
import JobRecommendationResults from './JobRecommendationResults.vue'
import JobChangeHistory from './JobChangeHistory.vue'
import {canRecommendJobs,canAutomaticallySelectJob} from './jobRecommendationState'
import {requireAppliedJobSelection} from './jobSelectionResult'
const props=defineProps<{open:boolean;application?:Row;jobs:Row[]}>(),emit=defineEmits<{'update:open':[boolean];changed:[record?:Row]}>()
const service=useDataService('applicationList'),record=ref<Row>(),selected=ref<string[]>([]),directJobId=ref(''),loading=ref(false),submitting=ref(false),selectionMode=ref<'auto'|'manual'>('manual'),error=ref('')
const eligible=computed(()=>props.jobs.filter(job=>job.status==='published'))
const results=computed(()=>(record.value?.ai||[]).filter((row:Row)=>row.kind==='recommend'))
const active=computed(()=>results.value.some((row:Row)=>['pending','running','retry_wait','unknown'].includes(row.state)&&String(row.sourceRevision)===String(record.value?.revision)))
const reviewable=computed(()=>canRecommendJobs(record.value?.state,record.value?.screenState,record.value?.ai,record.value?.latestConclusion)&&record.value?.recommendation?.canRecommend!==false)
const automaticAllowed=computed(()=>canAutomaticallySelectJob(record.value?.state)&&record.value?.recommendation?.canAutoSelect!==false)
const selectable=computed(()=>reviewable.value&&record.value?.recommendation?.canSelect===true)
let generation=0,timer:ReturnType<typeof setTimeout>|undefined
function stop(){if(timer)clearTimeout(timer);timer=undefined}
async function refresh(token=generation){
  if(!props.open||!props.application?.id)return
  try{
    const response=await service.button('detail').query({'recruitment.detail':{id:props.application.id}})
    if(token!==generation||!props.open)return
    const value:any=dataset(response,'recruitment.detail');const next=value?.data??value;const changed=record.value&&String(record.value.revision)!==String(next?.revision);record.value=next;error.value='';if(changed)emit('changed',next)
    if(!automaticAllowed.value)selectionMode.value='manual'
    if(results.value.some((row:Row)=>['pending','running','retry_wait'].includes(row.state)))timer=setTimeout(()=>refresh(token),2000)
  }catch(e:unknown){if(token===generation)error.value=e instanceof Error?e.message:'推荐记录读取失败，请刷新重试'}
}
async function reload(){stop();loading.value=true;try{await refresh()}finally{loading.value=false}}
async function submit(){
  if(!record.value||!selected.value.length||submitting.value||active.value||!reviewable.value)return
  if(selected.value.length>3){error.value='每次请选择1到3个职位';return}
  submitting.value=true;error.value='';generation++;stop()
  try{
    await service.button('audit').exec({'recruitment.recommendJobs':{id:record.value.id,expectedRevision:record.value.revision,jobIds:selected.value,selectionMode:selectionMode.value}})
    ElMessage.success('职位推荐已提交');emit('changed');await refresh()
  }catch(e:unknown){error.value=e instanceof Error?e.message:'职位推荐提交失败'}finally{submitting.value=false}
}
async function saveDirectJob(){
  const job=eligible.value.find(job=>String(job.value)===directJobId.value)
  if(job)await selectJob(undefined,{jobId:job.value,jobTitle:job.label})
}
async function selectJob(execution:Row|undefined,job:Row){
  if(!record.value||submitting.value||execution&&active.value||!selectable.value)return
  const id=record.value.id,revision=record.value.revision
  submitting.value=true;error.value='';generation++;stop()
  const token=generation
  try{
    await ElMessageBox.confirm(`将当前职位“${record.value.snapshot?.job?.title||'当前职位'}”调整为“${job.jobTitle||job.title||'所选职位'}”，重新初筛并从首轮面试开始。原初筛和面试记录会保留。确认转岗？`,'采用推荐职位',{confirmButtonText:'确认转岗并重新初筛'})
    if(token!==generation||!props.open||String(props.application?.id)!==String(id))return
    const response=await service.button('audit').exec({'recruitment.selectRecommendedJob':{id,expectedRevision:revision,...(execution?{executionId:execution.id}:{}),jobId:job.jobId}})
    const value=dataset(response,'recruitment.selectRecommendedJob') as Row|undefined
    requireAppliedJobSelection(value?.data??value,job.jobId)
    ElMessage.success('已替换当前岗位并提交重新初筛');emit('changed');await refresh()
  }catch(e:unknown){if(e!=='cancel'&&e!=='close')error.value=e instanceof Error?e.message:'岗位选择失败，请刷新后重试'}finally{submitting.value=false}
}
watch(()=>[props.open,props.application?.id] as const,async()=>{generation++;stop();if(props.open){record.value=undefined;selected.value=[];directJobId.value='';selectionMode.value='manual';error.value='';await reload()}},{immediate:true})
onBeforeUnmount(()=>{generation++;stop()})
</script>
<template>
  <el-dialog :model-value="open" title="职位推荐" width="min(960px,96vw)" class="hr-content-dialog resume-workspace-dialog" fullscreen append-to-body :close-on-click-modal="false" destroy-on-close @update:model-value="emit('update:open',$event)" @closed="emit('changed',record)">
    <ResumeWorkspace v-if="open" :record="record" v-loading="loading"><section class="recommendation-panel">
      <p v-if="record"><strong>{{record.snapshot?.profile?.name||application?.candidateName||'候选人'}}</strong> · 当前投递：{{record.snapshot?.job?.title||application?.title}}</p>
      <p class="note">可直接人工选择在招职位并保存，也可通过智能推荐比较职位。储备阶段支持重新推荐及人工转岗；转岗后重新初筛并从首轮面试开始，原初筛和面试记录保留。</p>
      <el-alert v-if="reviewable&&record?.recommendation?.blockedReason" :title="record.recommendation.blockedReason" type="info" :closable="false" show-icon/>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon/>
      <section aria-label="人工选择职位">
        <h3>人工选择职位</h3>
        <el-form label-position="top" @submit.prevent="saveDirectJob">
          <el-form-item label="调整为">
            <el-select v-model="directJobId" filterable clearable :disabled="loading||submitting||!selectable" placeholder="请选择在招职位" style="width:100%">
              <el-option v-for="job in eligible" :key="String(job.value)" :value="String(job.value)" :label="job.label+(String(job.value)===String(record?.jobId)?'（当前投递）':'')"/>
            </el-select>
          </el-form-item>
          <el-button type="primary" :loading="submitting" :disabled="loading||!selectable||!directJobId" @click="saveDirectJob">保存职位并重新初筛</el-button>
        </el-form>
      </section>
      <h3>智能推荐职位</h3>
      <el-form label-position="top" @submit.prevent="submit">
        <el-form-item label="选择要比较的在招职位（最多3个）">
          <el-select v-model="selected" multiple filterable clearable :multiple-limit="3" :disabled="submitting||active||!reviewable" placeholder="请选择1至3个职位" style="width:100%">
            <el-option v-for="job in eligible" :key="String(job.value)" :value="String(job.value)" :label="job.label+(String(job.value)===String(record?.jobId)?'（当前投递）':'')"/>
          </el-select>
        </el-form-item>
        <el-form-item label="推荐完成后的岗位选择">
          <el-radio-group v-model="selectionMode" :disabled="submitting||active||!reviewable">
            <el-radio v-if="automaticAllowed" value="auto">自动选择最合适岗位</el-radio><el-radio value="manual">人工判定</el-radio>
          </el-radio-group>
        </el-form-item>
        <p class="note">{{selectionMode==='auto'?'推荐完成后自动选择匹配度最高的岗位，替换当前岗位并重新初筛。':'推荐只生成比较结果，保留当前招聘进度；满足转岗条件后，由HR确认采用职位并重新初筛。'}}</p>
        <p v-if="!eligible.length&&!loading" class="note">暂无可比较的在招职位，请先发布职位。</p>
        <div class="actions"><el-button type="primary" :loading="submitting" :disabled="loading||!reviewable||!selected.length||active" @click="submit">开始推荐</el-button><el-button :loading="loading" :disabled="submitting" @click="reload">刷新结果</el-button><span v-if="active" class="note">本次推荐正在处理或结果待核查</span><span v-else-if="record&&!reviewable" class="note">当前阶段仅可查看历史推荐</span></div>
      </el-form>
      <JobChangeHistory v-if="record" :events="record.events" :records="record.ai"/>
      <JobRecommendationResults :records="record?.ai" :revision="record?.revision" :selectable="selectable&&!active" :busy="submitting" @select="selectJob"/>
      <AgentCallsPanel v-if="record&&open" :target="{scope:'application',id:record.id}" title="查看智能体调用过程" business/>
    </section></ResumeWorkspace>
    <template #footer><el-button @click="emit('update:open',false)">关闭</el-button></template>
  </el-dialog>
</template>
<style scoped>.recommendation-panel{min-height:180px}.note{font-size:13px;color:#64748b;line-height:1.8}.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0}.el-alert{margin-bottom:16px}</style>

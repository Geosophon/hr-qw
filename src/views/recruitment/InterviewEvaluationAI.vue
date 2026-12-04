<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
import AgentCallRecord from '../settings/AgentCallRecord.vue'
import {readInterviewTranscript,type EvaluationAIContext} from './evaluationAI'
const props=defineProps<{context:EvaluationAIContext;disabled?:boolean}>()
const emit=defineEmits<{generated:[Row];busy:[boolean]}>()
const service=useDataService(props.context.menu),transcript=ref(''),notes=ref(''),state=ref('idle'),error=ref(''),loading=ref(false),submitting=ref(false),result=ref<Row>(),call=ref<Row>(),fileInput=ref<HTMLInputElement>(),callId=ref('')
const active=computed(()=>submitting.value||['queued','running','result_ready'].includes(state.value))
watch(()=>active.value||loading.value,value=>emit('busy',value),{immediate:true})
let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,applyOnComplete=false
function stop(){if(timer)clearTimeout(timer);timer=undefined}
async function request(action:'latest'|'status'|'generate',extra:Row={}){
  const key=`${props.context.model}.generateEvaluation`
  const response=await service.button('detail').exec({[key]:{action,appointmentId:props.context.appointmentId,expectedRevision:props.context.revision,...extra}})
  const data:any=dataset(response,key);return (data?.data??data) as Row
}
function receive(data:Row,restore=false){
  if(disposed)return
  state.value=data.state;callId.value=String(data.callId||'');call.value=data.call;result.value=data.evaluation
  if(restore){transcript.value=data.transcript||'';notes.value=data.interviewerNotes||'';applyOnComplete=['queued','running','result_ready'].includes(data.state)}
  if(data.state==='succeeded'&&data.evaluation&&applyOnComplete){emit('generated',data.evaluation);applyOnComplete=false;ElMessage.success('AI评价已填入表单，请核对后保存')}
  if(['queued','running','result_ready'].includes(data.state))timer=setTimeout(refresh,1500)
  else if(!['idle','succeeded'].includes(data.state))error.value=data.errorMessage||'AI评价生成未完成，请检查调用记录后重试'
}
function useRtcTranscript(){if(!props.context.rtcTranscript)return;if(props.context.rtcTranscript.length>60000){error.value='本场文字超过60000字，请核对后分段整理，不能自动截断';return}transcript.value=props.context.rtcTranscript;notes.value=props.context.rtcNotes||notes.value}
async function refresh(){
  stop()
  try{const data=await request(callId.value?'status':'latest',callId.value?{callId:callId.value}:{});if(disposed)return;error.value='';receive(data)}
  catch(e:unknown){if(!disposed)error.value=e instanceof Error?e.message:'生成状态读取失败，请刷新生成状态'}
}
async function generate(){
  if(active.value||loading.value||props.disabled||!transcript.value.trim())return
  stop();submitting.value=true;error.value='';applyOnComplete=true
  try{receive(await request('generate',{requestKey:crypto.randomUUID(),transcript:transcript.value,interviewerNotes:notes.value}))}
  catch(e:unknown){if(!disposed){applyOnComplete=false;error.value=e instanceof Error?e.message:'AI评价提交失败';try{receive(await request('latest'))}catch{error.value+='；生成状态暂时无法读取，请刷新生成状态'}}}
  finally{submitting.value=false}
}
async function importFile(event:Event){
  const input=event.target as HTMLInputElement,file=input.files?.[0];input.value=''
  if(!file)return
  loading.value=true;error.value=''
  try{const text=await readInterviewTranscript(file);if(!disposed)transcript.value=text}
  catch(e:unknown){if(!disposed)error.value=e instanceof Error?e.message:'文字文件读取失败'}finally{loading.value=false}
}
onMounted(async()=>{loading.value=true;try{receive(await request('latest'),true)}catch(e:unknown){if(!disposed)error.value=e instanceof Error?e.message:'AI评价历史读取失败'}finally{loading.value=false}})
onBeforeUnmount(()=>{disposed=true;stop();emit('busy',false)})
</script>
<template>
<section class="evaluation-ai">
  <h3>AI 辅助评价</h3>
  <p class="evaluation-ai-note">结合本次简历、面试题、面试文字记录和个人意见，按公司评价表生成草稿。生成会更新下方评价内容，可修改个人意见后再次生成，请核对后保存。</p>
  <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon/>
  <el-form label-position="top" :disabled="disabled||active||loading" @submit.prevent="generate">
    <el-form-item label="面试文字记录" required>
      <el-button v-if="context.rtcTranscript" :disabled="active||disabled" @click="useRtcTranscript">使用本场实时转写（请核对）</el-button><el-input v-model="transcript" type="textarea" :rows="6" maxlength="60000" show-word-limit placeholder="粘贴面试对话或会议转写文字，建议保留提问人、回答人及完整问答。也可导入 TXT / MD 文件。"/>
      <div class="evaluation-ai-import"><input ref="fileInput" type="file" accept=".txt,.md,text/plain,text/markdown" hidden @change="importFile"/><el-button :loading="loading" @click="fileInput?.click()">导入文字记录</el-button><span>UTF-8 TXT / MD，最多60000字</span></div>
    </el-form-item>
    <el-form-item label="面试官备注 / 个人意见"><el-input v-model="notes" type="textarea" :rows="3" maxlength="10000" show-word-limit placeholder="填写面试观察、重点关注项、倾向结论或职级薪资建议。修改后可再次生成评价。"/></el-form-item>
    <el-button type="primary" :loading="active" :disabled="!transcript.trim()||loading" @click="generate">{{callId?'重新生成 AI 评价':'AI 评价'}}</el-button>
  </el-form>
  <div class="evaluation-ai-actions"><span v-if="active" class="evaluation-ai-note">{{state==='queued'?'排队中，等待报告生成智能体':'AI评价生成中'}}，关闭窗口后任务继续，重新打开可读取结果。</span><el-button v-if="callId||error" text :disabled="loading||submitting" @click="refresh">刷新生成状态</el-button><el-button v-if="result&&!active" text :disabled="disabled" @click="emit('generated',result)">填入本次结果</el-button></div>
  <details v-if="call"><summary>查看报告生成过程及 JSON</summary><AgentCallRecord :call="call" business :live="active"/></details>
</section>
</template>
<style scoped>
.evaluation-ai{padding:20px;margin-bottom:24px;border:1px solid var(--el-border-color);border-radius:8px;background:var(--el-fill-color-extra-light)}.evaluation-ai h3{margin:0 0 12px;font-size:15px}.evaluation-ai-note,.evaluation-ai-import span{font-size:13px;line-height:1.7;color:var(--el-text-color-secondary)}.evaluation-ai .el-alert{margin-bottom:16px}.evaluation-ai-import,.evaluation-ai-actions{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:10px}.evaluation-ai details{margin-top:12px}.evaluation-ai summary{cursor:pointer;color:var(--el-color-primary);font-size:13px}@media(max-width:720px){.evaluation-ai{padding:12px}}
</style>

<script setup lang="ts">
import {computed,onBeforeUnmount,ref,watch} from 'vue'
import {dataset,useDataService,type Row} from '@skzz/libs-base'
import {ElMessage,ElMessageBox} from 'element-plus'
const props=defineProps<{agent:Row}>(),emit=defineEmits<{updated:[agent:Row]}>()
const service=useDataService('agentList'),queue=ref<Row>({}),form=ref<Row>({}),busy=ref(false),error=ref(''),state=ref('all'),page=ref(1)
const field=computed(()=>props.agent.capacityFormConfig?.[0]?.formItems?.[0]?.attrs||{})
const outcomes:Record<string,string>={queued:'排队中',running:'执行中',completed:'已完成',succeeded:'成功',failed:'失败',timeout:'超时',unknown:'结果未知',blocked:'配置阻塞',cancelled:'已取消',stale_result:'已失效',incomplete:'回复不完整'}
const sources:Record<string,string>={agent_debug:'交互调试',agent_test:'发布校验',candidate_resume:'简历解析',application:'招聘业务'}
let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,generation=0,lastOperation=''
function unwrap(res:unknown,key:string):Row{const value=dataset(res,key) as Row;return value?.data??value}
async function load(){if(disposed)return;const current=++generation
  try{const res=await service.button('queue').query({'agent.queue':{id:props.agent.id,page:page.value,state:state.value==='all'?undefined:state.value}});if(current===generation){queue.value=unwrap(res,'agent.queue');error.value=''
      const latest=queue.value.operations?.[0],signature=latest?`${latest.id}:${latest.state}`:''
      if(lastOperation&&signature!==lastOperation&&latest&&!['queued','running'].includes(latest.state)){
        const detail=await service.button('detail').query({'agent.detail':{id:props.agent.id}});if(current===generation&&!disposed)emit('updated',unwrap(detail,'agent.detail'))
      }
      lastOperation=signature}}
  catch(e:unknown){if(current===generation)error.value=e instanceof Error?e.message:'队列读取失败'}
  finally{if(!disposed&&current===generation)timer=setTimeout(load,3000)}
}
function refresh(){if(timer)clearTimeout(timer);load()}
watch(()=>props.agent.id,()=>{form.value={concurrencyLimit:Number(props.agent.concurrencyLimit),capacityRevision:props.agent.capacityRevision};page.value=1;refresh()},{immediate:true})
watch(state,()=>{page.value=1;refresh()})
onBeforeUnmount(()=>{disposed=true;generation++;if(timer)clearTimeout(timer)})
async function save(){if(busy.value)return;busy.value=true
  try{const res=await service.button('capacitySave').exec({'agent.capacitySave':{id:props.agent.id,...form.value}});const saved=unwrap(res,'agent.capacitySave');Object.assign(form.value,{concurrencyLimit:Number(saved.concurrencyLimit),capacityRevision:saved.capacityRevision});emit('updated',{...props.agent,...saved});ElMessage.success('并发设置已生效');refresh()}
  catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'保存失败')}finally{busy.value=false}}
async function action(name:string,task:Row){if(busy.value)return;busy.value=true
  try{let input:Row={id:task.id,revision:task.revision}
    if(name==='taskRetry')input.requestKey=crypto.randomUUID()
    if(name==='taskReconcile'){const {value}=await ElMessageBox.prompt('请填写核对依据；提交表示已确认该调用可安全重试。','核对超时或未知结果',{inputType:'textarea',inputValidator:value=>!!value?.trim()||'请填写核对依据',confirmButtonText:'确认可重试'});input={...input,note:value,safeToRetry:true}}
    await service.button(name).exec({[`agent.${name}`]:input});ElMessage.success(name==='taskRetry'?'新的执行尝试已入队':'任务记录已更新');refresh()
  }catch(e:unknown){if(e!=='cancel'&&e!=='close')ElMessage.error(e instanceof Error?e.message:'任务操作未完成')}finally{busy.value=false}}
function time(value:unknown){return value?new Date(String(value)).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):''}
</script>
<template>
 <section class="queue-panel" aria-label="智能体并发与队列">
  <h3>并发与队列</h3>
  <div class="capacity-form" :inert="busy"><div><label for="agent-capacity-input">{{field.label}}</label><input id="agent-capacity-input" v-model.number="form.concurrencyLimit" class="capacity-input" type="number" :min="field.min" :max="field.max" step="1"/></div><zz-button menu-id="agentList" :btn="{buttonId:'capacitySave',label:'保存并发设置'}" :handler="save"/></div>
  <p class="queue-note">保存后立即生效。成功、失败、超时和结果未知都结束本次执行并释放名额，历史记录保留。</p>
  <p role="status">运行 {{queue.runningCount||0}} · 排队 {{queue.queuedCount||0}} · 已完成异常 {{queue.failedCount||0}}</p>
  <div class="queue-filter"><el-select v-model="state" aria-label="队列状态" style="width:160px"><el-option label="全部记录" value="all"/><el-option label="排队中" value="queued"/><el-option label="执行中" value="running"/><el-option label="已完成" value="completed"/></el-select><el-button :disabled="busy" @click="refresh">刷新</el-button></div>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <p v-if="!queue.datas?.length" class="queue-note">暂无符合条件的任务</p>
  <article v-for="task in queue.datas" :key="task.id" class="queue-task">
   <header><strong>{{sources[task.sourceType]||task.kind}} · {{outcomes[task.state]||task.state}}</strong><span>{{outcomes[task.outcome]||task.outcome}}</span></header>
   <p class="queue-note">{{time(task.foundTime)}}<span v-if="task.finishedAt"> → {{time(task.finishedAt)}}</span><span v-if="task.retryOf"> · 重试执行</span></p>
   <p v-if="task.errorMessage">{{task.errorMessage}}</p>
   <p v-if="task.reconciliation?.note" class="queue-note">核对：{{task.reconciliation.note}}</p>
   <div :inert="busy" class="queue-actions"><zz-button v-if="task.state!=='completed'" menu-id="agentList" :btn="{buttonId:'taskCancel',label:'停止'}" :handler="()=>action('taskCancel',task)"/>
    <template v-else-if="task.sourceType==='agent_debug'&&task.outcome!=='succeeded'">
     <zz-button v-if="['timeout','unknown'].includes(task.outcome)&&!task.reconciliation?.safeToRetry" menu-id="agentList" :btn="{buttonId:'taskReconcile',label:'核对结果'}" :handler="()=>action('taskReconcile',task)"/>
     <zz-button v-else menu-id="agentList" :btn="{buttonId:'taskRetry',label:'重新入队'}" :handler="()=>action('taskRetry',task)"/>
    </template></div>
  </article>
  <div v-if="queue.total>20" class="queue-filter"><el-button :disabled="page===1" @click="page--;refresh()">上一页</el-button><span>第 {{page}} 页</span><el-button :disabled="page*20>=queue.total" @click="page++;refresh()">下一页</el-button></div>
  <template v-if="queue.operations?.length"><h3>测试与发布操作</h3><article v-for="op in queue.operations" :key="op.id" class="queue-task"><strong>{{op.action==='publish'?'发布版本':'结构校验'}} · {{outcomes[op.state]||op.state}}</strong><p class="queue-note">{{time(op.foundTime)}}</p><p v-if="op.errorMessage">{{op.errorMessage}}</p></article></template>
 </section>
</template>
<style scoped>
.queue-panel{border-bottom:1px solid var(--el-border-color-lighter);padding-bottom:16px}.capacity-form{display:flex;align-items:center;gap:16px;flex-wrap:wrap}.capacity-form>:first-child{max-width:240px}.capacity-input{box-sizing:border-box;width:180px;height:32px;padding:0 10px;border:1px solid var(--el-border-color);border-radius:4px;font:inherit;color:var(--el-text-color-primary);background:var(--el-bg-color)}.capacity-input:focus{outline:1px solid var(--el-color-primary)}.capacity-form label{display:block;font-size:13px;margin-bottom:8px}.queue-note{font-size:12px;line-height:1.7;color:var(--el-text-color-secondary)}.queue-filter,.queue-actions{display:flex;align-items:center;gap:12px;margin:12px 0}.queue-task{padding:12px 0;border-bottom:1px solid var(--el-border-color-lighter);font-size:13px;overflow-wrap:anywhere}.queue-task header{display:flex;justify-content:space-between;gap:12px}.queue-task header span{color:var(--el-color-primary)}
</style>

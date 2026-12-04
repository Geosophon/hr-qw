<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { getSessionId, useDataService, type Row } from '@skzz/libs-base'
import { getBusinessBaseUrl } from '@/service'
import { recoverExpiredSession, SessionExpiredError } from '@/service/session-expiry'
import { consumeDebugStream } from './debugStream'
import ModelStreamOutput from '@/components/ai/ModelStreamOutput.vue'
import { prepareUploadImage } from '../../domain/imageUpload'
const props=defineProps<{agent:Row;models?:Row[];locked?:boolean}>(),emit=defineEmits<{busy:[value:boolean]}>()
const preparing=ref(false)
const busy=ref(false),text=ref(''),error=ref(''),files=ref<File[]>([]),signature=ref(''),dragDepth=ref(0),conversation=ref<HTMLElement>()
const service=useDataService('agentList')
let controller:AbortController|undefined,stopped=false,taskId:string|undefined
onBeforeUnmount(()=>controller?.abort())
type Message={role:'user'|'assistant';content:string;files?:string[];result?:Row;complete?:boolean}
const messages=ref<Message[]>([])
const boundIds=computed(()=>Array.isArray(props.agent.modelIds)?props.agent.modelIds:props.agent.modelId?[props.agent.modelId]:[])
const boundModels=computed(()=>props.models||[])
const currentSignature=computed(()=>JSON.stringify([props.agent.id,props.agent.kind,boundIds.value,props.agent.prompt]))
const changed=computed(()=>!!signature.value&&signature.value!==currentSignature.value)
const blocked=computed(()=>!props.agent.id?'请先保存智能体草稿，再进行交互测试。':props.agent.status==='disabled'?'智能体已停用，请先启用。':!boundIds.value.length?'请在左侧选择绑定大模型。':!boundModels.value.some(model=>model.status!=='disabled'&&model.testState==='succeeded')?'至少一个绑定模型须在大模型管理通过连接测试。':changed.value?'提示词或绑定模型已变化，请清空旧对话后再测试。':'')
const disabled=computed(()=>busy.value||preparing.value||props.locked||!!blocked.value)
function clear(){if(busy.value||preparing.value||props.locked)return;messages.value=[];signature.value='';error.value=''}
function sample(){if(busy.value||preparing.value||props.locked)return;text.value=props.agent.debugSample?JSON.stringify(props.agent.debugSample,null,2):'请分析这段合成测试文字。'}
async function addFiles(incoming:File[]){if(busy.value||preparing.value||props.locked||!incoming.length)return
  if(files.value.length+incoming.length>3){error.value='最多3个附件';return}
  if(incoming.some(file=>!file.size||! /\.(pdf|docx|txt|md|png|jpe?g)$/i.test(file.name))){error.value='请选择PDF、DOCX、UTF-8 TXT/MD或PNG/JPG文件';return}
  preparing.value=true;emit('busy',true);error.value=''
  try{const prepared:File[]=[]
    for(const file of incoming)prepared.push(await prepareUploadImage(file,2*1024*1024))
    const selected=[...files.value,...prepared]
    if(selected.reduce((sum,file)=>sum+file.size,0)>6*1024*1024)throw new Error('附件合计不超过6MiB，图片已自动压缩，请减少附件或缩小文档')
    files.value=selected
  }catch(e:unknown){error.value=e instanceof Error?e.message:'图片自动处理失败，请重新选择'}
  finally{preparing.value=false;emit('busy',false)}
}
function choose(event:Event){const input=event.target as HTMLInputElement;addFiles(Array.from(input.files||[]));input.value=''}
function paste(event:ClipboardEvent){const incoming=Array.from(event.clipboardData?.items||[]).filter(item=>item.kind==='file').map(item=>item.getAsFile()).filter((file):file is File=>!!file)
  if(incoming.length){event.preventDefault();addFiles(incoming)}}
function drag(event:DragEvent,enter=false){if(event.dataTransfer?.types.includes('Files')){event.preventDefault();if(enter)dragDepth.value++}}
function drop(event:DragEvent){if(event.dataTransfer?.types.includes('Files')){event.preventDefault();dragDepth.value=0;addFiles(Array.from(event.dataTransfer.files))}}
async function stop(){if(!taskId){error.value='任务正在提交，请稍后停止';return}
 try{await service.button('taskCancel').exec({'agent.taskCancel':{id:taskId,revision:1}});stopped=true;controller?.abort()}
 catch(e:unknown){error.value=e instanceof Error?e.message:'停止任务未成功，请在智能体详情查看状态'}
}
async function encode(file:File){const bytes=new Uint8Array(await file.arrayBuffer());let value='';for(let index=0;index<bytes.length;index+=32768)value+=String.fromCharCode(...bytes.subarray(index,index+32768));return {name:file.name,data:btoa(value)}}
async function send(){if(disabled.value)return;if(!text.value.trim()&&!files.value.length){error.value='请输入测试文字或选择附件';return}
  busy.value=true;emit('busy',true);error.value='';stopped=false;taskId=undefined;controller=new AbortController()
  const content=text.value.trim(),names=files.value.map(file=>file.name),sentSignature=currentSignature.value
  let active:Message|undefined,user:Message|undefined
  const timeout=setTimeout(()=>controller?.abort(),3600000)
  try{const attachments=await Promise.all(files.value.map(encode))
    const input:Row={requestKey:crypto.randomUUID(),kind:props.agent.kind,modelIds:boundIds.value,prompt:props.agent.prompt,text:content,history:messages.value.filter(message=>message.complete).slice(-12).map(({role,content})=>({role,content})),attachments}
    if(props.agent.id)Object.assign(input,{id:props.agent.id,expectedRevision:props.agent.revision})
    if(controller.signal.aborted)throw new DOMException('Stopped','AbortError')
    messages.value.push({role:'user',content:content||'请分析附件。',files:names,complete:false},{role:'assistant',content:'',result:{reasoning:'',pending:true},complete:false})
    user=messages.value[messages.value.length-2];active=messages.value[messages.value.length-1];signature.value=sentSignature
    const requestSessionId=getSessionId()||''
    const response=await fetch(getBusinessBaseUrl().replace(/\/$/,'')+'/agent-debug/stream',{method:'POST',headers:{'Content-Type':'application/json',sessionId:requestSessionId,applicationId:'hr',clientId:'qw'},body:JSON.stringify(input),signal:controller.signal})
    if(response.status===401||(response.headers.get('content-type')?.includes('json')&&Number((await response.clone().json()).code)===401)){void recoverExpiredSession(requestSessionId);throw new SessionExpiredError()}
    await consumeDebugStream(response,event=>{if(!active)return;const result=active.result!;const box=conversation.value,follow=!box||box.scrollHeight-box.scrollTop-box.clientHeight<100
      if(event.type==='reasoning')result.reasoning+=event.text||''
      else if(event.type==='content')active.content+=event.text||''
      else if(event.type==='metadata'||event.type==='usage'){Object.assign(result,event);if(event.taskId)taskId=String(event.taskId)}
      else if(event.type==='done'){Object.assign(result,event,{pending:false});active.complete=!!active.content&&!event.truncated;user!.complete=active.complete}
      if(follow)nextTick(()=>{if(conversation.value)conversation.value.scrollTop=conversation.value.scrollHeight})
    },controller.signal)
    text.value=''
  }catch(e:unknown){error.value=controller?.signal.aborted?(stopped?'已停止，收到的内容仅为部分回复。':'查看连接已断开，后台任务仍保留，可在智能体详情查看。'):e instanceof Error?e.message:'测试未完成，请检查绑定模型和网络'
    if(active)Object.assign(active.result!,{pending:false,incomplete:!!(active.content||active.result?.reasoning)})
  }finally{clearTimeout(timeout);controller=undefined;busy.value=false;emit('busy',false)}
}
</script>
<template>
  <section class="agent-debug" :class="{'debug-dragging':dragDepth>0}" aria-label="智能体交互测试" :aria-busy="busy||preparing" @paste="paste" @dragenter="drag($event,true)" @dragover="drag($event)" @dragleave="dragDepth=Math.max(0,dragDepth-1)" @drop="drop">
    <header><div><h2>交互测试</h2><p>使用当前提示词，在可用绑定模型间轮询；调用记录保存在智能体详情中。</p></div><el-button :disabled="busy||preparing||locked" @click="clear">清空对话</el-button></header>
    <p class="debug-model">轮询模型：{{boundModels.map(model=>model.label).join(' → ')||'未选择'}}</p>
    <el-alert v-if="blocked" :title="blocked" type="warning" :closable="false"/>
    <p v-if="busy&&messages[messages.length-1]?.result?.queueState==='queued'" role="status">任务已保存，等待智能体并发名额；可在详情查看队列。</p>
    <p v-if="dragDepth>0" class="debug-drop-hint">松开即可添加图片或文件</p>
    <div ref="conversation" class="debug-conversation" role="log" aria-label="测试对话" aria-live="polite">
      <div v-if="!messages.length" class="debug-empty">输入文字或选择附件后发送。模型返回的思考过程和最终回复会分开展示。</div>
      <article v-for="(message,index) in messages" :key="index" :class="['debug-message',message.role]">
        <strong>{{message.role==='user'?'测试输入':'智能体回复'}}</strong>
        <template v-if="message.role==='assistant'">
          <p v-if="message.result?.modelName" class="debug-note">本次模型：{{message.result.modelName}}</p>
          <ModelStreamOutput :content="message.content" :reasoning="message.result?.reasoning" :pending="message.result?.pending" :incomplete="message.result?.incomplete" :truncated="message.result?.truncated" :usage="message.result?.usage" :latency-ms="message.result?.latencyMs"/>
          <p v-for="file in message.result?.files" :key="file.name" class="debug-note">{{file.name}} · {{({text:'文字提取',image:'图片输入',file:'PDF直接输入'} as Record<string,string>)[file.mode]}}</p>
        </template>
        <template v-else><pre>{{message.content}}</pre><p v-if="message.files?.length" class="debug-note">附件：{{message.files.join('、')}}</p></template>
      </article>
      <p v-if="busy" class="debug-pending" role="status">模型正在流式输出，可随时停止…</p>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" role="alert"/>
    <p v-if="preparing" class="debug-pending" role="status">正在处理图片，超大图片将自动缩小并压缩…</p>
    <div class="debug-composer">
      <el-input v-model="text" type="textarea" :rows="4" maxlength="20000" show-word-limit aria-label="测试文字" placeholder="输入测试文字、问题或业务JSON样例" :disabled="busy||preparing||locked"/>
      <div class="debug-tools"><label>上传图片或文件<input type="file" multiple accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg" aria-label="上传测试图片或文件" :disabled="busy||preparing||locked" @change="choose"/></label><el-button :disabled="busy||preparing||locked" @click="sample">填入合成样例</el-button></div>
      <ul v-if="files.length" class="debug-files"><li v-for="(file,index) in files" :key="index"><span>{{file.name}}（{{Math.ceil(file.size/1024)}}KB）</span><el-button link type="danger" :disabled="busy||preparing||locked" @click="files.splice(index,1)">移除</el-button></li></ul>
      <p class="debug-note">支持粘贴图片/文件、拖拽或选择上传；最多3个附件，合计6MiB。超大图片自动等比例缩小并压缩至每张2MiB以内。格式：PNG/JPG、PDF、DOCX、UTF-8 TXT/MD。已选附件随后续请求发送；图片需模型视觉能力。</p>
      <div class="debug-send"><el-button v-if="busy" type="danger" plain @click="stop">停止输出</el-button><div :inert="disabled" :aria-disabled="disabled" :class="{'debug-disabled':disabled}"><zz-button menu-id="agentList" :btn="{buttonId:'test',label:busy?'输出中…':'发送测试',link:false,text:false}" :handler="send"/></div></div>
    </div>
  </section>
</template>
<style scoped>
.agent-debug{display:flex;flex-direction:column;height:100%;min-height:0;gap:12px;color:var(--el-text-color-primary)}.agent-debug header{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.agent-debug h2{font-size:18px;margin:0 0 6px}.agent-debug header p,.debug-model{font-size:13px;line-height:1.6;color:var(--el-text-color-secondary);margin:0;overflow-wrap:anywhere}.debug-conversation{flex:1;min-height:160px;overflow:auto;padding:14px;background:var(--el-fill-color-lighter);border:1px solid var(--el-border-color-lighter);border-radius:10px}.debug-empty{padding:25px 10px;color:var(--el-text-color-placeholder);line-height:1.8;font-size:14px}.debug-message{padding:14px;border-radius:8px;background:var(--el-bg-color);margin-bottom:14px;overflow-wrap:anywhere}.debug-message.user{background:#eef4ff}.debug-message strong{font-size:14px}.debug-message h3{font-size:13px;margin:14px 0 6px}.debug-message pre{font-family:inherit;font-size:13px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}.debug-reasoning{margin-top:12px;padding:10px 12px;background:var(--el-fill-color-light);border-radius:6px}.debug-reasoning summary{font-size:13px;color:var(--el-color-primary);cursor:pointer}.debug-note{font-size:12px;line-height:1.7;color:var(--el-text-color-secondary);margin:8px 0}.debug-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px}.debug-tools label{font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.debug-tools input{max-width:230px}.debug-files{list-style:none;padding:0;margin:10px 0;font-size:13px}.debug-files li{display:flex;justify-content:space-between;gap:8px;overflow-wrap:anywhere}.debug-send{display:flex;justify-content:flex-end}.debug-disabled{opacity:.55}.debug-pending{font-size:13px;color:var(--el-color-primary);line-height:1.8}@media(max-width:720px){.agent-debug{height:auto}.debug-conversation{flex:none;max-height:45vh;min-height:160px}.agent-debug header{flex-wrap:wrap}.debug-tools input{max-width:200px}}
</style>
<style scoped>.debug-dragging{outline:2px dashed var(--el-color-primary);outline-offset:6px}.debug-drop-hint{margin:0;padding:10px;color:var(--el-color-primary);background:var(--el-color-primary-light-9);border-radius:6px;font-size:13px}.debug-send{gap:12px;align-items:center}</style>

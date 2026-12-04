<script setup lang="ts">
import {nextTick,onBeforeUnmount,ref,watch} from 'vue'
import AgentCallRecord from '../../views/settings/AgentCallRecord.vue'
import {consumeDebugStream} from '../../domain/agentStream'
import {mergeCall,type CallRow} from '../../domain/agentCallFeed'
const props=defineProps<{url:string;headers:Record<string,string>;target:CallRow;business?:boolean;candidate?:boolean}>()
const records=ref<Record<string,CallRow>>({}),ids=ref<string[]>([]),metadata=ref<CallRow>({}),connected=ref(false),error=ref(''),output=ref<HTMLElement>()
let controller:AbortController|undefined,generation=0,reconnectTimer:ReturnType<typeof setTimeout>|undefined
async function connect(){
 controller?.abort();if(reconnectTimer)clearTimeout(reconnectTimer)
 const current=++generation,active=new AbortController();controller=active;connected.value=true;error.value=''
 let replay=true,reconnect=false
 try{const response=await fetch(props.url,{method:'POST',headers:{'Content-Type':'application/json',...props.headers},body:JSON.stringify(props.target),signal:active.signal})
  await consumeDebugStream(response,event=>{
   if(current!==generation)return
   const box=output.value,follow=!box||box.scrollHeight-box.scrollTop-box.clientHeight<80
   if(event.type==='feed'){if(replay){records.value={};replay=false}ids.value=((event.ids||[]) as unknown[]).map(String).reverse();metadata.value={...event}}
   else if(event.type==='call'){const change=event.call as CallRow;records.value[String(change.id)]=mergeCall(records.value[String(change.id)],change,!!event.reset)}
   else if(event.type==='done')reconnect=!!event.reconnect
   if(follow)nextTick(()=>{if(output.value)output.value.scrollTop=output.value.scrollHeight})
  },active.signal,{maxBytes:32*1024*1024,maxFrameChars:2*1024*1024})
 }catch(e:unknown){if(current===generation&&!active.signal.aborted)error.value=e instanceof Error?e.message:'调用记录连接中断，请重新连接'}
 finally{if(current===generation){connected.value=false;controller=undefined;if(reconnect)reconnectTimer=setTimeout(()=>connect(),500)}}
}
watch(()=>JSON.stringify(props.target),()=>connect(),{immediate:true})
onBeforeUnmount(()=>{generation++;controller?.abort();if(reconnectTimer)clearTimeout(reconnectTimer)})
</script>
<template>
 <section class="agent-call-live" aria-label="实时智能体调用记录">
  <header><span role="status">{{metadata.statusText||'调用记录'}}</span><small v-if="connected">已连接，自动更新</small><el-button v-else link type="primary" @click="connect">重新连接</el-button></header>
  <p v-if="metadata.message" style="white-space:pre-line" class="call-live-note">{{metadata.message}}</p>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <div ref="output" class="call-live-records" role="log" aria-label="智能体调用过程" aria-live="polite"><AgentCallRecord v-for="id in ids.filter(id=>records[id])" :key="id" :call="records[id]" :business="business" :candidate="candidate" :live="connected"/><p v-if="!ids.length" class="call-live-note">{{metadata.emptyMessage||'暂无调用记录；收到新的智能体输出后会自动显示。'}}</p></div>
  <p class="call-live-note">收起只结束查看，后台调用继续进行。这里展示智能体管理中保存的调用过程和结果。</p>
 </section>
</template>
<style scoped>
.agent-call-live{min-width:0}.agent-call-live>header{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--el-color-primary)}.call-live-note{font-size:12px;line-height:1.7;color:var(--el-text-color-secondary);margin:8px 0}.call-live-records{max-height:520px;overflow:auto;min-width:0;padding-right:4px}
</style>

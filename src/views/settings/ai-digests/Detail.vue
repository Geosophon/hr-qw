<script setup lang="ts">
import {ref,watch} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import {dataset,useDataService} from '@skzz/libs-base'
import {digestLabels,digestTime} from '@/domain/aiDigest'
import AgentCallRecord from '@/views/settings/AgentCallRecord.vue'
const route=useRoute(),router=useRouter(),service=useDataService('aiDigestView'),record=ref<any>(),busy=ref(false),error=ref('')
let sequence=0
async function load(){const token=++sequence;busy.value=true;error.value='';record.value=undefined;try{const result:any=dataset(await service.button('detail').query({'aiDigest.receivedDetail':{id:String(route.params.digestId)}}),'aiDigest.receivedDetail');if(token===sequence)record.value=result?.data??result}catch(cause){if(token===sequence)error.value=cause instanceof Error?cause.message:'快递读取失败'}finally{if(token===sequence)busy.value=false}}
function source(value:unknown){try{const uri=new URL(String(value));return uri.protocol==='https:'?uri.href:undefined}catch{return undefined}}
watch(()=>route.params.digestId,load,{immediate:true})
</script>
<template><main v-loading="busy" class="digest-detail"><header><el-button text @click="router.back()">返回</el-button><el-button text @click="load">刷新</el-button></header><el-alert v-if="error" :title="error" type="error" :closable="false"/><template v-if="record"><h1>{{record.title}}</h1><p class="meta">{{digestLabels[record.state]||record.state}} · {{digestTime(record.publishedAt||record.foundTime)}} · {{record.itemCount}} 条精选</p><el-alert v-if="record.degradation||record.errorMessage" :title="record.degradation||record.errorMessage" type="warning" :closable="false"/>
<section v-if="record.settingsSnapshot" class="digest-settings">
  <h2>本次采集设置</h2>
  <p class="meta">只读 · {{digestLabels[record.triggerKind]||record.triggerKind}} · 目标 {{record.targetCount}} 条</p>
  <p>采集范围 {{digestTime(record.windowStart)}} 至 {{digestTime(record.windowEnd)}}</p>
  <p>采集时选择的接收人 <span v-for="(person,index) in record.settingsSnapshot.recipients" :key="person.value">{{Number(index)>0?'、':''}}{{person.label||('用户 '+person.value)}}</span><span v-if="!record.settingsSnapshot.recipients?.length">未选择</span></p>
  <p v-if="!record.settingsSnapshot.capturedAtCollection" class="meta">历史记录按已保存的任务快照展示，未记录的姓名显示用户 ID。</p>
  <section v-for="category in record.settingsSnapshot.categories" :key="category.code" class="snapshot-category">
    <h3>{{category.name||digestLabels[category.code]||category.code}} · {{category.count}} 条</h3>
    <pre>{{category.prompt||'未记录提示词'}}</pre>
  </section>
</section>
<section v-if="record.calls" class="digest-calls">
  <h2>大模型流式输出过程</h2>
  <AgentCallRecord v-for="call in record.calls" :key="call.id" :call="call" business/>
  <el-empty v-if="!record.calls.length" description="该次采集尚未产生模型调用记录"/>
</section>
<p v-if="record.observation">{{record.observation}}</p><el-empty v-if="!record.items?.length" :description="record.errorMessage||'快递正在准备中，可稍后刷新'"/><article v-for="(item,index) in record.items" :key="item.candidateId"><p class="category">{{digestLabels[item.category]}} <span v-if="item.supplemental">· 补充精选</span></p><h2>{{Number(index)+1}}. {{item.title}}</h2><p>{{item.summary}}</p><h3>来源事实</h3><div v-for="fact in item.facts" :key="fact.quote"><p>{{fact.text}}</p><blockquote>{{fact.quote}}</blockquote></div><h3>AI 解读</h3><p>{{item.analysis}}</p><h3>适用场景</h3><p>{{item.scenarios}}</p><h3>可用状态与限制</h3><p>{{item.availability}}</p><p>{{item.limitations}}</p><a v-if="source(item.sourceUrl)" :href="source(item.sourceUrl)" target="_blank" rel="noopener noreferrer">{{item.sourceName}} · {{digestTime(item.publishedAt)}} · 查看原文</a></article><section v-if="record.deliveries?.length"><h2>发送记录</h2><p v-for="(person,index) in record.deliveries" :key="Number(index)">{{person.recipientName}} · {{digestLabels[person.state]||person.state||'待发送'}} {{person.errorMessage}}</p></section></template></main></template>
<style scoped>.digest-settings,.digest-calls{margin:24px 0}.snapshot-category{padding:12px 0;border-bottom:1px solid #e2e8f0}.snapshot-category pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:13px;margin:8px 0;padding:12px;background:#f8fafc;border-radius:8px}.digest-detail{max-width:900px;margin:0 auto;padding:24px;background:white;min-height:100vh;line-height:1.9;overflow-wrap:anywhere}.digest-detail header{display:flex;justify-content:space-between}h1{font-size:24px}h2{font-size:20px}h3{font-size:14px;margin-bottom:4px}article{padding:24px 0;border-bottom:1px solid #e2e8f0}p{white-space:pre-wrap;margin:8px 0}.meta{color:#64748b;font-size:13px}.category{color:#2563eb;font-size:13px}blockquote{margin:8px 0;padding:10px 16px;background:#f8fafc;border-left:3px solid #cbd5e1;color:#64748b;font-size:13px}a{color:#2563eb}@media(max-width:600px){.digest-detail{padding:16px}h1{font-size:21px}h2{font-size:18px}}</style>

<script setup lang="ts">
import type {CallRow as Row} from '../../domain/agentCallFeed'
import AgentCallStream from './AgentCallStream.vue'
defineProps<{call:Row;business?:boolean;candidate?:boolean;live?:boolean}>()
const states:Record<string,string>={queued:'排队中',result_ready:'结果已保存',timeout:'执行超时',running:'调用中',succeeded:'已完成',failed:'调用失败',blocked:'待配置',unknown:'结果待核查',cancelled:'已停止',stale_result:'结果已过期',incomplete:'回复不完整'}
const sources:Record<string,string>={ai_digest:'AI前沿快递',interview_questions:'人工面试出题',evaluation_report:'面试评价',application:'招聘业务',candidate_resume:'简历解析',agent_test:'发布校验',agent_debug:'交互调试'}
const kinds:Record<string,string>={ai_digest:'AI前沿快递',report:'报告生成',screen:'简历初筛',recommend:'职位推荐',review:'报告复核',parse:'简历解析',questions:'面试出题',score:'面试评分',director:'面试控制'}
function stamp(value:any){if(!value)return '—';const str=String(value).replace(' ','T'),date=new Date(/[zZ]|[+-]\d\d:\d\d$/.test(str)?str:str+'Z');return isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'medium'}).format(date)}
function pretty(value:any){return JSON.stringify(value,null,2)}
</script>
<template>
<article class="agent-call-record">
  <header><strong>{{kinds[call.kind]||call.kind}}</strong><el-tag :type="call.state==='succeeded'?'success':['failed','blocked','unknown'].includes(call.state)?'warning':'info'">{{states[call.state]||call.state}}</el-tag></header>
  <p class="call-meta">{{sources[call.sourceType]||call.sourceType}} · {{call.versionNo?'发布 v'+call.versionNo:'草稿修订 '+call.sourceRevision}} · {{call.modelName||'模型名称未记录'}}<span v-if="call.attempt>1"> · 第 {{call.attempt}} 次尝试</span></p>
  <p class="call-meta">{{stamp(call.foundTime)}}<span v-if="call.finishedAt||call.state!=='running'"> → {{stamp(call.finishedAt||call.updateTime)}}</span><span v-if="call.latencyMs!=null"> · {{(Number(call.latencyMs)/1000).toFixed(2)}} 秒</span> · {{call.founderName}}</p>
  <p v-if="call.errorMessage||call.errorCode" class="call-error">{{call.errorMessage||call.errorCode}}</p>
  <template v-if="call.output?.report"><p class="call-summary">{{call.output.report.summary}}</p><p v-if="call.output.report.score!=null">参考评分：{{call.output.report.score}} / 100</p></template>
  <template v-if="call.output?.evaluation"><p class="call-summary">{{call.output.evaluation.content}}</p><p v-if="call.output.evaluation.score!=null">参考评分：{{call.output.evaluation.score}} / 10</p></template>
  <p v-if="call.kind==='review'&&call.output?.valid!==undefined">报告复核：{{call.output.valid?'通过':'需核验'}}<span v-if="call.output.issues?.length"> · {{call.output.issues.join('；')}}</span></p>
  <p v-if="Object.keys(call.usage||{}).length" class="call-meta">用量：输入 {{call.usage.prompt_tokens??'—'}} / 输出 {{call.usage.completion_tokens??'—'}} / 合计 {{call.usage.total_tokens??'—'}} tokens</p>
  <AgentCallStream :events="call.streamEvents" :state="call.state" :live="live" :default-open="live&&call.state==='running'"/>
  <details v-if="call.outputText||Object.keys(call.output||{}).length"><summary>{{call.state==='running'?'已收到的回复':'调用结果'}}</summary><pre>{{call.outputText||pretty(call.output)}}</pre></details>
  <details v-if="Object.keys(call.input||{}).length"><summary>调用输入</summary><pre>{{pretty(call.input)}}</pre></details>
  <details v-if="call.promptSnapshot&&!business&&!candidate"><summary>本次提示词</summary><pre>{{call.promptSnapshot}}</pre></details>
  <footer><small>调用记录 {{call.id}}</small><router-link v-if="business&&!candidate&&call.agentId" :to="{path:'/settings/agents',query:{recordId:call.agentId}}">查看智能体调用记录 →</router-link></footer>
</article>
</template>
<style scoped>
.agent-call-record{border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:12px 0;background:#fff}.agent-call-record header{display:flex;align-items:center;justify-content:space-between;gap:12px}.agent-call-record p{font-size:13px;line-height:1.7;margin:8px 0}.call-meta,.agent-call-record small{color:#64748b}.call-error{color:#b45309}.call-summary{white-space:pre-wrap}.agent-call-record details{margin:12px 0}.agent-call-record summary{cursor:pointer;font-size:13px;color:#2563eb}.agent-call-record pre{font-size:12px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;background:#f8fafc;padding:12px;border-radius:8px;max-height:360px;overflow:auto}.agent-call-record footer{display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap;margin-top:12px}.agent-call-record a{font-size:12px;color:#2563eb}
</style>

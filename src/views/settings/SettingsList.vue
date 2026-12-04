<script setup lang="ts">
import {useRoute} from 'vue-router'
import { computed, onActivated, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { FormConfig } from '@skzz/components-base'
import { Constant, dataset, resolveDataset, rows, useDataService, type Dataset, type Row } from '@skzz/libs-base'
import { ElMessage } from 'element-plus'
import { useWindowSize } from '@vueuse/core'
import RecordCards from '@/views/recruitment/RecordCards.vue'
import AgentDebugPanel from './AgentDebugPanel.vue'
import AgentQueuePanel from './AgentQueuePanel.vue'
import ScreeningEvolutionPanel from './ScreeningEvolutionPanel.vue'
import AgentCallHistory from './AgentCallHistory.vue'
import AgentCallsPanel from '@/components/ai/AgentCallsPanel.vue'
import { refreshBusinessKey } from '@/components/platform/presentation'
const route=useRoute()
const props=defineProps<{ model:string;menuId:string;hint:string;optionsKey?:string }>()
const service=useDataService(props.menuId),{width}=useWindowSize()
const data=ref<Dataset>({}),condition=ref<Row>({}),page=ref({page:1,pageSize:20}),defaults=ref<Row>({})
const conditionFC=ref(FormConfig.fromRows([])),editorFC=ref(FormConfig.fromRows([])),options=ref<Row[]>([])
const form=ref<Row>({}),formRef=ref<any>(),editor=ref(false),busy=ref(false),error=ref(''),result=ref<Row>(),resultOpen=ref(false)
const editorBusy=ref(false),editorError=ref(''),savedFields=ref('')
const previewBusy=ref(false)
const testOpen=ref(false),testAgent=ref<Row>(),testBusy=ref(false)
const testModels=computed(()=>boundModels(testAgent.value))
const evolutionOpen=ref(false)
const detailOpen=ref(false),detailData=ref<Row>(),detailBusy=ref(false)
const editorLocked=computed(()=>editorBusy.value||previewBusy.value)
const fields=computed(()=> (data.value.formConfig||[]).flatMap((g:any)=>(g.formItems||[]).map((f:any)=>f.model)))
const agentEditor=computed(()=>props.model==='agent')
const editorModels=computed(()=>boundModels(form.value))
function boundModels(agent?:Row){const ids=Array.isArray(agent?.modelIds)?agent.modelIds:agent?.modelId?[agent.modelId]:[];return ids.map((id:string)=>options.value.find(option=>String(option.value)===String(id))).filter(Boolean) as Row[]}
function modelNames(agent?:Row){return boundModels(agent).map(option=>option.label).join('、')||'未绑定'}
function editableFields(){return Object.fromEntries(fields.value.map((k:string)=>[k,form.value[k]??'']))}
const editorChanged=computed(()=>JSON.stringify(editableFields())!==savedFields.value)
const tableConfig=computed(()=>({columns:data.value.columns||[],multiSelect:false,rowConfig:{drag:false},opsWidth:240}))
const ops=computed(()=>({...data.value.buttonConfig,more:{max:width.value<=720?2:4},filter:(b:Row,row:Row)=>props.model==='agent'&&b.buttonId==='history'?false:b.buttonId==='enable'?row.status==='disabled':['disable','test','publish'].includes(b.buttonId)?row.status!=='disabled':true}))
const statusText:Record<string,string>={enabled:'启用',disabled:'停用',draft:'草稿',published:'已发布',untested:'未测试',running:'测试中',succeeded:'测试通过',failed:'测试未通过',unknown:'结果待核查'}
function kindText(value:string){return (data.value.formConfig||[]).flatMap((g:any)=>g.formItems||[]).find((f:any)=>f.model==='kind')?.options?.find((o:Row)=>o.value===value)?.label||value}
function unwrap(res:any,key:string){const v:any=dataset(res,key);return v?.data??v}
async function load(reset=false){if(reset)page.value.page=1;busy.value=true;error.value=''
  try{const query:Row={[`${props.model}.list`]:{...condition.value,...page.value,requireConfig:Constant.RequireAllConfig},[`${props.model}.defaults`]:{}}
    if(props.optionsKey)query[props.optionsKey]={}
    const res:any=await service.button('search').query(query);data.value=resolveDataset(res,`${props.model}.list`)
    defaults.value=unwrap(res,`${props.model}.defaults`)||{};conditionFC.value=FormConfig.fromRows(data.value.conditionFormConfig||[])
    if(props.optionsKey)options.value=rows(res,props.optionsKey)||[]
  }catch(e:any){error.value=e.message||'设置加载失败'}finally{busy.value=false}}
async function edit(row?:Row){busy.value=true
  try{form.value=row?{...unwrap(await service.button('detail').query({[`${props.model}.detail`]:{id:row.id}}),`${props.model}.detail`),keyAction:'keep',secret:''}:{...defaults.value}
    editorFC.value=FormConfig.fromRows(data.value.formConfig||[])
    if(fields.value.includes('modelIds'))editorFC.value.modify({id:'modelIds',options:options.value})
    if(!row&&Array.isArray(defaults.value.availableKinds)){
      const kind=(data.value.formConfig||[]).flatMap((g:any)=>g.formItems||[]).find((f:any)=>f.model==='kind')
      editorFC.value.modify({id:'kind',options:(kind?.options||[]).filter((o:Row)=>defaults.value.availableKinds.includes(o.value))})
    }
    if(row)editorFC.value.modify({id:'code',attrs:{disabled:true}})
    if(row&&fields.value.includes('kind'))editorFC.value.modify({id:'kind',attrs:{disabled:true}})
    if(fields.value.includes('secret'))editorFC.value.modify({id:'secret',attrs:{disabled:form.value.keyAction!=='replace'}})
    savedFields.value=JSON.stringify(editableFields());editorError.value=''
    editor.value=true
  }catch(e:any){ElMessage.error(e.message||'配置读取失败')}finally{busy.value=false}}
watch(()=>form.value.keyAction,value=>{if(fields.value.includes('secret')){editorFC.value.modify({id:'secret',attrs:{disabled:value!=='replace'}});if(value!=='replace')form.value.secret=''}})
async function persistEditor(){
  const input:Row=Object.fromEntries(fields.value.map((k:string)=>[k,form.value[k]]));if(form.value.id)Object.assign(input,{id:form.value.id,expectedRevision:form.value.revision})
  const res:any=await service.button('save').exec({[`${props.model}.save`]:input})
  Object.assign(form.value,unwrap(res,`${props.model}.save`));form.value.secret=''
  savedFields.value=JSON.stringify(editableFields())
}
async function save(){if(busy.value||editorLocked.value)return;editorBusy.value=true;editorError.value=''
  try{const valid=await formRef.value?.validate?.();if(valid===false)return
    await persistEditor();if(!agentEditor.value)editor.value=false;ElMessage.success('配置已保存');await load()
  }catch(e:any){editorError.value=e.message||'配置保存失败';ElMessage.error(editorError.value)}finally{editorBusy.value=false}}
function capacityUpdated(agent:Row){detailData.value=agent;load()}
async function showDetail(row:Row){busy.value=true
  try{detailData.value=unwrap(await service.button('detail').query({'agent.detail':{id:row.id}}),'agent.detail');detailOpen.value=true}
  catch(e:any){ElMessage.error(e.message||'智能体详情读取失败')}finally{busy.value=false}}
let callRefreshSequence=0
async function refreshCalls(page=1){if(!detailData.value||detailBusy.value)return;const id=detailData.value.id,sequence=++callRefreshSequence;detailBusy.value=true
  try{const next=unwrap(await service.button('detail').query({'agent.detail':{id,callPage:page}}),'agent.detail');if(detailOpen.value&&sequence===callRefreshSequence&&String(detailData.value?.id)===String(id))detailData.value=next}
  catch(e:any){ElMessage.error(e.message||'调用记录读取失败')}finally{detailBusy.value=false}}
watch(()=>route.query.recordId,id=>{if(props.model==='agent'&&/^\d+$/.test(String(id)))showDetail({id:String(id)})},{immediate:true})
async function showVersions(){if(!detailData.value||detailBusy.value)return;detailBusy.value=true
  try{const res:any=await service.button('history').query({'agent.history':{id:detailData.value.id}});result.value={versions:unwrap(res,'agent.history')};resultOpen.value=true}
  catch(e:any){ElMessage.error(e.message||'版本记录读取失败')}finally{detailBusy.value=false}}
async function showTest(row:Row){busy.value=true
  try{testAgent.value={...unwrap(await service.button('detail').query({'agent.detail':{id:row.id}}),'agent.detail')};testOpen.value=true}
  catch(e:any){ElMessage.error(e.message||'智能体测试配置读取失败')}finally{busy.value=false}}
async function action(button:Row,row:Row){if(button.buttonId==='test'&&agentEditor.value){await showTest(row);return}if(button.buttonId==='detail'&&agentEditor.value){await showDetail(row);return}if(button.buttonId==='modify'||button.buttonId==='detail'){await edit(row);return}busy.value=true
  try{const id=button.buttonId;if(!['test','publish','disable','enable','history'].includes(id))return
    if(agentEditor.value&&id==='publish'){
      const latest=unwrap(await service.button('detail').query({'agent.detail':{id:row.id}}),'agent.detail')
      if(String(latest.revision)!==String(row.revision)){await load();ElMessage.warning('智能体草稿已更新，列表已刷新，请核对后重新发布');return}
      detailData.value=latest;detailOpen.value=true
    }
    const res:any=await service.button(id).query({[`${props.model}.${id}`]:{id:row.id,...(id==='history'?{}:{expectedRevision:row.revision,...(agentEditor.value&&['test','publish'].includes(id)?{requestKey:crypto.randomUUID()}: {})})}},id==='test'||id==='publish'?{requestTimeout:props.model==='agent'?(id==='publish'?1050000:780000):250000}:undefined)
    const output=unwrap(res,`${props.model}.${id}`)
    if(output?.operationId){ElMessage.success('任务已受理，可在智能体详情查看进度与结果')}
    else if(id==='test'){result.value=output;resultOpen.value=true;ElMessage.info('测试结果已更新，请查看详情')}
    else if(id==='history'){result.value={versions:output};resultOpen.value=true}
    else ElMessage.success('操作已保存')
    await load();if(agentEditor.value&&detailOpen.value)await refreshCalls()
  }catch(e:any){const message=e.message||'操作未完成';await load();ElMessage.error(message)}finally{busy.value=false}}
function reset(){condition.value={};load(true)}
provide(refreshBusinessKey,()=>load());const refresh=()=>load()
onMounted(()=>{load();window.addEventListener('hr:refresh-page',refresh)});onActivated(()=>load());onBeforeUnmount(()=>window.removeEventListener('hr:refresh-page',refresh))
</script>
<template>
  <zz-page :view-mode="width<=720?'cards':'table'" v-loading="busy">
    <template #btn><zz-button v-if="defaults.canIncrease!==false" :btn="{buttonId:'increase'}" :handler="()=>edit()"/></template>
    <template #description><p class="settings-hint">{{hint}}</p></template><template #top><el-alert v-if="error" :title="error" type="error" :closable="false"/></template>
    <template #condition><ZZForm v-model="condition" :form-config="conditionFC" inline hidden-submit show-reset @submit="load(true)" @change="load(true)" @reset="reset"/></template>
    <template #grid="{ viewMode }">
      <RecordCards v-if="viewMode === 'cards'" :datas="data.datas" :columns="data.columns" :ops="ops" :menu-id="menuId" @action="action"><template #status="{row}">{{statusText[row.status]||row.status}}</template><template #lastTestState="{row}">{{statusText[row.lastTestState]||row.lastTestState}}</template><template #pdfInputMode="{row}">{{row.pdfInputMode==='file'?'模型直接读取PDF':'文字交给模型解析'}}</template><template #kind="{row}">{{kindText(row.kind)}}</template></RecordCards>
      <zz-table v-else :datas="data.datas" :config="tableConfig" :ops="ops" @modify="(b:Row,r:Row)=>action(b,r)" @detail="(b:Row,r:Row)=>action(b,r)" @test="(b:Row,r:Row)=>action(b,r)" @publish="(b:Row,r:Row)=>action(b,r)" @disable="(b:Row,r:Row)=>action(b,r)" @enable="(b:Row,r:Row)=>action(b,r)" @history="(b:Row,r:Row)=>action(b,r)"><template #status="{scope}">{{statusText[scope.row.status]||scope.row.status}}</template><template #lastTestState="{scope}">{{statusText[scope.row.lastTestState]||scope.row.lastTestState}}</template><template #pdfInputMode="{scope}">{{scope.row.pdfInputMode==='file'?'模型直接读取PDF':'文字交给模型解析'}}</template><template #kind="{scope}">{{kindText(scope.row.kind)}}</template></zz-table>
    </template>
    <template #pagination><pagination v-model="page" :config="data.pageInfo" @pagination="load()"/></template>
    <template #modal>
      <el-dialog v-model="evolutionOpen" title="初筛每周自进化" width="min(1100px,96vw)" destroy-on-close><ScreeningEvolutionPanel v-if="evolutionOpen&&detailData" :agent="detailData"/></el-dialog>
      <el-dialog v-model="testOpen" :title="`${testAgent?.name||'智能体'} · 交互测试`" class="hr-content-dialog agent-test-dialog" width="min(1000px,96vw)" :close-on-click-modal="false" :close-on-press-escape="!testBusy" :show-close="!testBusy" destroy-on-close fullscreen>
        <AgentDebugPanel v-if="testOpen&&testAgent" :agent="testAgent" :models="testModels" @busy="testBusy=$event"/><AgentCallsPanel v-if="testOpen&&testAgent?.id" :target="{scope:'agent',id:testAgent.id}" title="测试调用记录"/>
      </el-dialog>
      <el-dialog v-model="editor" :title="agentEditor?(form.id?'编辑智能体':'新增智能体'):(form.id?'编辑配置':'新增配置')" :fullscreen="agentEditor" :class="{'agent-editor-dialog':agentEditor}" width="min(900px,96vw)" :close-on-click-modal="false" :close-on-press-escape="!editorLocked" :show-close="!editorLocked" destroy-on-close>
        <div :class="{'agent-editor-layout':agentEditor}"><div :class="{'agent-editor-column':agentEditor}"><div class="settings-editor-body" v-loading="editorBusy" :aria-busy="editorLocked">
          <p v-if="fields.includes('secret')" class="settings-hint">密钥{{form.credentialConfigured?'已配置':'未配置'}}；原值不回显，保留/替换/清除由你明确选择。</p><p v-if="fields.includes('secret')" class="settings-hint">模型配置保存并通过连接测试后，所有绑定它的智能体的新调用会自动使用更新后的配置，无需逐个重新发布。</p>
          <div :inert="editorLocked"><ZZForm ref="formRef" v-model="form" :form-config="editorFC" :rules="data.ruleConfig" hidden-submit label-position="top"><template #btns><span/></template></ZZForm></div>
          <p v-if="agentEditor" class="settings-save-state">{{editorChanged?'当前有未保存修改；右侧测试使用当前编辑内容。':`已保存草稿修订：${form.revision??'尚未保存'}`}}</p>
          <el-alert v-if="editorError" :title="editorError" type="error" :closable="false" role="alert"/>
        </div><div v-if="agentEditor" class="settings-editor-actions agent-form-actions"><div :inert="editorLocked" :class="{'settings-disabled':editorLocked}"><zz-button :btn="{buttonId:'save'}" :handler="save"/></div><el-button :disabled="editorLocked" @click="editor=false;form.secret=''">关闭</el-button></div></div><div v-if="agentEditor&&editor" class="agent-editor-preview"><AgentDebugPanel :agent="form" :models="editorModels" :locked="editorBusy" @busy="previewBusy=$event"/></div></div>
        <template v-if="!agentEditor" #footer><div class="settings-editor-actions"><el-button :disabled="editorLocked" @click="editor=false;form.secret=''">关闭</el-button><div :inert="editorLocked" :class="{'settings-disabled':editorLocked}"><zz-button :btn="{buttonId:'save'}" :handler="save"/></div></div></template>
      </el-dialog>
      <el-dialog v-model="resultOpen" :title="result?.versions?'发布版本记录':'连接测试结果'" class="hr-content-dialog settings-result-dialog" :fullscreen="!!result?.versions" width="min(820px,96vw)"><template v-if="result?.versions"><el-empty v-if="!result.versions.length" description="暂无发布版本"/><article v-for="version in result.versions" :key="version.id" class="settings-result"><strong>v{{version.versionNo}}</strong><p>{{new Date(version.publishedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}} · {{kindText(version.kind)}}</p><pre>{{version.prompt}}</pre></article></template><template v-else><p>测试状态：{{statusText[result?.lastTestState]||'待核查'}}</p><p v-if="result?.testErrorMessage">原因：{{result.testErrorMessage}}</p><p v-if="result?.lastTestErrorCode">说明：{{result.lastTestErrorCode}}</p><p v-if="result?.latencyMs!=null">耗时：{{result.latencyMs}}ms</p><p v-if="result?.usage">模型返回用量：{{result.usage}}</p><p class="settings-hint">连接测试只验证接口连通和鉴权，发布时另行校验业务输出结构。</p></template></el-dialog>
      <el-dialog v-model="detailOpen" class="hr-content-dialog settings-agent-detail-dialog" title="智能体详情" destroy-on-close fullscreen append-to-body>
        <section v-if="detailData" class="agent-detail" v-loading="detailBusy"><header><h2>{{detailData.name}}</h2><zz-button :menu-id="menuId" :btn="{buttonId:'history',label:'版本记录'}" :handler="showVersions"/></header><dl><dt>智能体编号</dt><dd>{{detailData.code}}</dd><dt>用途</dt><dd>{{kindText(detailData.kind)}}</dd><dt>绑定模型（轮询）</dt><dd>{{modelNames(detailData)}}</dd><dt>发布状态</dt><dd>{{statusText[detailData.status]||detailData.status}}</dd><dt>草稿修订</dt><dd>{{detailData.revision}}</dd><dt>历史发布版本</dt><dd>{{detailData.versionNo}}</dd><dt>发布校验</dt><dd>{{statusText[detailData.lastTestState]||'未测试'}}</dd></dl><p v-if="detailData.lastTestErrorCode">校验说明：{{detailData.lastTestErrorCode}}</p><AgentQueuePanel class="hr-detail-section" :agent="detailData" @updated="capacityUpdated"/><zz-button v-if="detailData.kind==='screen'" menu-id="agentList" :btn="{buttonId:'evolutionDetail',label:'每周自进化'}" :handler="()=>evolutionOpen=true"/><section class="hr-detail-section"><h3>用途说明</h3><p>{{detailData.description||'暂无说明'}}</p><details><summary>当前草稿提示词</summary><pre>{{detailData.prompt}}</pre></details></section><p class="settings-hint">模型地址、密钥和调用参数更新并通过连接测试后，新调用自动使用最新模型配置，无需重新发布智能体。历史记录保留当次调用的配置和结果，历史报错不代表当前连接状态。</p><section class="hr-detail-section"><h3>调用与历史记录</h3><AgentCallsPanel v-if="detailOpen" :target="{scope:'agent',id:detailData.id}" title="实时调用过程" :default-open="busy"/><AgentCallHistory v-if="detailOpen" :history="detailData.calls" :busy="detailBusy" @refresh="refreshCalls"/></section></section>
      </el-dialog>
    </template>
  </zz-page>
</template>
<style scoped>:global(.agent-test-dialog .el-dialog__body){height:min(760px,78vh);overflow:auto}@media(max-width:720px){:global(.agent-test-dialog .el-dialog__body){height:auto;max-height:78vh}}</style>
<style scoped>.settings-hint{font-size:13px;line-height:1.8;color:#94a3b8;margin:0 0 14px}.settings-result{padding:12px 0;border-bottom:1px solid #e2e8f0}.settings-result pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:13px}.settings-editor-body{max-height:62vh;overflow:auto;padding:0 4px}.settings-editor-actions{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap}.settings-disabled{opacity:.55}.settings-save-state{font-size:13px;color:var(--el-text-color-secondary);line-height:1.7}.agent-editor-column{display:flex;flex-direction:column;min-height:0}.agent-editor-column .settings-editor-body{flex:1}.agent-form-actions{flex-shrink:0;border-top:1px solid var(--el-border-color-lighter);padding:16px 16px 0 0;margin-top:12px}@media(max-width:720px){.settings-editor-body{max-height:60vh}.settings-editor-actions{gap:8px}}</style>
<style scoped>
:global(.agent-editor-dialog){display:flex;flex-direction:column;padding:20px 28px!important}:global(.agent-editor-dialog .el-dialog__header){flex-shrink:0}:global(.agent-editor-dialog .el-dialog__body){flex:1;min-height:0;overflow:hidden}:global(.agent-editor-dialog .el-dialog__footer){flex-shrink:0;border-top:1px solid var(--el-border-color-lighter);padding-top:14px}.agent-editor-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px;height:100%;min-height:0}.agent-editor-layout .settings-editor-body{max-height:none;min-height:0;overflow:auto;padding-right:16px}.agent-editor-preview{min-width:0;min-height:0;border-left:1px solid var(--el-border-color-lighter);padding-left:24px}@media(max-width:720px){:global(.agent-editor-dialog){padding:16px!important}:global(.agent-editor-dialog .el-dialog__body){overflow:auto}.agent-editor-layout{display:block;height:auto}.agent-editor-layout .settings-editor-body{overflow:visible;padding-right:0}.agent-editor-preview{border-left:0;border-top:1px solid var(--el-border-color-lighter);padding:20px 0 0;margin-top:20px}}
</style>
<style scoped>:global(.settings-agent-detail-dialog){max-width:100vw}:global(.settings-result-dialog .el-dialog__body){max-height:70vh;overflow:auto}.agent-detail header{display:flex;justify-content:space-between;align-items:center;gap:16px}.agent-detail h2{margin:0;font-size:20px}.agent-detail h3{font-size:15px;margin-top:24px}.agent-detail dl{display:grid;grid-template-columns:120px minmax(0,1fr);gap:12px 16px;font-size:14px;padding:20px 0;border-bottom:1px solid var(--el-border-color-lighter)}.agent-detail dt{color:var(--el-text-color-secondary)}.agent-detail dd{margin:0;overflow-wrap:anywhere}.agent-detail pre{font:inherit;font-size:13px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}.agent-detail p{font-size:13px;line-height:1.8;overflow-wrap:anywhere}</style>

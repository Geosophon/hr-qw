<script setup lang="ts">
defineOptions({name:'hr_aiDigestList'})
import {computed,provide,reactive} from 'vue'
import {useRouter} from 'vue-router'
import {FormConfig} from '@skzz/components-base'
import {Constant,dataset,resolveDataset,useDataService} from '@skzz/libs-base'
import {useWindowSize} from '@vueuse/core'
import {useAiDigest,digestLabels,digestTime} from '@/domain/aiDigest'
import {refreshBusinessKey} from '@/components/platform/presentation'
import AgentCallsPanel from '@/components/ai/AgentCallsPanel.vue'
import RecordCards from '@/views/recruitment/RecordCards.vue'
const service=useDataService('aiDigestList'),router=useRouter(),{width}=useWindowSize()
const vm=reactive(useAiDigest(async(action,input)=>{const button=({list:'search',saveSettings:'saveSettings',sendNow:'sendNow'} as Record<string,string>)[action]||action;const key='aiDigest.'+action;if(action==='list')input={...input,requireConfig:input.requireConfig?Constant.RequireAllConfig:Constant.RequireDataConfig};const response=await service.button(button).query({[key]:input});if(action==='list')return resolveDataset(response,key);const result:any=dataset(response,key);return result?.data??result}))
const filters=computed(()=>FormConfig.fromRows(vm.data.conditionFormConfig||[]))
const rows=computed(()=>vm.rows.map(row=>({...row,state:digestLabels[row.state]||row.state,dispatchState:digestLabels[row.dispatchState]||row.dispatchState,triggerKind:digestLabels[row.triggerKind]||row.triggerKind,foundTime:digestTime(row.foundTime)})))
const table=computed(()=>({columns:[...(vm.data.columns||[]),{field:'actions',title:'操作',slot:'actions',width:100,visible:true,fixed:'right'}],multiSelect:false}))
function detail(row:any){void router.push('/ai-digests/'+row.id)}
provide(refreshBusinessKey,()=>vm.load())
</script>
<template>
  <zz-page list-title="AI前沿快递" :list-count="vm.total" :view-mode="width<=720?'cards':'table'" v-loading="vm.busy">
    <template #description><p class="digest-note">每日精选 AI 前沿资讯，每天北京时间 09:00 发送。点击设置可调整分类数量、提示词和接收人，也可手动采集并总结后发送。</p></template>
    <template #condition><ZZForm v-model="vm.condition" :form-config="filters" inline hidden-submit show-reset @submit="vm.load(true)" @reset="vm.reset"/></template>
    <template #listTools><el-switch v-model="vm.autoRefresh" active-text="自动刷新" aria-label="列表自动刷新"/></template>
    <template #btn><zz-button :btn="{buttonId:'settings',label:'设置'}" :handler="vm.openSettings"/></template>
    <template #top><el-alert v-if="vm.error" :title="vm.error" type="error" :closable="false"/></template>
    <template #default>
      <RecordCards v-if="width<=720" :datas="rows" :columns="vm.data.columns||[]" :ops="{btns:[{buttonId:'detail',label:'查看详情'}]}" menu-id="aiDigestList" @action="(_,row)=>detail(row)"/>
      <zz-table v-else :datas="rows" :config="table" :ops="{btns:[]}"><template #actions="{scope}"><zz-button :btn="{buttonId:'detail',label:'查看详情',link:true,text:true}" :handler="()=>detail(scope.row)"/></template></zz-table>
      <el-dialog v-model="vm.settingsOpen" title="AI前沿快递设置" width="780px" :close-on-click-modal="!vm.settingsBusy" :close-on-press-escape="!vm.settingsBusy" :show-close="!vm.settingsBusy" append-to-body class="ai-digest-settings">
        <el-alert v-if="vm.settingsError" :title="vm.settingsError" type="error" :closable="false"/>
        <el-alert v-if="vm.message" :title="vm.message" type="success" :closable="false"/>
        <el-form v-if="vm.settingsLoaded" label-position="top" :disabled="vm.settingsBusy">
          <el-alert v-if="!vm.form.enabled||!vm.form.agentReady" title="采集前请启用快递功能并发布资讯智能体。" type="warning" :closable="false"/>
          <el-alert v-if="!vm.form.wecomEnabled" title="采集与总结可独立进行，发送前需启用企微 API。" type="warning" :closable="false"/>
          <section v-for="category in vm.form.categories" :key="category.code" class="digest-category"><header><h3>{{category.name}}</h3><el-input-number v-model="category.count" :min="0" :max="20" :precision="0" :aria-label="category.name+'数量'"/></header><el-form-item label="提示词"><el-input v-model="category.prompt" type="textarea" :rows="3" maxlength="4000" show-word-limit/></el-form-item></section>
          <p>每期目标共 {{vm.quantity}} 条，0 条分类跳过，每期最多 30 条。</p>
          <el-form-item label="接收人" required><el-select v-model="vm.form.recipientIds" multiple filterable remote :remote-method="vm.searchPeople" :loading="vm.peopleBusy" :multiple-limit="20" placeholder="搜索并选择内部员工" style="width:100%"><el-option v-for="person in vm.people" :key="person.value" :value="person.value" :label="person.label"/></el-select></el-form-item>
          <p class="digest-note">保存后用于每日定时发送。手动操作请先采集并总结，完成后核对内容，再点击发送。修改分类数量或提示词后需要重新采集。</p>
        </el-form>
        <el-skeleton v-else-if="vm.settingsBusy" :rows="6" animated/>
        <section v-if="vm.draft" class="digest-preview">
          <h3>{{digestLabels[vm.draft.state]||vm.draft.state}} · {{vm.draft.itemCount||0}} / {{vm.draft.targetCount||vm.quantity}} 条</h3>
          <el-alert v-if="vm.progressError||vm.draft.errorMessage" :title="vm.progressError||vm.draft.errorMessage" type="error" :closable="false"/>
          <el-alert v-if="vm.draft.degradation" :title="vm.draft.degradation" type="warning" :closable="false"/>
          <AgentCallsPanel v-if="vm.settingsOpen" :key="vm.draft.id" :target="{scope:'ai_digest',id:vm.draft.id}" title="实时采集与总结过程" default-open business/>
          <article v-for="(item,index) in vm.draft.items||[]" :key="item.candidateId"><h4>{{Number(index)+1}}. {{item.title}}</h4><p>{{item.summary}}</p><p>{{item.analysis}}</p><a :href="item.sourceUrl" target="_blank" rel="noopener noreferrer">{{item.sourceName}}</a></article>
        </section>
        <template #footer><el-button :disabled="vm.settingsBusy" @click="vm.settingsOpen=false">关闭</el-button><zz-button :btn="{buttonId:'saveSettings',label:'保存设置'}" :disabled="!vm.settingsLoaded||vm.settingsBusy" :handler="vm.save"/><zz-button :btn="{buttonId:'collect',label:vm.collecting?'采集总结中…':'采集并总结'}" :disabled="!vm.settingsLoaded||vm.settingsBusy||vm.collecting" :handler="vm.collect"/><zz-button :btn="{buttonId:'sendNow',label:'发送'}" :disabled="!vm.canSend||vm.settingsBusy" :handler="vm.send"/></template>
      </el-dialog>
    </template>
    <template #pagination><pagination v-model="vm.page" :config="vm.data.pageInfo||{count:0}" @pagination="vm.load()"/></template>
  </zz-page>
</template>
<style scoped>.digest-note{font-size:13px;line-height:1.8;color:var(--el-text-color-secondary)}.digest-category{border-bottom:1px solid var(--el-border-color-lighter);padding:16px 0}.digest-category header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}.digest-category h3{font-size:15px;margin:0}:global(.ai-digest-settings){max-width:calc(100vw - 24px)}:global(.ai-digest-settings .el-dialog__body){max-height:65vh;overflow:auto}</style>

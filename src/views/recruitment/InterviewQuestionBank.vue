<script setup lang="ts">
import {computed,provide,reactive,ref} from 'vue'
import {useWindowSize} from '@vueuse/core'
import {FormConfig} from '@skzz/components-base'
import {dataset,useDataService} from '@skzz/libs-base'
import {refreshBusinessKey} from '@/components/platform/presentation'
import {useInterviewQuestionBank} from '@/domain/interviewQuestionBank'
import {difficultyLabels,dimensionLabels,questionMinutes} from '@/domain/interviewQuestions'
import RecordCards from './RecordCards.vue'
const service=useDataService('interviewQuestionBank'),{width}=useWindowSize(),conditionKey=ref(0)
const vm=reactive(useInterviewQuestionBank(async(action,input)=>{const key='interviewQuestionBank.'+action;const res=await service.button(action==='detail'?'detail':'search').query({[key]:input});const data:any=dataset(res,key);return data?.data??data}))
const conditionFC=computed(()=>FormConfig.fromRows([{formItems:[
  {id:'keyword',model:'keyword',type:'ZZInput',span:24,attrs:{label:'搜索关键词',placeholder:'题干或参考答案',maxlength:120,clearable:true}},
  {id:'jobId',model:'jobId',type:'ZZSelect',span:24,attrs:{label:'所属职位',placeholder:'全部职位',clearable:true,filterable:true},options:vm.jobs},
  {id:'difficulty',model:'difficulty',type:'ZZSelect',span:24,attrs:{label:'题目难度',placeholder:'全部难度',clearable:true},options:Object.entries(difficultyLabels).map(([value,label])=>({value,label}))},
  {id:'dimension',model:'dimension',type:'ZZSelect',span:24,attrs:{label:'能力维度',placeholder:'全部能力维度',clearable:true},options:Object.entries(dimensionLabels).map(([value,label])=>({value,label}))},
]}]))
function resetConditions(){vm.condition={};conditionKey.value++;void vm.load(true)}
provide(refreshBusinessKey,()=>{void vm.load()})
const columns=[{field:'text',title:'题干',minWidth:300,visible:true},{field:'jobTitle',title:'所属职位',width:180,visible:true},{field:'difficultyLabel',title:'难度',width:90,visible:true},{field:'dimensionLabel',title:'能力维度',width:120,visible:true},{field:'minutes',title:'建议用时（分钟）',width:140,visible:true},{field:'founderName',title:'收录人',width:120,visible:true},{field:'time',title:'收录时间',width:180,visible:true}]
const rows=computed(()=>vm.rows.map(q=>({...q,jobTitle:q.job?.title,minutes:questionMinutes(q.seconds),difficultyLabel:difficultyLabels[q.difficulty],dimensionLabel:dimensionLabels[q.dimension],time:stamp(q.foundTime)})))
const config={columns:[...columns,{field:'actions',title:'操作',slot:'actions',width:100,fixed:'right',visible:true}],multiSelect:false}
function stamp(value:unknown){return value?new Date(String(value)).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—'}
</script>
<template>
  <zz-page list-title="面试题库" :list-count="vm.total" :view-mode="width<=720?'cards':'table'" v-loading="vm.busy">
    <template #description><p class="bank-note">查看本次面试确认收录的题目及参考答案，支持按所属职位查询。</p></template>
    <template #condition><ZZForm :key="conditionKey" v-model="vm.condition" :form-config="conditionFC" inline hidden-submit show-reset @submit="vm.load(true)" @change="vm.load(true)" @reset="resetConditions"/></template>
    <template #top><el-alert v-if="vm.error" :title="vm.error" type="error" :closable="false"/><el-alert v-if="vm.jobError" :title="vm.jobError" type="warning" :closable="false"><el-button text @click="vm.loadJobs">重试职位筛选</el-button></el-alert></template>
    <template #grid="{viewMode}">
      <RecordCards v-if="viewMode==='cards'" :datas="rows" :columns="columns" menu-id="interviewQuestionBank"><template #actions="{row}"><zz-button :menu-id="'interviewQuestionBank'" :btn="{buttonId:'detail',label:'查看详情',link:true,text:true}" :handler="()=>vm.detail(row)"/></template></RecordCards>
      <zz-table v-else :datas="rows" :config="config" :ops="{btns:[]}"><template #actions="{scope}"><zz-button :menu-id="'interviewQuestionBank'" :btn="{buttonId:'detail',label:'查看详情',link:true,text:true}" :handler="()=>vm.detail(scope.row)"/></template></zz-table>
    </template>
    <template #pagination><pagination v-model="vm.page" :config="{count:vm.total,...vm.page}" @pagination="vm.load()"/></template>
    <template #modal>
      <el-dialog v-model="vm.detailOpen" title="面试题目详情" class="hr-content-dialog interview-question-detail-dialog" width="min(960px,96vw)" append-to-body>
        <div v-loading="vm.detailBusy">
          <template v-if="vm.record">
            <section class="hr-detail-section"><h3>题目信息</h3><dl class="recruitment-summary bank-summary"><div><dt>所属职位</dt><dd>{{vm.record.job?.title}}</dd></div><div><dt>难度与能力维度</dt><dd>{{difficultyLabels[vm.record.difficulty]}} · {{dimensionLabels[vm.record.dimension]}}</dd></div><div><dt>建议用时</dt><dd>{{questionMinutes(vm.record.seconds)}}分钟</dd></div></dl></section>
            <section class="hr-detail-section"><h3>题干</h3><p class="bank-text">{{vm.record.text}}</p></section>
            <section class="hr-detail-section"><h3>参考答案 / 评分要点</h3><p class="bank-text">{{vm.record.reference}}</p></section>
            <p class="bank-note">收录人：{{vm.record.founderName}} · 收录时间：{{stamp(vm.record.foundTime)}}</p>
          </template>
        </div>
        <template #footer><el-button @click="vm.detailOpen=false">关闭</el-button></template>
      </el-dialog>
    </template>
  </zz-page>
</template>
<style scoped>
.bank-note{font-size:13px;line-height:1.8;color:var(--el-text-color-secondary);margin:0}.bank-text{white-space:pre-wrap;line-height:1.9;overflow-wrap:anywhere;font-size:14px}.bank-summary{margin:0;gap:16px}.bank-summary dt{font-size:13px;color:var(--el-text-color-secondary)}.bank-summary dd{margin:6px 0 0;font-size:14px;color:var(--el-text-color-primary);overflow-wrap:anywhere}
</style>

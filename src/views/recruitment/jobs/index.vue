<script setup lang="ts">
import { onMounted, onBeforeUnmount, provide, ref, computed } from 'vue'
import { FormConfig } from '@skzz/components-base'
import { Constant, resolveDataset, dataset as resultDataset, rows, useDataService, type Row, type Dataset } from '@skzz/libs-base'
import { useWindowSize } from '@vueuse/core'
import { ElMessage, ElMessageBox } from 'element-plus'
import JobCards from './JobCards.vue'
import JobInterviewers from './JobInterviewers.vue'
import WorkLocationPicker from './WorkLocationPicker.vue'
import { refreshBusinessKey } from '@/components/platform/presentation'

defineOptions({ name: 'hrJobList' })
const service = useDataService('jobList')
const { width } = useWindowSize()
const operations = computed(() => ({ ...data.value.buttonConfig, btns: (data.value.buttonConfig?.btns||[]).map((entry:Row)=>entry.btn?.buttonId==='close'?{...entry,btn:{...entry.btn,label:'撤销'}}:entry), more: { max: width.value <= 720 ? 2 : 4 }, filter: (button:Row,row:Row) => row.status==='published'?!['modify','delete','publish'].includes(String(button.buttonId)):button.buttonId!=='close' }))
const data = ref<Dataset>({}), condition = ref<Row>({}), page = ref({ page: 1, pageSize: 20 })
const conditionFC = ref(FormConfig.fromRows([])), editorFC = ref(FormConfig.fromRows([]))
const tableConfig = computed(() => ({ columns: data.value.columns || [], multiSelect: false, rowConfig: { drag: false }, opsWidth: 300 }))
const loading = ref(false), failed = ref(false), busy = ref(false), editor = ref(false), viewOnly = ref(false)
const form = ref<Row>({}), formRef = ref<any>(), departments = ref<Row[]>([]), categories = ref<Row[]>([])
const versions = ref<Row[]>([]), historyOpen = ref(false), currentVersion = ref<Row>()
const targetLabels: Record<string, string> = { any: '不限', campus: '应届生', social: '社会招聘' }
const statusLabels: Record<string, string> = { draft: '草稿', published: '招聘中', closed: '已撤销' }
const knownFields = computed(() => (data.value.formConfig || []).flatMap((g: any) => g.formItems || []).map((f: any) => f.model))
const selectedJobTitle = ref('')
const interviewerEditor = ref(false), interviewerJobId = ref('')
function configureInterviewers(row: Row) { interviewerJobId.value = String(row.id); interviewerEditor.value = true }
const regions = ref<{ code: string; name: string; parentCode: string; level: string }[]>([])
function payload(response: any, key: string) { const value: any = resultDataset(response, key); return value?.data ?? value }
async function load(reset = false) {
  if (reset) page.value.page = 1
  loading.value = true; failed.value = false
  try {
    const res: any = await service.button('search').query({ 'job.list': { ...condition.value, ...page.value, requireConfig: Constant.RequireAllConfig }, 'job.departments': {}, 'job.categories': {}, 'job.regions': {} })
    data.value = resolveDataset(res, 'job.list')
    conditionFC.value = FormConfig.fromRows(data.value.conditionFormConfig || [])
    departments.value = rows(res, 'job.departments') || []
    categories.value = rows(res, 'job.categories') || []
    regions.value = (rows(res, 'job.regions') || []).map(r => ({ code: String(r.code), name: String(r.name), parentCode: String(r.parentCode), level: String(r.level) }))
    conditionFC.value.modify({ id: 'categoryId', options: categories.value })
  } catch { failed.value = true } finally { loading.value = false }
}
provide(refreshBusinessKey, () => load())
function reset() { condition.value = {}; load(true) }
async function openEditor(row?: Row, detail = false) {
  busy.value = true
  try {
    form.value = row ? payload(await service.button('detail').query({ 'job.detail': { id: row.id } }), 'job.detail') : { headcount: '若干', targetType: 'any', education: 'any', sortOrder: 0, interviewDurationMinutes: 30, firstInterviewMode: 'digital' }
    if (form.value.headcount == null) form.value.headcount = '若干'
    form.value.locationRegions ||= '[]'
    editorFC.value = FormConfig.fromRows(data.value.formConfig || [])
    editorFC.value.modify({ id: 'departmentId', options: departments.value })
    editorFC.value.modify({ id: 'categoryId', options: categories.value })
    // Field definitions and labels remain backend driven; only editor state is changed here.
    if (row) editorFC.value.modify({ id: 'jobCode', attrs: { disabled: true } })
    viewOnly.value = detail || form.value.status==='published'; editor.value = true
  } finally { busy.value = false }
}
async function save() {
  if (busy.value || viewOnly.value) return
  const valid = await formRef.value?.validate()
  if (valid === false) return
  busy.value = true
  try {
    const draft: Row = Object.fromEntries(knownFields.value.map((key: string) => [key, form.value[key]]))
    draft.locationRegions = form.value.locationRegions
    if (form.value.id) Object.assign(draft, { id: form.value.id, expectedRevision: form.value.revision })
    await service.button('save').exec({ 'job.save': draft })
    ElMessage.success('草稿已保存；公开内容在发布后更新')
    editor.value = false; await load()
  } finally { busy.value = false }
}
async function act(action: 'publish' | 'close', row: Row) {
  if (busy.value) return
  if (action === 'publish' && !row.categoryId) { ElMessage.warning('请先编辑职位并选择分类，再发布'); return }
  try { await ElMessageBox.confirm(action === 'publish' ? '将当前已保存草稿发布到应聘端，确认继续？' : '撤销发布后，应聘端不再展示此职位，已有投递和发布版本会保留。确认撤销？', action === 'publish' ? '发布职位' : '撤销发布', { confirmButtonText: action === 'publish' ? '确认发布' : '确认撤销', cancelButtonText: '取消', type: 'warning' }) }
  catch { return }
  busy.value = true
  try {
    await service.button(action).exec({ [`job.${action}`]: { id: row.id, expectedRevision: row.revision } })
    ElMessage.success(action === 'publish' ? '职位已发布' : '职位已撤销发布'); await load()
  } finally { busy.value = false }
}
async function remove(row:Row){
  if(busy.value)return
  if(row.status==='published'){ElMessage.info('请先撤销发布，再删除职位');return}
  try{await ElMessageBox.confirm('删除后职位将从管理列表移除，已有投递及发布版本保留。','删除职位',{confirmButtonText:'确认删除',cancelButtonText:'取消',type:'warning'})}catch{return}
  busy.value=true
  try{await service.button('delete').exec({'job.delete':{id:row.id,expectedRevision:row.revision}});ElMessage.success('职位已删除');await load()}finally{busy.value=false}
}
async function history(row: Row) {
  busy.value = true
  try { versions.value = rows(await service.button('history').query({ 'job.history': { id: row.id } }), 'job.history') || []; selectedJobTitle.value = row.title; currentVersion.value = versions.value[0]; historyOpen.value = true }
  finally { busy.value = false }
}
function refresh() { load() }
onMounted(() => { load(); window.addEventListener('hr:refresh-page', refresh) })
onBeforeUnmount(() => window.removeEventListener('hr:refresh-page', refresh))
</script>
<template>
  <zz-page :view-mode="width <= 720 ? 'cards' : 'table'" class="hr-jobs-page" v-loading="loading || busy">
    <template #btn><zz-button :btn="{ buttonId: 'increase' }" :handler="() => openEditor()" /></template>
    <template #description><p class="job-page-hint">已发布职位需先撤销发布，再编辑或删除。</p></template><template #top><el-alert v-if="failed" title="职位加载失败，请刷新重试。" type="error" :closable="false" /></template>
    <template #condition><ZZForm v-model="condition" :form-config="conditionFC" inline hidden-submit show-reset @submit="load(true)" @change="load(true)" @reset="reset" /></template>
    <template #grid="{ viewMode }">
      <JobCards v-if="viewMode === 'cards'" :datas="data.datas" :columns="data.columns" :ops="operations" @configureInterviewers="(_: any, row: Row) => configureInterviewers(row)" @modify="(_: any, row: Row) => openEditor(row)" @detail="(_: any, row: Row) => openEditor(row, true)" @publish="(_: any, row: Row) => act('publish', row)" @close="(_: any, row: Row) => act('close', row)" @history="(_: any, row: Row) => history(row)" @delete="(_: any, row: Row) => remove(row)">
        <template #headcount="{ scope }">{{ scope.row.headcount == null ? '若干' : scope.row.headcount }}</template>
        <template #targetType="{ scope }">{{ targetLabels[scope.row.targetType] }}</template>
        <template #firstInterviewMode="{ scope }">{{ scope.row.firstInterviewMode === 'human' ? '人工' : '数字人' }}</template>
        <template #interviewerCount="{ scope }">{{ Number(scope.row.interviewerCount) ? scope.row.interviewerCount + ' 人' : '未配置' }}</template>
        <template #status="{ scope }"><span class="job-status" :class="scope.row.status">{{ statusLabels[scope.row.status] }}</span></template>
        <template #versionNo="{ scope }"><span v-if="Number(scope.row.versionNo)">v{{ scope.row.versionNo }}<small v-if="scope.row.status === 'published' && Number(scope.row.revision) !== Number(scope.row.publishedRevision)" class="job-unpublished">草稿有更新</small></span><span v-else>尚未发布</span></template>
      </JobCards>
      <zz-table v-else :datas="data.datas" :config="tableConfig" :ops="operations" @configureInterviewers="(_: any, row: Row) => configureInterviewers(row)" @modify="(_: any, row: Row) => openEditor(row)" @detail="(_: any, row: Row) => openEditor(row, true)" @publish="(_: any, row: Row) => act('publish', row)" @close="(_: any, row: Row) => act('close', row)" @history="(_: any, row: Row) => history(row)" @delete="(_: any, row: Row) => remove(row)">
        <template #headcount="{ scope }">{{ scope.row.headcount == null ? '若干' : scope.row.headcount }}</template>
        <template #targetType="{ scope }">{{ targetLabels[scope.row.targetType] }}</template>
        <template #firstInterviewMode="{ scope }">{{ scope.row.firstInterviewMode === 'human' ? '人工' : '数字人' }}</template>
        <template #interviewerCount="{ scope }">{{ Number(scope.row.interviewerCount) ? scope.row.interviewerCount + ' 人' : '未配置' }}</template>
        <template #status="{ scope }"><span class="job-status" :class="scope.row.status">{{ statusLabels[scope.row.status] }}</span></template>
        <template #versionNo="{ scope }"><span v-if="Number(scope.row.versionNo)">v{{ scope.row.versionNo }}<small v-if="scope.row.status === 'published' && Number(scope.row.revision) !== Number(scope.row.publishedRevision)" class="job-unpublished">草稿有更新</small></span><span v-else>尚未发布</span></template>
      </zz-table>
    </template>
    <template #pagination><pagination v-model="page" :config="data.pageInfo" @pagination="load()" /></template>
    <template #modal>
      <JobInterviewers v-model="interviewerEditor" :job-id="interviewerJobId" @saved="load()" />
      <el-dialog v-model="editor" :title="viewOnly ? '职位详情' : form.id ? '编辑职位草稿' : '新增职位草稿'" class="hr-content-dialog job-editor" width="min(860px, 96vw)" destroy-on-close :close-on-click-modal="false" fullscreen>
        <p class="job-editor-note" v-if="form.id">{{ statusLabels[form.status] }} · 修订 {{ form.revision }}<span v-if="Number(form.versionNo)"> · 当前发布 v{{ form.versionNo }}</span></p>
        <ZZForm ref="formRef" v-model="form" :form-config="editorFC" :rules="data.ruleConfig" :is-view="viewOnly" hidden-submit label-position="top"><template #location><WorkLocationPicker v-model="form.locationRegions" v-model:location="form.location" :regions="regions" :disabled="viewOnly" /></template><template #btns><span /></template></ZZForm>
        <template #footer><el-button @click="editor = false">{{ viewOnly ? '关闭' : '取消' }}</el-button><zz-button v-if="!viewOnly" :btn="{ buttonId: 'save' }" :handler="save" /></template>
      </el-dialog>
      <el-dialog v-model="historyOpen" :title="selectedJobTitle + ' · 发布版本'" class="hr-content-dialog job-history" fullscreen append-to-body>
        <el-empty v-if="!versions.length" description="尚无发布版本" />
        <template v-else><div class="job-version-list"><button v-for="version in versions" :key="version.id" class="job-version-choice" :class="{ active: version.id === currentVersion?.id }" @click="currentVersion = version">v{{ version.versionNo }}<small>{{ version.publishedAt }} · {{ version.founderName }}</small></button></div>
          <article v-if="currentVersion" class="job-version-content"><h2>{{ currentVersion.snapshot.title }}</h2><p>{{ currentVersion.snapshot.departmentName }} · {{ currentVersion.snapshot.location }} · {{ currentVersion.snapshot.headcount == null ? '若干' : currentVersion.snapshot.headcount + '人' }}</p><h3>岗位职责</h3><p>{{ currentVersion.snapshot.responsibilities }}</p><h3>任职要求</h3><p>{{ currentVersion.snapshot.requirements }}</p><p v-if="currentVersion.snapshot.publicNote">{{ currentVersion.snapshot.publicNote }}</p></article>
        </template>
      </el-dialog>
    </template>
  </zz-page>
</template>
<style scoped>
.job-page-hint{margin:0 0 14px;color:#94a3b8;font-size:13px;line-height:1.7}.job-status.published{color:#16a34a}.job-status.closed{color:#94a3b8}.job-status.draft{color:#d97706}.job-unpublished{display:block;color:#d97706;font-size:11px}.job-editor-note{margin:0 0 18px;color:#64748b}.job-version-list{display:flex;gap:10px;overflow:auto;margin-bottom:24px}.job-version-choice{text-align:left;flex:none;background:white;border:1px solid #e2e8f0;border-radius:8px;padding:12px;cursor:pointer;color:#475569}.job-version-choice.active{background:#eff6ff;border-color:#2563eb;color:#2563eb}.job-version-choice small{display:block;font-size:12px;margin-top:8px}.job-version-content{color:#334155}.job-version-content p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8}.job-version-content h3{font-size:16px;margin-top:24px}:global(.job-editor .el-dialog__body){max-height:65vh;overflow:auto}:global(.job-editor .el-input-number){width:100%}:global(.job-editor .el-dialog__footer){display:flex;justify-content:flex-end;gap:12px}@media(max-width:720px){:global(.job-editor .el-col){max-width:100%;flex-basis:100%}:global(.job-editor .el-dialog__body){max-height:64vh}.job-page-hint{font-size:12px}}
</style>

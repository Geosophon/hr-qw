<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import { ElMessage } from 'element-plus'
import { applySuggestion, groupingPreview, isImage, movePage, newGroup, intakeGroupSelection, type IntakeGroup, type GroupSuggestion } from './offlineImageGroups'
const groups = defineModel<IntakeGroup[]>({ required: true })
const props = defineProps<{ disabled: boolean; jobId: string; jobs?: Row[]; recommendJobs?: boolean; recommendJobIds?: string[] }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const service = useDataService('applicationList'), active = ref(false), error = ref(''), warnings = ref<string[]>([])
const locked = computed(() => props.disabled || active.value)
const dragging = ref<{ groupKey: string; pageKey: string }>()
const dropTarget = ref<{ groupKey: string; index: number }>()
const fileArea = ref<HTMLElement>(), receivingFiles = ref(false)
const canDrag = (group: IntakeGroup) => !locked.value && !group.id
function changeJob(group:IntakeGroup,value:string){group.jobId=value;if(value!=='uncertain')group.recommendJobs=false}
function endDrag() { dragging.value = undefined; dropTarget.value = undefined }
function startDrag(event: DragEvent, group: IntakeGroup, pageKey: string) {
  if (!canDrag(group) || !event.dataTransfer || (event.target as HTMLElement).closest('button,input,select,textarea,.el-select')) { event.preventDefault(); return }
  dragging.value = { groupKey: group.key, pageKey }
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', pageKey)
}
function dragOver(event: DragEvent, group: IntakeGroup, index?: number) {
  if (!dragging.value || !canDrag(group)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  let boundary = group.pages.length
  if (index !== undefined) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    boundary = index + (event.clientX >= rect.left + rect.width / 2 ? 1 : 0)
  }
  dropTarget.value = { groupKey: group.key, index: boundary }
}
function drop(event: DragEvent, group: IntakeGroup) {
  const source = dragging.value, target = dropTarget.value
  if (source && target?.groupKey === group.key && canDrag(group)) {
    event.preventDefault()
    groups.value = movePage(groups.value, source.groupKey, source.pageKey, group.key, target.index)
  }
  endDrag()
}
function leaveGroups(event: DragEvent) {
  if (!(event.relatedTarget instanceof Node) || !(event.currentTarget as HTMLElement).contains(event.relatedTarget)) dropTarget.value = undefined
}
watch(locked, value => { if (value) { endDrag(); receivingFiles.value = false } })
const images = computed(() => groups.value.filter(group => !group.id && group.pages.every(page => isImage(page.file))).flatMap(group => group.pages))
const targets = computed(() => groups.value.filter(group => !group.id && group.kind !== 'unassigned'))
const urls = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined, generation = 0
function releaseUnused() {
  const used = new Set(groups.value.flatMap(group => group.pages.map(page => page.preview)))
  for (const url of urls) if (!used.has(url)) { URL.revokeObjectURL(url); urls.delete(url) }
}
function choose(event: Event) {
  const input = event.target as HTMLInputElement, files = Array.from(input.files || []); input.value = ''
  addFiles(files)
}
function addFiles(files: File[]) {
  if (locked.value || !files.length) return
  if (files.some(file => !/\.(pdf|docx?|png|jpe?g)$/i.test(file.name))) { ElMessage.error('仅支持 PDF、Word、PNG 和 JPG 文件'); return }
  if (files.length + groups.value.reduce((sum, group) => sum + group.pages.length, 0) > 30) { ElMessage.error('每批最多选择30个文件'); return }
  const pages = files.map(file => {
    const preview = isImage(file) ? URL.createObjectURL(file) : undefined
    if (preview) urls.add(preview)
    return { file, key: crypto.randomUUID(), preview }
  })
  const imagePages = pages.filter(page => isImage(page.file))
  const added = imagePages.length ? [newGroup(imagePages, 'images')] : []
  for (const page of pages.filter(page => !isImage(page.file))) added.push(newGroup([page], 'document'))
  groups.value = [...groups.value, ...added]; error.value = ''; warnings.value = []
}
function fileDrag(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault(); event.stopPropagation()
  event.dataTransfer.dropEffect = locked.value ? 'none' : 'copy'
  receivingFiles.value = !locked.value
}
function fileDrop(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault(); event.stopPropagation(); receivingFiles.value = false
  addFiles(Array.from(event.dataTransfer.files))
}
function fileLeave(event: DragEvent) {
  leaveGroups(event)
  if (!(event.relatedTarget instanceof Node) || !fileArea.value?.contains(event.relatedTarget)) receivingFiles.value = false
}
function pasteFiles(event: ClipboardEvent) {
  if (event.defaultPrevented || !fileArea.value?.getClientRects().length) return
  const dialog = fileArea.value.closest('.el-dialog')
  if (event.target instanceof Element && event.target.closest('.el-dialog') !== dialog) return
  const files = Array.from(event.clipboardData?.files || [])
  if (!files.length) return
  event.preventDefault()
  addFiles(files)
}
onMounted(() => document.addEventListener('paste', pasteFiles))
function move(group: IntakeGroup, key: string, targetKey: string) {
  if (!canDrag(group)) return
  const page = group.pages.find(page => page.key === key); if (!page) return
  if (targetKey === group.key || (targetKey === '__unassigned' && group.kind === 'unassigned')) return
  if (targetKey !== '__new' && targetKey !== '__unassigned') {
    groups.value = movePage(groups.value, group.key, key, targetKey)
    return
  }
  const existing = targetKey === '__unassigned' ? groups.value.find(item => item.kind === 'unassigned' && !item.id) : undefined
  const target = existing || newGroup([], targetKey === '__new' ? (isImage(page.file) ? 'images' : 'document') : 'unassigned', targetKey === '__new' ? page.file.name : '待归组')
  groups.value = movePage(existing ? groups.value : [...groups.value, target], group.key, key, target.key)
}
function remove(group: IntakeGroup, key: string) {
  if (locked.value || group.id) return
  groups.value = groups.value.map(item => item.key === group.key ? { ...item, pages: item.pages.filter(page => page.key !== key), reason: undefined } : item).filter(item => item.pages.length)
  releaseUnused()
}
async function request(input: Row) {
  const response = await service.button('offlinePrepare').query({ 'offline.prepare': input })
  const value = dataset(response, 'offline.prepare') as Row; return value?.data ?? value
}
function stop() { generation++; if (timer) clearTimeout(timer); timer = undefined; active.value = false; emit('busy', false) }
async function poll(callId: string, current: number) {
  if (current !== generation) return
  try {
    const result = await request({ action: 'groupStatus', callId })
    if (current !== generation) return
    if (['queued', 'running'].includes(result.state)) { timer = setTimeout(() => poll(callId, current), 2000); return }
    if (result.state !== 'succeeded') throw new Error(result.message || '智能分组未完成，可手工调整分组')
    const suggestion = result.suggestion as GroupSuggestion
    groups.value = applySuggestion(groups.value, suggestion); warnings.value = suggestion.warnings || []
    stop(); ElMessage.success('已生成分组建议，请核对每组图片和页序')
  } catch (cause) { if (current !== generation) return; error.value = cause instanceof Error ? cause.message : '分组状态读取失败，可手工调整或重新发起'; stop() }
}
async function suggest() {
  if (locked.value) return
  if (!props.jobId) { ElMessage.info('请先选择招聘职位'); return }
  if (images.value.length < 2) { ElMessage.info('请选择至少两张图片'); return }
  active.value = true; emit('busy', true); error.value = ''; warnings.value = []; const current = ++generation
  try {
    const files = []
    for (const page of images.value) files.push({ key: page.key, ...await groupingPreview(page.file) })
    if (current !== generation) return
    const result = await request({ action: 'suggestGroups', jobId: props.jobId, requestKey: crypto.randomUUID(), files })
    if (current !== generation) return
    await poll(String(result.callId), current)
  } catch (cause) { if (current !== generation) return; error.value = cause instanceof Error ? cause.message : '智能分组未完成，可手工调整分组'; stop() }
}
onBeforeUnmount(() => { document.removeEventListener('paste', pasteFiles); stop(); for (const url of urls) URL.revokeObjectURL(url); urls.clear() })
</script>
<template>
  <div ref="fileArea" class="file-groups" :class="{ 'receiving-files': receivingFiles }" @dragenter.capture="fileDrag" @dragover.capture="fileDrag" @drop.capture="fileDrop" @dragleave="fileLeave">
    <div class="file-dropzone" :class="{ locked }" :tabindex="locked ? -1 : 0" role="group" aria-label="简历上传区域，支持拖入文件或粘贴文件及截图" :aria-disabled="locked">
      <strong>{{ receivingFiles ? '松开即可添加简历' : '将简历文件拖到这里，或粘贴文件 / 截图' }}</strong>
      <span>支持 PDF、Word、PNG、JPG；在弹窗内按 Ctrl+V / ⌘V 粘贴，添加后核对分组并上传。</span>
      <label class="file-choose">选择简历<input type="file" multiple accept=".pdf,.docx,.doc,.png,.jpg,.jpeg" :disabled="locked" @change="choose" /></label>
    </div>
    <div class="file-tools"><zz-button :btn="{ buttonId: 'offlinePrepare', label: '智能分组（多份简历混合时）' }" :handler="suggest" /><el-button v-if="active" @click="stop">停止等待</el-button></div>
    <p class="file-hint">每次选择的图片默认属于一份简历，PDF/Word默认各为一份。所有文件均可拖动排序、移到其他分组，或使用下拉框合组、单独成组及待归组。纯图片组混有多份简历时可智能分组，再核对归属和页序；每批最多30个文件。图片上传前自动等比例缩放和压缩，最长边2048像素、最多约300万像素、每张不超过2MB；单文件及每份简历文件合计不超过20MB。</p>
    <p v-if="active" role="status">正在生成分组建议，完成后请人工核对…</p>
    <el-alert v-if="error" :title="error" type="warning" :closable="false" />
    <el-alert v-for="warning in warnings" :key="warning" :title="warning" type="warning" :closable="false" />
    <article v-for="(group, groupIndex) in groups" :key="group.key" class="resume-group" :class="{ unassigned: group.kind === 'unassigned', 'drop-group': dropTarget?.groupKey === group.key }" @dragover.stop="dragOver($event, group)" @drop.stop="drop($event, group)">
      <div class="group-title"><strong>{{ group.kind === 'unassigned' ? '待归组' : `简历 ${groupIndex + 1}` }} · {{ group.pages.length }}{{ group.kind === 'document' ? '个文件' : '页' }}</strong><el-input v-if="group.kind !== 'unassigned'" v-model="group.label" :disabled="locked || !!group.id" maxlength="180" aria-label="收录名称" placeholder="默认使用文件名，可修改" /><span v-else>{{ group.label }}</span><el-tag v-if="group.id">{{ group.state }} · 分组已锁定</el-tag></div>
      <div v-if="group.kind!=='unassigned'" class="group-job-settings"><label>应聘职位<el-select :model-value="intakeGroupSelection(group,jobId,recommendJobs,recommendJobIds).jobId" aria-label="分组应聘职位" :disabled="locked||!!group.id" filterable @change="value=>changeJob(group,String(value))"><el-option v-for="job in jobs||[]" :key="job.value" :value="job.value" :label="job.label" :disabled="job.disabled"/></el-select></label><el-checkbox :model-value="intakeGroupSelection(group,jobId,recommendJobs,recommendJobIds).recommendJobs" :disabled="locked||!!group.id||intakeGroupSelection(group,jobId,recommendJobs,recommendJobIds).jobId!=='uncertain'" @update:model-value="value=>group.recommendJobs=!!value">推荐合适职位</el-checkbox><el-select :model-value="intakeGroupSelection(group,jobId,recommendJobs,recommendJobIds).recommendJobIds" multiple :multiple-limit="3" filterable collapse-tags collapse-tags-tooltip aria-label="分组推荐职位" placeholder="请选择职位（最多3个）" :disabled="locked||!!group.id||!intakeGroupSelection(group,jobId,recommendJobs,recommendJobIds).recommendJobs" @update:model-value="value=>group.recommendJobIds=value"><el-option v-for="job in (jobs||[]).filter(job=>job.value!=='uncertain')" :key="job.value" :value="String(job.value)" :label="job.label" :disabled="job.disabled"/></el-select></div>
      <p v-if="group.reason" class="group-reason">{{ group.reason }}</p>
      <div class="group-pages"><div v-for="(page, index) in group.pages" :key="page.key" class="group-page" :class="{ draggable: canDrag(group), dragging: dragging?.pageKey === page.key, 'drop-before': dropTarget?.groupKey === group.key && dropTarget.index === index, 'drop-after': dropTarget?.groupKey === group.key && dropTarget.index === index + 1 && index === group.pages.length - 1 }" :draggable="canDrag(group)" @dragstart.stop="startDrag($event, group, page.key)" @dragend="endDrag" @dragover.stop="dragOver($event, group, index)" @drop.stop="drop($event, group)">
        <button v-if="!group.id" type="button" class="page-remove" :aria-label="`移除 ${page.file.name}`" title="移除简历" :disabled="locked" @click.stop="remove(group,page.key)" @dragstart.stop.prevent>×</button>
        <span v-if="canDrag(group)" class="drag-hint" aria-hidden="true">⠿ 拖动调整</span>
        <el-image v-if="page.preview" :src="page.preview" :preview-src-list="group.pages.map(item => item.preview).filter(Boolean) as string[]" :initial-index="index" fit="contain" preview-teleported /><div v-else class="document-icon">{{ page.file.name.split('.').pop()?.toUpperCase() }}</div>
        <span class="page-name" :title="page.file.name">{{ index + 1 }}. {{ page.file.name }}</span>
        <el-select v-if="!group.id" :model-value="group.kind === 'unassigned' ? '__unassigned' : group.key" :disabled="locked" aria-label="文件所属简历" @change="value => move(group, page.key, String(value))"><el-option v-for="target in targets" :key="target.key" :value="target.key" :label="target.label" /><el-option value="__new" label="单独作为一份简历" /><el-option value="__unassigned" label="待归组" /></el-select>
      </div></div>
    </article>
  </div>
</template>
<style scoped>
.group-job-settings{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin:12px 0}.group-job-settings>label{display:flex;align-items:center;gap:10px;min-width:0}.group-job-settings .el-select{width:260px;max-width:100%}

.file-dropzone{display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px 16px;margin-top:16px;border:2px dashed var(--el-border-color);border-radius:8px;background:var(--el-fill-color-lighter);text-align:center;transition:border-color .15s,background-color .15s}.file-dropzone>strong{font-size:15px;color:var(--el-text-color-primary)}.file-dropzone>span{font-size:13px;color:var(--el-text-color-secondary);line-height:1.7}.file-dropzone:focus-visible,.receiving-files .file-dropzone{outline:2px solid var(--el-color-primary);outline-offset:2px;border-color:var(--el-color-primary);background:var(--el-color-primary-light-9)}.file-dropzone.locked{opacity:.6}.file-tools,.group-title{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.file-tools{margin-top:16px}.file-choose{padding:10px;border:1px dashed var(--el-color-primary);border-radius:6px;color:var(--el-color-primary);font-size:13px}.file-choose input{display:block;max-width:250px;margin-top:6px}.file-hint,.group-reason{font-size:13px;color:var(--el-text-color-secondary);line-height:1.7}.resume-group{padding:14px;margin:12px 0;border:1px solid var(--el-border-color);border-radius:8px}.resume-group.unassigned{border-color:var(--el-color-warning);background:var(--el-color-warning-light-9)}.group-title>.el-input{max-width:280px}.group-pages{display:flex;gap:12px;flex-wrap:wrap;margin-top:12px}.group-page{width:172px;display:flex;flex-direction:column;gap:8px;min-width:0}.group-page>.el-image,.document-icon{height:150px;background:var(--el-fill-color-light);border:1px solid var(--el-border-color-lighter);border-radius:4px}.document-icon{display:grid;place-items:center;color:var(--el-color-primary);font-size:22px}.page-name{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.file-groups>.el-alert{margin:8px 0}@media(max-width:480px){.group-page{width:calc(50% - 6px)}.group-title>.el-input{max-width:none}}
</style>
<style scoped>

.page-remove{position:absolute;top:4px;right:4px;z-index:2;display:grid;place-items:center;width:24px;height:24px;padding:0;border:1px solid var(--el-border-color-lighter);border-radius:50%;background:var(--el-bg-color);color:var(--el-color-danger);font-size:20px;line-height:1;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .15s,color .15s,background-color .15s}
.group-page:hover>.page-remove,.group-page:focus-within>.page-remove{opacity:1;pointer-events:auto}
.page-remove:hover:not(:disabled){color:var(--el-color-danger);background:var(--el-color-danger-light-9);border-color:var(--el-color-danger-light-5)}
.page-remove:focus-visible{outline:2px solid var(--el-color-danger);outline-offset:2px}
.page-remove:disabled{cursor:not-allowed;color:var(--el-text-color-disabled)}
@media(hover:none){.page-remove{opacity:1;pointer-events:auto}}
</style>
<style scoped>

.group-page{position:relative}.group-page.draggable{cursor:grab}.group-page.dragging{opacity:.4}.drag-hint{font-size:12px;color:var(--el-text-color-secondary);user-select:none}.resume-group.drop-group{border-color:var(--el-color-primary);box-shadow:0 0 0 1px var(--el-color-primary);background:var(--el-color-primary-light-9)}.group-page.drop-before::before,.group-page.drop-after::after{content:'';position:absolute;top:0;bottom:0;width:3px;border-radius:2px;background:var(--el-color-primary);pointer-events:none}.group-page.drop-before::before{left:-7px}.group-page.drop-after::after{right:-7px}
</style>

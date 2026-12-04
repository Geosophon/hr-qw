import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { webcrypto } from 'node:crypto'
import { ref, computed, nextTick, watch } from 'vue'
import { parse } from 'vue/compiler-sfc'
import ts from 'typescript'

const source = fs.readFileSync(new URL('../src/views/recruitment/applications/OfflinePanel.vue', import.meta.url), 'utf8')
const script = parse(source).descriptor.scriptSetup.content.replace(/^import .*$/gm, '').replaceAll('import.meta.env.VITE_APP_BUSI_HOST', '""')
const js = ts.transpileModule(script, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const limit = 20 * 1024 * 1024
const groupsSource = fs.readFileSync(new URL('../src/views/recruitment/applications/offlineImageGroups.ts', import.meta.url), 'utf8')
const groupsJs = ts.transpileModule(groupsSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const { OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS, intakeGroupSelection } = await import(`data:text/javascript;base64,${Buffer.from(groupsJs).toString('base64')}`)
assert.equal(OFFLINE_UPLOAD_MAX_BYTES, limit)
function setup({ reject = () => false, duplicate = () => false, normalize = file => file, mobile = false, realWatch = false } = {}) {
  const uploaded = [], normalizedLimits = [], normalizedOptions = [], messages = [], events = [], requests = []
  const service = { button: button => ({ query: async input => {
    requests.push({ button, input })
    const key = Object.keys(input)[0], value = input[key]
    if (button === 'offlineList') return { [key]: { data: [] } }
    if (duplicate(value)) return { [key]: { duplicateContent: true } }
    return { [key]: { id: value.importKey, permit: { path: '/upload', ticket: value.importKey }, pages: value.files?.map(page => ({ key: page.key, permit: { path: '/upload', ticket: page.key } })) } }
  } }) }
  const axios = { isAxiosError: error => error.axios === true, post: async (_, form) => {
    const file = form.file; uploaded.push(file.name)
    if (reject(file)) throw { axios: true, response: { data: { msg: '网络中断，请重试' } } }
    return { data: { code: 200 } }
  } }
  const bindings = {
    mobileModel:()=>ref(true), ref, computed, nextTick, watch: realWatch ? watch : () => {}, onBeforeUnmount: () => {},
    defineModel: () => ref(true), defineProps: () => ({ jobs: [] }), defineEmits: () => name => events.push(name), defineExpose: () => {},
    useDataService: () => service, dataset: (response, key) => response[key], axios,
    ElMessage: Object.fromEntries(['success', 'error', 'info', 'warning'].map(kind => [kind, message => messages.push({ kind, message })])),
    normalizeResumeData: () => ({}), resumeFields: () => ({}), intakeActive: () => false,
    OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS, intakeGroupSelection, crypto: webcrypto,
    FormData: class { append(_, file) { this.file = file } },
    prepareUploadImage: async (file, max, options) => { normalizedLimits.push(max); normalizedOptions.push(options); if (file.corrupt) throw new Error('图片内容损坏'); return normalize(file) },
  }
  const mobileJs=fs.readFileSync(new URL('../../hr-mobile/src/native/logic/views/recruitment/applications/OfflinePanel.state.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replace('export function','function').replaceAll('import.meta.env.VITE_APP_BUSI_HOST','""')
  const body=mobile?`${mobileJs}\nreturn useBusinessState({jobs:[]})`:`${js}\nreturn {files,jobId,source,open,busy,failedUploads,importFiles,recommendJobs,recommendJobIds,intakeJobs}`
  const state = new Function(...Object.keys(bindings), body)(...Object.values(bindings))
  state.jobId.value = 'job'; state.source.value = '现场提交'
  return { ...state, uploaded, normalizedLimits, normalizedOptions, messages, events, requests }
}
const page = (name, size = 1) => ({ key: name, file: { name, size, arrayBuffer: async () => new Uint8Array([1]).buffer } })
const group = (key, pages, kind = 'document') => ({ key, label: key, pages, kind, state: '待收录', message: '' })

test('20MB files and image groups upload; oversized files fail without blocking later files', async () => {
  const app = setup()
  app.files.value = [group('oversized', [page('超限.pdf', limit + 1)]), group('boundary', [page('20M.pdf', limit)]), group('images', [page('第1页.png', limit / 2), page('第2页.png', limit / 2)], 'images')]
  await app.importFiles()
  assert.deepEqual(app.uploaded, ['20M.pdf', '第1页.png', '第2页.png'])
  assert.deepEqual(app.normalizedLimits, [limit, limit, limit, limit])
  assert.deepEqual(app.normalizedOptions, Array(4).fill({ maxDimension: 2048, maxPixels: 3000000, targetBytes: 2 * 1024 * 1024, alwaysCompress: true }))
  assert.equal(app.failedUploads.value[0].failedFileName, '超限.pdf')
  assert.match(app.failedUploads.value[0].message, /20MB/)
  assert.equal(app.open.value, true)
  assert.equal(app.busy.value, false)
  assert.ok(app.messages.some(item => item.kind === 'warning' && item.message.includes('1份简历上传失败')))
})
test('a failed page is identified and retry skips successful resumes and clears stale errors', async () => {
  let failing = true
  const app = setup({ reject: file => failing && file.name === '第2页.png' })
  app.files.value = [group('first', [page('成功.pdf')]), group('images', [page('第1页.png'), page('第2页.png')], 'images')]
  await app.importFiles()
  assert.equal(app.failedUploads.value[0].failedFileName, '第2页.png')
  assert.equal(app.failedUploads.value[0].message, '网络中断，请重试')
  assert.equal(app.open.value, true)
  failing = false
  await app.importFiles()
  assert.equal(app.uploaded.filter(name => name === '成功.pdf').length, 1)
  assert.equal(app.normalizedLimits.length, 3, 'retry reuses prepared images without another lossy encoding')
  assert.equal(app.failedUploads.value.length, 0)
  assert.equal(app.files.value[1].failedFileName, undefined)
  assert.equal(app.open.value, false)
  assert.ok(app.events.includes('submitted'))
})
test('group validation reports all affected filenames and duplicates remain a separate result', async () => {
  const app = setup({ duplicate: value => value.fileName === '重复.pdf' })
  app.files.value = [group('large-group', [page('甲.png', limit / 2), page('乙.png', limit / 2 + 1)], 'images'), group('duplicate', [page('重复.pdf')])]
  await app.importFiles()
  assert.equal(app.failedUploads.value.length, 1)
  assert.equal(app.failedUploads.value[0].failedFileName, undefined)
  assert.match(app.failedUploads.value[0].message, /图片合计不能超过20MB/)
  assert.equal(app.files.value[1].state, '重复已跳过')
  assert.match(source, /role="alert" aria-label="上传失败文件"/)
  assert.ok(source.includes("item.failedFileName||item.pages.map(page=>page.file.name).join('、')"))
})
test('image preprocessing errors preserve the original filename in the failure result', async () => {
  const app = setup(), bad = page('损坏.png'); bad.file.corrupt = true
  app.files.value = [group('broken', [bad], 'images')]
  await app.importFiles()
  assert.equal(app.failedUploads.value[0].failedFileName, '损坏.png')
  assert.equal(app.failedUploads.value[0].message, '图片内容损坏')
  assert.deepEqual(app.uploaded, [])
})
test('upload manifest and hash describe the compressed image instead of the original', async () => {
  const compressed = { name: '压缩后.jpg', size: 1234, arrayBuffer: async () => new Uint8Array([2, 3, 4]).buffer }
  const app = setup({ normalize: () => compressed }), original = page('原图.png', 21 * 1024 * 1024)
  original.sha256 = 'stale-original-hash'
  app.files.value = [group('images', [original], 'images')]
  await app.importFiles()
  const manifest = app.requests.find(request => request.button === 'offlinePrepare').input['offline.prepare'].files[0]
  assert.equal(manifest.fileName, '压缩后.jpg')
  assert.equal(manifest.size, 1234)
  const digest = await webcrypto.subtle.digest('SHA-256', await compressed.arrayBuffer())
  assert.equal(manifest.sha256, Buffer.from(digest).toString('hex'))
  assert.deepEqual(app.uploaded, ['压缩后.jpg'])
  assert.equal(app.files.value[0].pages[0].uploadPrepared, true)
})

test('edited intake titles are submitted separately from original filenames',async()=>{
 const app=setup();const row=group('custom',[page('原始简历.pdf')]);row.label=' 北京招聘会 · 待核对 ';app.files.value=[row]
 await app.importFiles()
 const request=app.requests.find(request=>request.button==='offlinePrepare').input['offline.prepare']
 assert.equal(request.intakeName,'北京招聘会 · 待核对');assert.equal(request.fileName,'原始简历.pdf')
})

test('mobile uploads persist edited titles and fall back to filenames for blank titles',async()=>{
 for(const label of ['自定义收录名称','  ']){
  const app=setup({mobile:true});const row=group('mobile',[page('手机原始简历.pdf')]);row.label=label;app.files.value=[row];await app.importFiles()
  const request=app.requests.find(request=>request.button==='offlinePrepare').input['offline.prepare']
  assert.equal(request.intakeName,label.trim()||'手机原始简历.pdf');assert.equal(request.fileName,'手机原始简历.pdf')
 }
})

for (const mobile of [false,true]) {
 test(`${mobile?'mobile':'PC'} recommendation defaults off and resets when choosing a known job`, async () => {
  const app=setup({mobile,realWatch:true})
  assert.equal(app.recommendJobs.value,false)
  assert.ok(app.intakeJobs.value.some(job=>job.value==='uncertain'&&job.label==='不确定'))
  app.jobId.value='uncertain';await nextTick()
  app.recommendJobs.value=true
  app.jobId.value='job';await nextTick()
  assert.equal(app.recommendJobs.value,false)
  app.jobId.value='uncertain';await nextTick()
  assert.equal(app.recommendJobs.value,false)
 })
 test(`${mobile?'mobile':'PC'} upload retries preserve the original unknown job and recommendation choice`, async () => {
  let failing=true
  const app=setup({mobile,reject:()=>failing})
  app.jobId.value='uncertain';app.recommendJobs.value=true;app.recommendJobIds.value=['1','2']
  app.files.value=[group('recommendation',[page('简历.pdf')])]
  await app.importFiles()
  assert.equal(app.files.value[0].state,'未完成')
  app.jobId.value='job';app.recommendJobs.value=false;app.recommendJobIds.value=['3'];failing=false
  await app.importFiles()
  const prepared=app.requests.filter(request=>request.button==='offlinePrepare')
  assert.equal(prepared.length,2)
  for(const request of prepared){assert.equal(request.input['offline.prepare'].jobId,'uncertain');assert.equal(request.input['offline.prepare'].recommendJobs,true);assert.deepEqual(request.input['offline.prepare'].recommendJobIds,['1','2'])}
 })
 test(`${mobile?'mobile':'PC'} a known job submits recommendation as false`, async () => {
  const app=setup({mobile});app.recommendJobs.value=true
  app.files.value=[group('known-job',[page('指定岗位.pdf')])]
  await app.importFiles()
  assert.equal(app.requests.find(request=>request.button==='offlinePrepare').input['offline.prepare'].recommendJobs,false)
 })
}

for(const mobile of [false,true]){
 test(`${mobile?'mobile':'PC'} groups inherit batch choices and can independently override job and recommendation`,async()=>{
  const app=setup({mobile});app.jobId.value='uncertain';app.recommendJobs.value=true;app.recommendJobIds.value=['1','2']
  app.files.value=[group('inherit',[page('默认.pdf')]),{...group('known',[page('指定.pdf')]),jobId:'job-two',recommendJobs:true},{...group('manual',[page('人工核对.pdf')]),jobId:'uncertain',recommendJobs:false}]
  await app.importFiles()
  const requests=app.requests.filter(row=>row.button==='offlinePrepare').map(row=>row.input['offline.prepare'])
  assert.deepEqual(requests.map(({jobId,recommendJobs})=>({jobId,recommendJobs})),[{jobId:'uncertain',recommendJobs:true},{jobId:'job-two',recommendJobs:false},{jobId:'uncertain',recommendJobs:false}])
 })
 test(`${mobile?'mobile':'PC'} individually selected jobs can be submitted without an outer default`,async()=>{
  const app=setup({mobile});app.jobId.value='';app.files.value=[{...group('individual',[page('独立设置.pdf')]),jobId:'job-two',recommendJobs:false}]
  await app.importFiles()
  assert.equal(app.requests.find(row=>row.button==='offlinePrepare').input['offline.prepare'].jobId,'job-two')
 })
}

for(const mobile of [false,true]){
 test(`${mobile?'mobile':'PC'} recommendation requires candidates and sends each group's own scope`,async()=>{
  const app=setup({mobile});app.jobId.value='uncertain';app.recommendJobs.value=true
  app.files.value=[group('inherit',[page('简历一.pdf')])]
  await app.importFiles();assert.equal(app.requests.length,0);assert.ok(app.messages.some(row=>row.message.includes('1至3个职位')))
  app.recommendJobIds.value=['1','2'];app.files.value.push({...group('override',[page('简历二.pdf')]),recommendJobIds:['3']})
  await app.importFiles()
  assert.deepEqual(app.requests.filter(row=>row.button==='offlinePrepare').map(row=>row.input['offline.prepare'].recommendJobIds),[['1','2'],['3']])
 })
}

for(const mobile of [false,true]){
 test(`${mobile?'mobile':'PC'} at most three recommendation candidates can be submitted`,async()=>{
  const app=setup({mobile});app.jobId.value='uncertain';app.recommendJobs.value=true;app.recommendJobIds.value=['1','2','3','4']
  app.files.value=[group('too-many',[page('简历.pdf')])]
  await app.importFiles();assert.equal(app.requests.length,0);assert.ok(app.messages.some(row=>row.message.includes('1至3个职位')))
  app.recommendJobIds.value=['1','2','3'];await app.importFiles()
  assert.deepEqual(app.requests.find(row=>row.button==='offlinePrepare').input['offline.prepare'].recommendJobIds,['1','2','3'])
 })
}

for(const mobile of [false,true]) test(`${mobile?'mobile':'PC'} mixed document group uploads every file in manifest order`,async()=>{
 const app=setup({mobile})
 app.files.value=[group('mixed',[page('正文.pdf'),page('附件.docx'),page('截图.jpg')])]
 await app.importFiles()
 assert.deepEqual(app.uploaded,['正文.pdf','附件.docx','截图.jpg'])
 const manifest=app.requests.find(r=>r.input['offline.prepare'])?.input['offline.prepare'].files
 assert.deepEqual(manifest.map(p=>p.fileName),app.uploaded)
 assert.equal(app.files.value[0].state,'已收录')
})

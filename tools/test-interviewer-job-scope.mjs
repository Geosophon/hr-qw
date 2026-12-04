import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'
import { reactive, ref, effectScope, nextTick } from 'vue'
const require = createRequire(import.meta.url)
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
function load(source, resolve, args) {
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  return new Function('require', 'exports', ...Object.keys(args), code)(resolve, {}, ...Object.values(args))
}
const flush = async () => { await nextTick(); await new Promise(resolve => setImmediate(resolve)) }
function editor(client) {
  const calls = [], events = [], messages = [], open = ref(false), props = reactive({ jobId: '9007199254740993' })
  let rejectSave = false, defer
  const service = { button: button => ({ query: async input => {
    calls.push({ button, input })
    const id = input['job.interviewers'].id
    const result = { 'job.interviewers': { data: { id, title: '合成职位', interviewerRevision: 7, interviewerIds: ['31'], options: [] } } }
    return defer ? defer(result) : result
  }, exec: async input => { calls.push({ button, input }); if (rejectSave) throw Error('配置已被修改，请重新打开') } }) }
  const resolve = name => name === 'vue' ? require('vue') : name === '@skzz/libs-base' ? { dataset: (result, key) => result[key], useDataService: () => service } : name === '../services/client' ? { useDataService: () => service } : name === 'element-plus' ? { ElMessage: { success: text => messages.push(text), error: text => messages.push(text) } } : name === 'vant' ? { showSuccessToast: text => messages.push(text), showFailToast: text => messages.push(text) } : {}
  const source = read(client === 'pc' ? '../src/views/recruitment/jobs/JobInterviewers.vue' : '../../hr-mobile/src/native/features/JobInterviewers.vue')
  const scope = effectScope()
  const vm = scope.run(() => reactive(load(source + '\nreturn {form,busy,error,save,open}', resolve, { defineModel: () => open, defineProps: () => props, defineEmits: () => event => events.push(event) })))
  return { vm, props, calls, events, messages, reject: () => { rejectSave = true }, defer: fn => { defer = fn }, stop: () => scope.stop() }
}
for (const client of ['pc', 'mobile']) {
  test(`${client}: opening and cancelling does not write; save sends independent scope revision only`, async () => {
    const state = editor(client)
    try {
      state.vm.open = true; await flush()
      assert.equal(state.vm.form.id, '9007199254740993')
      state.vm.open = false; await flush()
      assert.equal(state.calls.length, 1)
      state.vm.open = true; await flush()
      state.vm.form.interviewerIds = ['32', '33']; await state.vm.save()
      assert.deepEqual(state.calls.at(-1), { button: 'configureInterviewers', input: { 'job.saveInterviewers': { id: '9007199254740993', expectedInterviewerRevision: 7, interviewerIds: ['32', '33'] } } })
      assert.equal(state.vm.open, false); assert.deepEqual(state.events, ['saved'])
      assert.ok(state.calls.every(call => !call.input['job.save'] && !call.input['job.publish'] && !call.input['job.close']))
    } finally { state.stop() }
  })
  test(`${client}: revision conflict keeps unsaved selection visible and does not report success`, async () => {
    const state = editor(client)
    try {
      state.vm.open = true; await flush(); state.vm.form.interviewerIds = []
      state.reject(); await state.vm.save()
      assert.equal(state.vm.open, true); assert.equal(state.vm.busy, false)
      assert.deepEqual(state.vm.form.interviewerIds, []); assert.deepEqual(state.events, [])
      assert.match(state.messages.at(-1), /已被修改/)
    } finally { state.stop() }
  })
  test(`${client}: late read cannot replace a different job's configuration`, async () => {
    const state = editor(client), releases = []
    try {
      state.defer(result => new Promise(resolve => releases.push(() => resolve(result))))
      state.vm.open = true; await flush(); state.props.jobId = '200'; await flush()
      releases[1](); await flush(); releases[0](); await flush()
      assert.equal(state.vm.form.id, '200'); assert.equal(state.vm.busy, false)
    } finally { state.stop() }
  })
  test(`${client}: batch by category selects only current jobs and never inherits future jobs`, () => {
    const model = ref(['99']), props = reactive({ options: [{ value: '10', label: 'Java', categoryId: '1' }, { value: '11', label: '算法', categoryId: '2' }, { value: '12', label: '已删除', categoryId: '1', archived: true }] })
    const source = read(client === 'pc' ? '../src/views/interviewers/InterviewJobs.vue' : '../../hr-mobile/src/native/features/InterviewJobs.vue')
    const vm = reactive(load(source + `\nreturn {category,add:${client === 'pc' ? 'selectVisible' : 'addVisible'}}`, name => name === 'vue' ? require('vue') : name === 'element-plus' ? { ElMessage: { warning() {} } } : name === 'vant' ? { showToast() {} } : {}, { defineModel: () => model, defineProps: () => props }))
    vm.category = '1'; vm.add(); assert.deepEqual(model.value, ['99', '10'])
    props.options.push({ value: '13', label: '新职位', categoryId: '1' })
    assert.deepEqual(model.value, ['99', '10'])
    vm.add(); assert.deepEqual(model.value, ['99', '10', '13'])
  })
}

import { onBeforeUnmount, ref } from 'vue'
import { dataset, type Row } from '@skzz/libs-base'

export const evolutionStates: Record<string, string> = {
  collecting: '搜集案例中', analysing: '分析原因中', validating: '历史回测中', publishing: '发布中',
  waiting_window: '等待夜间执行', completed: '已发布', insufficient: '等待更多案例', report_only: '复盘完成',
  budget_exhausted: '调用预算不足', validation_failed: '回测未通过', needs_review: '调用结果待核查',
  conflict: '资料或配置已变化', failed: '执行异常'
}

export function useScreeningEvolution(agent: () => Row, service: any) {
  const detail = ref<Row>({}), form = ref<Row>({}), runs = ref<Row>({ datas: [] })
  const selected = ref<Row>(), error = ref(''), busy = ref(false), page = ref(1), poolPage = ref(1)
  let disposed = false, timer: ReturnType<typeof setTimeout> | undefined, sequence = 0
  async function request(action: string, input: Row) {
    const key = `agent.${action}`
    const res = await service.button(action).query({ [key]: { id: agent().id, ...input } })
    const value = dataset(res, key) as Row
    return value?.data ?? value
  }
  async function load(resetForm = false) {
    const current = ++sequence
    try {
      const value = await request('evolutionDetail', {})
      const history = value.schemaReady ? await request('evolutionRuns', { page: page.value }) : { datas: [] }
      if (disposed || current !== sequence) return
      detail.value = value
      if (resetForm || !Object.keys(form.value).length) form.value = { ...value.config }
      runs.value = history
      error.value = ''
    } catch (e) {
      if (!disposed && current === sequence) error.value = e instanceof Error ? e.message : '复盘信息读取失败'
    } finally {
      if (!disposed && current === sequence) {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => load(), 10000)
      }
    }
  }
  async function operate(action: string, input: Row) {
    if (busy.value) return false
    busy.value = true
    error.value = ''
    try {
      await request(action, input)
      await load(action === 'evolutionSave')
      return true
    } catch (e) {
      error.value = e instanceof Error ? e.message : '操作未完成'
      return false
    } finally { busy.value = false }
  }
  const save = () => operate('evolutionSave', { expectedRevision: detail.value.revision, config: form.value })
  const trigger = () => operate('evolutionTrigger', { expectedRevision: detail.value.revision, requestKey: crypto.randomUUID() })
  async function show(run: Row, nextPage = 1) {
    busy.value = true
    try {
      selected.value = await request('evolutionRunDetail', { runId: run.id, page: nextPage })
      poolPage.value = nextPage
      error.value = ''
    } catch (e) { error.value = e instanceof Error ? e.message : '复盘详情读取失败' }
    finally { busy.value = false }
  }
  async function restore(targetVersionId: string, reason: string) {
    // Fetch the current revision before submitting the explicit restore operation.
    const key = 'agent.detail'
    const res = await service.button('detail').query({ [key]: { id: agent().id } })
    const value = dataset(res, key) as Row
    return operate('evolutionRestore', { expectedRevision: (value?.data ?? value).revision,
      targetVersionId, reason, requestKey: crypto.randomUUID() })
  }
  function time(value: unknown) {
    return value ? new Date(String(value)).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '待安排'
  }
  onBeforeUnmount(() => { disposed = true; sequence++; if (timer) clearTimeout(timer) })
  return { detail, form, runs, selected, error, busy, page, poolPage, load, save, trigger, show, restore, time }
}

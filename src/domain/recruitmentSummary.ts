import axios from 'axios'
import { computed, onBeforeUnmount, reactive } from 'vue'
import { dataset, useMenuStore, useSessionStore } from '@skzz/libs-base'
import { useDataService } from '@skzz/libs-base'
import { getBusinessBaseUrl } from '@/service'

type Sort = { field: string; direction: 'asc' | 'desc' }
type Input = Record<string, string | string[] | Sort[] | undefined>
type Row = Record<string, string | number | null>
type Option = { value: string; label: string }
export type Column = { field: string; title: string; width: number; group?: string }
type Config = { columns: Column[]; filters: { field: string; title: string; kind: 'select' | 'search' | 'dates'; options?: Option[] }[]; sortOptions: Option[] }
type Page = { rows: Row[]; total: number; page: number; pageSize: number; config?: Config }

const menu = 'recruitmentSummary'
const list = menu + '.list'
const filename = '招聘信息汇总表.xlsx'
const workbookMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai', hour12: false })

export function reportValue(row: Row, column: Column) {
  const value = row[column.field]
  if (value == null || value === '') return '—'
  if (column.field !== 'interviewTime') return value
  const time = new Date(String(value))
  return Number.isFinite(time.getTime()) ? dateFormat.format(time) : value
}

async function message(error: unknown, fallback: string): Promise<string> {
  if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
    try {
      const payload = JSON.parse(await error.response.data.text())
      if (typeof payload.msg === 'string' && payload.msg) return payload.msg
    } catch { /* Non-JSON transport errors use the operation message. */ }
  }
  return error instanceof Error && !axios.isAxiosError(error) ? error.message : fallback
}

export function useRecruitmentSummary() {
  const menus = useMenuStore()
  const session = useSessionStore()
  const service = useDataService(menu)
  const state = reactive({
    input: {} as Input, sorts: [] as Sort[], applied: { sorts: [] } as Input, config: null as Config | null,
    rows: [] as Row[], total: 0, page: 1, pageSize: 20,
    busy: false, exporting: false, loaded: false, issue: '', exportIssue: '',
  })
  const canExport = computed(() => !!menus.buttons?.[menu]?.some(button => button.buttonId === 'export' && !button.isHiddenButton))
  const payload = () => ({
    ...Object.fromEntries(Object.entries(state.input).filter(([, value]) =>
      Array.isArray(value) ? value.some(Boolean) : value !== '' && value != null)),
    sorts: state.sorts.map(sort => ({ ...sort })),
  })
  let revision = 0
  const exportRequest = new AbortController()
  onBeforeUnmount(() => { revision++; exportRequest.abort() })

  async function load(page = 1, pageSize = state.pageSize, input: Input = payload(), options = false) {
    const version = ++revision
    state.busy = true
    state.issue = ''
    try {
      const response = await service.button('search').query({ [list]: { ...input, page, pageSize, requireConfig: !state.config || options } }, { showLoading: { show: false } })
      if (version !== revision) return
      const item = dataset(response, list) as unknown as { data?: Page } & Page
      const result = item?.data ?? item
      if (!result || !Array.isArray(result.rows)) throw new Error('报表查询结果无法读取')
      if (result.config) state.config = result.config
      state.rows = result.rows
      state.total = Number(result.total)
      state.page = result.page
      state.pageSize = result.pageSize
      state.applied = input
      state.loaded = true
    } catch (error) {
      if (version === revision) state.issue = await message(error, '报表查询失败，请重试')
    } finally {
      if (version === revision) state.busy = false
    }
  }

  const search = () => load()
  function reset() {
    state.input = {}
    state.sorts = []
    return search()
  }

  const changeSorts = () => load(1, state.pageSize, { ...state.applied, sorts: state.sorts.map(sort => ({ ...sort })) })
  const dirty = computed(() => JSON.stringify(payload()) !== JSON.stringify(state.applied))
  const changePage = (page: number) => load(page, state.pageSize, state.applied)
  const changeSize = (size: number) => load(1, size, state.applied)
  const refresh = () => load(state.page, state.pageSize, state.applied, true)

  async function exportWorkbook() {
    if (!canExport.value || state.busy || state.exporting || !state.loaded || dirty.value) return
    state.exporting = true
    state.exportIssue = ''
    try {
      const response = await axios.post<Blob>(getBusinessBaseUrl().replace(/\/$/, '') + '/recruitment-report/export', state.applied, {
        headers: { sessionId: session.getSessionId || '' }, responseType: 'blob',
        timeout: Math.max(Number(import.meta.env.VITE_APP_REQUEST_TIMEOUT || 30000), 60000),
        signal: exportRequest.signal,
      })
      if (!response.data.type.startsWith(workbookMime)) {
        let reason = 'Excel 导出失败，请重试'
        try { reason = JSON.parse(await response.data.text()).msg || reason } catch { /* Binary errors use the operation message. */ }
        throw new Error(reason)
      }
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000) }
    } catch (error) {
      if (!exportRequest.signal.aborted) state.exportIssue = await message(error, 'Excel 导出失败，请重试')
    } finally {
      state.exporting = false
    }
  }

  return { state, canExport, dirty, search, reset, changeSorts, changePage, changeSize, refresh, exportWorkbook }
}

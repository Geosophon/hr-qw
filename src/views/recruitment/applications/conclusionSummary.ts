import type { Row } from '@skzz/libs-base'

export type ConclusionLink = { target: string; text: string }
const screeningStates: Record<string, string> = {pending:'等待初筛',running:'初筛进行中',retry_wait:'等待重试',succeeded:'初筛已完成，待人工复核',needs_review:'报告需核验',failed:'初筛未完成',blocked:'初筛待配置',unknown:'初筛结果待核查',cancelled:'初筛已取消'}
const recommendations: Record<string, string> = {recommend_pass:'建议通过',recommend_review:'建议人工核验',insufficient:'信息不足'}
const decisions: Record<string, string> = {pass:'审核通过',reject:'审核未通过',review:'继续核验'}
const interviewStates: Record<string, string> = {confirmed:'已预约',completed:'已完成',cancelled:'已取消',replaced:'已改期',proposed:'待确认',expired:'已过期',no_show:'未参加'}

/** Use stored conclusions only; keep each link to one short sentence. */
function sentence(value: unknown) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim().split(/[。！？!?]/u)[0]
  return text.length > 90 ? text.slice(0, 90) + '…' : text
}
function line(label: string, status: string, content?: unknown) {
  const summary = sentence(content)
  return `${label}：${status}${summary ? '；' + summary : ''}。`
}
// Snowflake IDs retain creation order even when display timestamps have equal precision.
function jobForRecord(detail: Row, id: unknown) {
  const nextChange = (detail.events || []).find((event: Row) => event.eventType === 'recommended_job_selected' && /^\d+$/.test(String(id)) && /^\d+$/.test(String(event.id)) && BigInt(event.id) > BigInt(String(id)))
  return nextChange ? nextChange.payload?.previousJobTitle || nextChange.payload?.previousJobSnapshot?.title : detail.snapshot?.job?.title
}
export function conclusionSummary(detail: Row): ConclusionLink[] {
  const links: ConclusionLink[] = []
  // Executions are newest first; do not reuse an older successful report.
  const latest = (detail.ai as Row[] | undefined)?.find(record => record.kind === 'screen')
  const report = latest?.report
  const usable = latest && ['succeeded', 'needs_review'].includes(latest.state)
  const status = usable && report?.recommendation ? recommendations[report.recommendation] || report.recommendation : screeningStates[latest?.state] || '尚无初筛结论'
  links.push({target: latest ? `screen-${latest.id}` : 'screening', text: line('智能体初筛', status, usable ? report?.summary : undefined)})

  // Review events are oldest first. A new screening or job selection starts a new review cycle.
  let review: Row | undefined
  for (const event of (detail.events || []) as Row[]) {
    if (['screen_requested', 'recommended_job_selected'].includes(event.eventType)) review = undefined
    if (event.eventType === 'human_screen') review = event
  }
  if (review) links.push({target:`screen-review-${review.id}`,text:line('初筛人工复核',decisions[review.payload?.decision] || '已复核',review.reason)})

  for (const record of (detail.interviewRecords || []) as Row[]) {
    const official = !!record.resultId || record.legacyEvaluation === true
    const status = official ? record.conclusionLabel || '已提交面试结果' : `暂无正式结论（${interviewStates[record.state] || '待评价'}）`
    const job = jobForRecord(detail, record.id)
    const mode = record.mode === 'digital' ? '数字人' : record.employeeName || '人工'
    links.push({target:`interview-${record.id}`,text:line(`${job ? job + ' · ' : ''}${record.roundLabel || `第${record.roundNo}轮面试`} · ${mode}`,status,official ? record.content : undefined)})
  }
  if (!detail.interviewRecords?.length) links.push({target:'interviews',text:'面试：暂无面试记录。'})
  return links
}

export function scrollToConclusion(root: HTMLElement | undefined, target: string) {
  const element = Array.from(root?.querySelectorAll<HTMLElement>('[data-conclusion-target]') || [])
    .find(element => element.dataset.conclusionTarget === target)
  if (!element) return
  // Reveal collapsed report content before scrolling, without changing the router hash.
  if (element.tagName === 'DETAILS') (element as HTMLDetailsElement).open = true
  element.querySelectorAll<HTMLDetailsElement>('details.conclusion-details').forEach(details => { details.open = true })
  element.focus({preventScroll:true})
  element.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',block:'start'})
}

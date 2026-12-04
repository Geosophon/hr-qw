export function interviewTimestamp(value: unknown): number {
  if (value == null || value === '') return NaN
  const raw = String(value).replace(' ', 'T')
  return value instanceof Date ? value.getTime() : new Date(typeof value === 'number' ? value : /[zZ]|[+-]\d\d:\d\d$/.test(raw) ? raw : raw + 'Z').getTime()
}

/** Display interview dates and weekdays in Beijing time, including UTC timestamps without a zone. */
export function interviewTime(value: unknown): string {
  if (value == null || value === '') return '—'
  const timestamp = interviewTimestamp(value)
  if (!Number.isFinite(timestamp)) return String(value)
  const local = new Date(timestamp + 8 * 60 * 60 * 1000)
  return `${local.toISOString().slice(0, 10)} 周${'日一二三四五六'[local.getUTCDay()]} ${local.getUTCHours() < 12 ? '上午' : '下午'} ${local.toISOString().slice(11, 16)}`
}

import type { Row } from '@skzz/libs-base'

export type ScoreAdjustment = { enabled: boolean; score: number | undefined; reason: string }
export function emptyAdjustment(): ScoreAdjustment { return { enabled: false, score: undefined, reason: '' } }
export function adjustmentError(form: ScoreAdjustment, current: unknown): string | undefined {
  if (!form.enabled) return
  const score = form.score
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100 || Math.abs(score * 10 - Math.round(score * 10)) > 1e-8)
    return '评分须为0–100分，最多1位小数'
  if (current != null && score === Number(current)) return '调整后的分数与当前得分相同'
  if (!form.reason.trim()) return '请填写改分理由'
  if (form.reason.trim().length > 2000) return '改分理由最多2000字'
}
export function adjustmentInput(form: ScoreAdjustment): Row {
  return form.enabled ? { score: form.score, scoreReason: form.reason.trim() } : {}
}

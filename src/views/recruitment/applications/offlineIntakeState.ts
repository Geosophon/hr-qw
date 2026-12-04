type IntakeRow = Record<string, any>
export const intakeLabels: Record<string, string> = { uploaded: '已收录，待解析', pending: '解析排队中', running: '解析中', recommending: '推荐职位中', needs_review: '待核对资料', blocked: '解析待配置', failed: '解析失败', needs_manual: '需人工核对', unknown: '结果待核查', cancelled: '解析已取消', ready: '已确认资料', claimed: '已认领', closed: '已关闭' }
export function intakeState(row: IntakeRow): string {
  return row.processingState || (row.state === 'awaiting_file' ? 'uploading' : row.state === 'awaiting_review' ? ((row.parse?.state||row.parseState)==='running'&&(row.parse?.phase||row.parsePhase)==='recommending'?'recommending':row.parse?.state || row.parseState || 'uploaded') : row.state)
}
export function intakeActive(row: IntakeRow): boolean { return ['uploaded', 'pending', 'running', 'recommending'].includes(intakeState(row)) }
export function intakeActions(row: IntakeRow): string[] {
  const applicationEnded = row.applicationArchived === true || ['withdrawn', 'closed', 'hired', 'not_hired'].includes(row.applicationState) || row.processingLabel === '招聘已结束'
  // Unconfirmed intakes already support offline.delete; older servers omit it from actions.
  const canDeleteUnconfirmed = row.state === 'awaiting_review' && !row.applicationRecordId && !['pending', 'running', 'recommending'].includes(intakeState(row))
  if (Array.isArray(row.actions)) {
    const actions = applicationEnded ? row.actions.filter(action => action !== 'withdraw') : row.actions
    return canDeleteUnconfirmed && !actions.includes('delete') ? [...actions, 'delete'] : actions
  }
  const state = intakeState(row), actions = ['detail']
  if (row.state === 'awaiting_review') {
    if (state === 'uploaded') actions.push('parse')
    if (state === 'needs_review') actions.push('review')
    if (['blocked', 'failed', 'needs_manual'].includes(state)) actions.push('retry', 'review')
    if (state === 'unknown') actions.push('resolve')
  }
  if (row.state === 'ready') {
    if (row.claimedBy == null && row.screeningPassed === true && row.applicationArchived !== true && row.applicationState && !['screening_pending', 'screening_manual', 'withdrawn', 'closed', 'hired', 'not_hired'].includes(row.applicationState)) actions.push('code')
  }
  if (['ready', 'claimed'].includes(row.state) && row.applicationRecordId && !applicationEnded && row.interviewArranged === false && row.acceptedOffer !== true) actions.push('withdraw')
  if (canDeleteUnconfirmed) actions.push('delete')
  if (row.state === 'awaiting_review' && row.applicationRecordId && row.withdrawnForReview === true && row.applicationState === 'resume_manual' && row.interviewArranged === false && row.acceptedOffer !== true) actions.push('delete')
  return actions
}

export function canGenerateBindingCode(row: IntakeRow): boolean {
  return !!row.offlineResumeId && intakeActions({ state: row.offlineState, claimedBy: row.offlineClaimedBy, screeningPassed: row.screeningPassed, applicationState: row.state }).includes('code')
}

/** Intake titles identify documents independently of the verified candidate name. */
export function intakeDisplayName(row: IntakeRow): string {
  return String(row.intakeName || row.fileName || (row.name !== '待核对线下简历' ? row.name : '') || '未命名收录')
}

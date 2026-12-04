const automaticStates = ['screening_pending', 'screening_manual', 'closed']
const recommendationStates = [...automaticStates,
  'waiting_first', 'first_manual_pending', 'waiting_second', 'waiting_interview',
  'interview_confirming', 'interview_scheduled', 'interview_active', 'interview_evaluation',
  'first_scheduled', 'first_active', 'first_evaluation', 'first_review', 'second_scheduled', 'second_evaluation']
export function canRecommendJobs(state: unknown, screenState?: unknown, records?: ReadonlyArray<{ kind?: unknown; state?: unknown }>, latestConclusion?: unknown): boolean {
  const latest = screenState ?? records?.find(record => record.kind === 'screen')?.state
  return (recommendationStates.includes(String(state)) || state === 'decision_pending' && latestConclusion === 'reserve')
    && !['pending', 'running', 'retry_wait', 'unknown'].includes(String(latest))
}
export function canAutomaticallySelectJob(state: unknown): boolean {
  return automaticStates.includes(String(state))
}

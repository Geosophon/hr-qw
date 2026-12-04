/** Split the manual screening stage using the latest task returned by the list. */
export function screeningStageLabel(state: unknown, screenState: unknown, records?: ReadonlyArray<{ kind?: unknown; state?: unknown }>): string | undefined {
  if (state !== 'screening_manual') return undefined
  const latest = screenState ?? records?.find(record => record.kind === 'screen')?.state
  return ['pending', 'running', 'retry_wait'].includes(String(latest)) ? '初筛中' : '待初筛复核'
}

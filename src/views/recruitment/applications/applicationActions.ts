// Keep configured button definitions and permissions; only prioritize their display order.
const priority = ['detail', 'screen', 'audit', 'arrangeInterview', 'createOffer', 'interests', 'recommend', 'close']
export function orderApplicationActions<T extends { btn?: { buttonId?: unknown } }>(entries: readonly T[] = []): T[] {
  const rank = (entry: T) => {
    const index = priority.indexOf(String(entry.btn?.buttonId))
    return index < 0 ? priority.length : index
  }
  return [...entries].sort((left, right) => rank(left) - rank(right))
}

/** Measure visible actions without tying the result to the current column width. */
export function actionColumnWidth(cells: Iterable<Element>): number | undefined {
  let widest = 0
  let found = false
  for (const cell of cells) {
    const content = cell.querySelector<HTMLElement>('.btns,.offline-row-actions,.appointment-actions,.task-row-actions,.cell,.vxe-cell--wrapper')
    if (!content) continue
    const buttons = Array.from(content.querySelectorAll<HTMLElement>('.el-button')).filter(button => button.getClientRects().length && getComputedStyle(button).display !== 'none')
    if (!buttons.length) continue
    found = true
    const gap = parseFloat(getComputedStyle(content).columnGap) || 4
    widest = Math.max(widest, buttons.reduce((sum, button) => sum + button.getBoundingClientRect().width, 0) + Math.max(0, buttons.length - 1) * gap)
  }
  return found ? Math.max(80, Math.ceil(widest + 28)) : undefined
}

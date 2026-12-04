export type DailyTime = { start: string; end: string }
export type WeeklyWindow = DailyTime & { weekday: number }
export type WeekdaySelection = { weekdays: number[]; times: DailyTime[] }

// Days with the same daily schedule share one row, including nonconsecutive days.
export function groupWeeklyWindows(windows: WeeklyWindow[]): WeekdaySelection[] {
  const schedules = new Map<number, DailyTime[]>()
  for (const window of windows) {
    const times = schedules.get(window.weekday) || []
    times.push({ start: window.start, end: window.end })
    schedules.set(window.weekday, times)
  }
  const groups = new Map<string, WeekdaySelection>()
  for (let day = 1; day <= 7; day++) {
    const times = schedules.get(day)?.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
    if (!times?.length) continue
    const signature = JSON.stringify(times)
    const group = groups.get(signature)
    if (group) group.weekdays.push(day)
    else groups.set(signature, { weekdays: [day], times })
  }
  return [...groups.values()]
}

export function expandWeeklyWindows(groups: WeekdaySelection[]): WeeklyWindow[] {
  return groups.flatMap(group => [...new Set(group.weekdays)].sort((a, b) => a - b)
    .flatMap(weekday => group.times.map(time => ({ weekday, ...time }))))
}

export function weeklyWindowError(windows: WeeklyWindow[]): string {
  if (windows.length > 28) return '每周最多设置 28 个时间段，请减少所选星期或每天的时段数量。'
  if (windows.some(window => !window.start || !window.end || window.end <= window.start)) {
    return '结束时间需晚于开始时间；跨夜请拆成两天填写。'
  }
  const sorted = [...windows].sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start))
  if (sorted.some((window, index) => index > 0 && sorted[index - 1]!.weekday === window.weekday && sorted[index - 1]!.end > window.start)) {
    return '同一天的时间段不能重叠，请检查时段及各行所选的星期。'
  }
  return ''
}

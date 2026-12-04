const minute = 60_000
const day = 24 * 60 * minute

export function minuteDate(value = Date.now()) {
  return new Date(Math.floor(value / minute) * minute)
}

export type InterviewerAvailability = {
  windows?: {weekday: number; start: string; end: string}[]
  exceptions?: {date: string; start: string; end: string; available: boolean}[]
}
type ManualRow = {start: Date | null; duration?: number | null}
type Interval = {start: number; end: number}
const offset = 8 * 60 * minute, halfDay = day / 2
function mergeIntervals(ranges: Interval[]): Interval[] {
  const result: Interval[] = []
  for (const range of ranges.filter(range => range.end > range.start).sort((a,b) => a.start-b.start)) {
    const last = result[result.length-1]
    if (last && range.start <= last.end) last.end = Math.max(last.end,range.end)
    else result.push({...range})
  }
  return result
}
function subtractIntervals(ranges: Interval[], blocked: Interval[]): Interval[] {
  let result = mergeIntervals(ranges)
  for (const block of mergeIntervals(blocked)) result = result.flatMap(range => {
    if (range.start >= block.end || range.end <= block.start) return [range]
    return [{start:range.start,end:Math.min(range.end,block.start)},{start:Math.max(range.start,block.end),end:range.end}].filter(item => item.end > item.start)
  })
  return result
}
function clockMinute(clock: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(clock)) return NaN
  return Number(clock.slice(0,2))*60+Number(clock.slice(3))
}
/** Only automatic defaults use these settings; submitted manual edits remain unrestricted. */
export function nextManualStart(rows: ManualRow[], fallback = new Date(), availability?: InterviewerAvailability | null, value?: number | null): Date | null {
  const minutes = interviewDuration(value)
  const filled = rows.filter(row => row.start && Number.isFinite(row.start.getTime()))
  const last = filled[filled.length-1]?.start
  const lower = last ? (Math.floor((last.getTime()+offset)/halfDay)+1)*halfDay-offset : minuteDate(Number.isFinite(fallback.getTime()) ? fallback.getTime() : Date.now()).getTime()
  if (!availability) return null
  const end = lower+30*day, occupied = filled.map(row => ({start:row.start!.getTime(),end:row.start!.getTime()+(row.duration??minutes)*minute}))
  const used = new Set(filled.map(row => Math.floor((row.start!.getTime()+offset)/halfDay)))
  const available: Interval[] = [], blocked: Interval[] = [...occupied]
  // Include the whole potential interview so defaults cannot overrun a configured window.
  for (let midnight = Math.floor((lower+offset)/day)*day-offset; midnight < end+minutes*minute; midnight += day) {
    const local = new Date(midnight+offset), date = local.toISOString().slice(0,10), weekday = local.getUTCDay()||7
    const interval = (row: {start:string;end:string}) => ({start:midnight+clockMinute(row.start)*minute,end:midnight+clockMinute(row.end)*minute})
    for (const window of availability.windows??[]) if (Number(window.weekday)===weekday) available.push(interval(window))
    for (const special of availability.exceptions??[]) if (special.date===date) (special.available?available:blocked).push(interval(special))
  }
  const free = subtractIntervals(available,blocked)
  for (let period = Math.floor((lower+offset)/halfDay); period*halfDay-offset < end; period++) {
    if (used.has(period)) continue
    const begin = Math.max(lower,period*halfDay-offset), finish = Math.min(end,(period+1)*halfDay-offset)
    const preferred = period*halfDay-offset+(period%2===0?9:2)*60*minute
    const candidates = free.map(range => ({start:Math.max(begin,range.start),end:range.end})).filter(range => range.start < finish && range.start+minutes*minute <= range.end)
    const preferredRange = candidates.find(range => preferred >= range.start && preferred < finish && preferred+minutes*minute <= range.end)
    if (preferredRange) return new Date(preferred)
    if (candidates.length) return new Date(candidates[0].start)
  }
  return null
}

export function interviewDuration(value?: number | null) {
  const duration = value ?? 30
  if (!Number.isInteger(duration) || duration < 1 || duration > 30 * 24 * 60)
    throw new Error('面试时长须为1至43200之间的整数分钟')
  return duration
}

/** Seed up to three configured half-days, leaving unconfigured schedules for manual entry. */
export function initialManualStarts(from: Date | null | undefined, value?: number | null, availability?: InterviewerAvailability | null): Date[] {
  if (!from || !Number.isFinite(from.getTime())) throw new Error('请选择有效的手动时段开始时间')
  const minutes = interviewDuration(value), rows: ManualRow[] = []
  while (rows.length < 3) {
    const start = nextManualStart(rows,from,availability,minutes)
    if (!start) break
    rows.push({start,duration:minutes})
  }
  return rows.map(row => row.start!)
}

/** Preserve the chosen range, including historical interviews entered later. */
export function schedulingRange(range: [Date, Date] | null | undefined) {
  const start = range?.[0]?.getTime()
  const end = range?.[1]?.getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('请选择完整的时间范围')
  const from = minuteDate(start!).getTime(), to = minuteDate(end!).getTime()
  if (to <= from) throw new Error('结束时间须晚于开始时间')
  if (to - from > 30 * day) throw new Error('候选时间范围不能超过30天')
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() }
}

export function canSendHistoricalRange(range: [Date, Date] | null | undefined, duration?: number | null, now = Date.now()) {
  try {
    const {from, to} = schedulingRange(range)
    return Date.parse(to) <= now && Date.parse(to) - Date.parse(from) >= interviewDuration(duration) * minute
  } catch {
    return false
  }
}

export function manualSelections(rows: {start: Date | null}[], value?: number | null) {
  const durationMinutes = interviewDuration(value)
  if (!rows.length || rows.length > 12) throw new Error('请填写1至12个手动时段')
  const slots = rows.map(row => {
    if (!row.start || !Number.isFinite(row.start.getTime())) throw new Error('请填写每个手动时段的开始时间')
    return {startAt: minuteDate(row.start.getTime()).toISOString(), durationMinutes}
  }).sort((a, b) => a.startAt.localeCompare(b.startAt))
  if (slots.some((slot, index) => index && Date.parse(slots[index - 1].startAt) + durationMinutes * minute > Date.parse(slot.startAt)))
    throw new Error('手动时段重复或重叠')
  schedulingRange([new Date(slots[0].startAt), new Date(Date.parse(slots[slots.length - 1].startAt) + durationMinutes * minute)])
  return slots
}

export function confirmationDeadline(value?: Date | null, now = Date.now()): string | undefined {
  if (value == null) return undefined
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new Error('请选择有效的确认截止时间')
  const deadline = minuteDate(value.getTime())
  if (deadline.getTime() <= now) throw new Error('确认截止时间须晚于当前时间')
  return deadline.toISOString()
}

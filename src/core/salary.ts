import type { EarningsSnapshot, SalarySettings } from './types'

const DAY = 1440
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** Round only for display / money amounts; keep engine math at full float precision. */
export const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

function dateKey(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isWorkday(settings: SalarySettings, date: Date): boolean {
  const key = dateKey(date)
  if (settings.extraOffDays.includes(key)) return false
  if (settings.extraWorkDays.includes(key)) return true
  if (settings.includeTodayAsWorkday && dateKey(new Date()) === key) return true
  return settings.workdays.includes(date.getDay())
}

/** Normalize work window. Overnight shifts wrap past midnight. */
export function intervals(settings: SalarySettings) {
  const start = toMinutes(settings.startTime)
  let end = toMinutes(settings.endTime)
  const overnight = end <= start
  if (overnight) end += DAY
  return { start, end, overnight }
}

export function workMinutes(settings: SalarySettings) {
  const x = intervals(settings)
  return Math.max(1, x.end - x.start)
}

export function monthWorkdays(settings: SalarySettings, date: Date) {
  const y = date.getFullYear()
  const m = date.getMonth()
  let count = 0
  const days = new Date(y, m + 1, 0).getDate()
  for (let d = 1; d <= days; d++) {
    if (isWorkday(settings, new Date(y, m, d))) count++
  }
  return Math.max(1, count)
}

export function dayTarget(settings: SalarySettings, date: Date) {
  const gross = workMinutes(settings)
  if (settings.mode === 'monthly') return settings.amount / monthWorkdays(settings, date)
  if (settings.mode === 'daily') return settings.amount
  return settings.amount * (gross / 60)
}

export function minuteRate(settings: SalarySettings, date: Date) {
  return dayTarget(settings, date) / workMinutes(settings)
}

/**
 * Map "now" onto the active shift timeline.
 * For overnight shifts, early-morning hours continue yesterday's shift.
 */
function timelineNow(settings: SalarySettings, now: Date) {
  const { end, overnight } = intervals(settings)
  const local = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 + now.getMilliseconds() / 60000

  if (!overnight) {
    return { nowMin: local, shiftDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()) }
  }

  // After midnight but before shift end → belongs to previous calendar day's shift
  if (local < end - DAY) {
    const prev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    return { nowMin: local + DAY, shiftDate: prev }
  }

  return { nowMin: local, shiftDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()) }
}

function elapsedOnShift(settings: SalarySettings, nowMin: number) {
  const { start, end } = intervals(settings)
  const gross = workMinutes(settings)

  if (nowMin < start) return { elapsed: 0, status: 'before' as const }
  if (nowMin >= end) return { elapsed: gross, status: 'after' as const }

  const elapsed = clamp(nowMin - start, 0, gross)
  return { elapsed, status: 'working' as const }
}

export function calculateSnapshot(settings: SalarySettings, now = new Date()): EarningsSnapshot {
  const { nowMin, shiftDate } = timelineNow(settings, now)
  const workday = isWorkday(settings, shiftDate)
  const grossMinutes = workMinutes(settings)
  const target = dayTarget(settings, shiftDate)
  const rate = minuteRate(settings, shiftDate)
  const workdaysInMonth = monthWorkdays(settings, now)

  let elapsed = 0
  let status: EarningsSnapshot['status'] = 'off'

  if (!workday) {
    status = 'off'
  } else {
    const result = elapsedOnShift(settings, nowMin)
    elapsed = result.elapsed
    status = result.status
  }

  if (status === 'off' || status === 'before') elapsed = 0

  const remaining = Math.max(0, grossMinutes - elapsed)
  const todayEarned = rate * elapsed
  const monthEarned = monthToDateEarned(settings, now)
  const monthTarget =
    settings.mode === 'monthly'
      ? settings.amount
      : dayTarget(settings, now) * workdaysInMonth

  return {
    todayEarned: money(todayEarned),
    todayTarget: money(target),
    todayProgress: clamp((elapsed / grossMinutes) * 100, 0, 100),
    monthEarned: money(monthEarned),
    monthTarget: money(monthTarget),
    minutesWorked: elapsed,
    minutesRemaining: remaining,
    perMinute: rate,
    perSecond: rate / 60,
    status,
    clock: now.toLocaleTimeString('zh-CN', { hour12: false }),
    isWorkday: workday,
    workdaysInMonth
  }
}

/** Full past workdays this month at 100% + today's partial earnings. */
export function monthToDateEarned(settings: SalarySettings, now = new Date()) {
  const y = now.getFullYear()
  const m = now.getMonth()
  const today = now.getDate()
  let total = 0

  for (let d = 1; d < today; d++) {
    const date = new Date(y, m, d)
    if (isWorkday(settings, date)) total += dayTarget(settings, date)
  }

  const todaySnap = (() => {
    const { nowMin, shiftDate } = timelineNow(settings, now)
    if (!isWorkday(settings, shiftDate)) return 0
    if (shiftDate.getMonth() !== m || shiftDate.getFullYear() !== y) return 0
    const { elapsed } = elapsedOnShift(settings, nowMin)
    return minuteRate(settings, shiftDate) * elapsed
  })()

  return total + todaySnap
}

function clampMaskDigits(maskDigits: number) {
  return Math.min(7, Math.max(1, Math.round(maskDigits) || 4))
}

/** Shared hide rule: N stars for integer, keep real fractional digits. */
export function maskAmount(value: number, maskDigits = 4, fractionDigits = 2) {
  const signed = value < 0 ? '-' : ''
  const fixed = Math.abs(value).toFixed(fractionDigits)
  const dot = fixed.indexOf('.')
  const dec = dot >= 0 ? fixed.slice(dot + 1) : ''
  return `${signed}${'*'.repeat(clampMaskDigits(maskDigits))}.${dec}`
}

export function formatMoney(value: number, currency = 'CNY', hidden = false, maskDigits = 4) {
  const symbol = currency === 'CNY' ? '¥' : currency
  if (hidden) return `${symbol}${maskAmount(value, maskDigits, 2)}`
  return `${symbol} ${value.toFixed(2)}`
}

/** Clock face amount — number only, no currency symbol. */
export function formatAmount(value: number, hidden = false, maskDigits = 4) {
  if (hidden) return maskAmount(value, maskDigits, 2)
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatDuration(minutes: number) {
  const total = Math.max(0, Math.ceil(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  return h > 0 ? `${h}小时${m}分钟` : `${m}分钟`
}

export function formatRate(value: number, hidden = false, maskDigits = 4) {
  if (hidden) return `¥${maskAmount(value, maskDigits, 4)}`
  return `¥${value.toFixed(4)}`
}

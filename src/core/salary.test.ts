import { describe, expect, it } from 'vitest'
import {
  calculateSnapshot,
  dayTarget,
  formatAmount,
  formatMoney,
  formatRate,
  minuteRate,
  money,
  monthWorkdays,
  workMinutes
} from './salary'
import { DEFAULT_SETTINGS, type SalarySettings } from './types'

const base: SalarySettings = {
  ...DEFAULT_SETTINGS,
  mode: 'monthly',
  amount: 2000,
  startTime: '09:00',
  endTime: '18:00',
  workdays: [1, 2, 3, 4, 5],
  setupDone: true
}

describe('salary engine', () => {
  it('counts full shift including lunch as billable time', () => {
    // 09:00–18:00 = 9 hours; lunch still sells time
    expect(workMinutes(base)).toBe(540)
  })

  it('keeps monthly / daily / hourly / minute relationships', () => {
    const date = new Date(2026, 10, 30)
    const days = monthWorkdays(base, date)
    const daily = dayTarget(base, date)
    const hourly = daily / (workMinutes(base) / 60)
    const perMin = minuteRate(base, date)

    expect(money(daily * days)).toBe(money(base.amount))
    expect(money(hourly)).toBe(money(daily / 9))
    expect(perMin).toBeCloseTo(daily / 540, 10)
    expect(perMin).not.toBe(0.2)
  })

  it('earns progressively during work hours', () => {
    const morning = calculateSnapshot(base, new Date(2026, 10, 30, 9, 0, 0))
    // 13:30 = 4.5 / 9 hours → 50%
    const mid = calculateSnapshot(base, new Date(2026, 10, 30, 13, 30, 0))
    const late = calculateSnapshot(base, new Date(2026, 10, 30, 18, 0, 0))

    expect(morning.status).toBe('working')
    expect(morning.todayEarned).toBe(0)
    expect(mid.status).toBe('working')
    expect(mid.todayEarned).toBeGreaterThan(0)
    expect(mid.todayProgress).toBeCloseTo(50, 0)
    expect(late.status).toBe('after')
    expect(late.todayEarned).toBe(late.todayTarget)
  })

  it('keeps earning through lunch', () => {
    const snap = calculateSnapshot(base, new Date(2026, 10, 30, 12, 30, 0))
    expect(snap.status).toBe('working')
    expect(snap.minutesWorked).toBe(210)
  })

  it('supports overnight shifts', () => {
    const night: SalarySettings = {
      ...base,
      startTime: '22:00',
      endTime: '06:00'
    }
    const beforeMidnight = calculateSnapshot(night, new Date(2026, 10, 30, 23, 0, 0))
    const afterMidnight = calculateSnapshot(night, new Date(2026, 11, 1, 1, 0, 0))
    expect(beforeMidnight.status).toBe('working')
    expect(beforeMidnight.minutesWorked).toBeCloseTo(60, 5)
    expect(afterMidnight.status).toBe('working')
    expect(afterMidnight.minutesWorked).toBeCloseTo(180, 5)
  })

  it('masks with configurable star count and keeps live decimals', () => {
    expect(formatAmount(1129.67, true, 4)).toBe('****.67')
    expect(formatAmount(1129.67, true, 7)).toBe('*******.67')
    expect(formatAmount(0.05, true, 3)).toBe('***.05')
    expect(formatAmount(1129.67, true, 99)).toBe('*******.67')
    expect(formatAmount(1129.67, false)).toContain('1')
    expect(formatMoney(1666.67, 'CNY', true, 7)).toBe('¥*******.67')
    expect(formatRate(2.924, true, 4)).toBe('¥****.9240')
  })

  it('treats weekends as off unless makeup day', () => {
    const sunday = calculateSnapshot(base, new Date(2026, 10, 29, 10, 0, 0))
    expect(sunday.status).toBe('off')
    const withExtra = calculateSnapshot(
      { ...base, extraWorkDays: ['2026-11-29'] },
      new Date(2026, 10, 29, 10, 0, 0)
    )
    expect(withExtra.status).toBe('working')
  })
})

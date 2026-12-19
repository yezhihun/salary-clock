import { describe, expect, it } from 'vitest'
import { calculateSnapshot } from '../core/salary'
import { DEFAULT_SETTINGS, type SalarySettings } from '../core/types'
import { pickGossipLine, pickTimeLine, timeLines } from './lines'

function lineAt(now: Date, overrides: Partial<SalarySettings> = {}) {
  return pickTimeLine(now, calculateSnapshot({ ...DEFAULT_SETTINGS, ...overrides }, now))
}

describe('桌宠按班表吐槽', () => {
  it('分清周末休息、周末补班和工作日调休', () => {
    const saturday = new Date(2026, 11, 19, 10)
    expect(timeLines.weekend).toContain(lineAt(saturday))
    expect(timeLines.weekendShift).toContain(lineAt(saturday, { extraWorkDays: ['2026-12-19'] }))
    expect(timeLines.dayOff).toContain(lineAt(new Date(2026, 11, 21, 10), { extraOffDays: ['2026-12-21'] }))
  })

  it('按班次已过的整小时吐槽，不显示薪资', () => {
    expect(lineAt(new Date(2026, 11, 15, 16, 35))).toContain('7小时')
  })

  it('最后半小时向上取整，最后五分钟切换台词，到点停止倒计时', () => {
    expect(lineAt(new Date(2026, 11, 18, 17, 30))).toContain('30分钟')
    expect(lineAt(new Date(2026, 11, 18, 17, 54, 59))).toContain('6分钟')
    expect(timeLines.lastFive).toContain(lineAt(new Date(2026, 11, 18, 17, 55)))
    expect(timeLines.offHours).toContain(lineAt(new Date(2026, 11, 18, 18)))
  })

  it('周五夜班跨到周六，仍按实际下班时间倒计时', () => {
    expect(timeLines.lastFive).toContain(
      lineAt(new Date(2026, 11, 19, 5, 58), { startTime: '22:00', endTime: '06:00' })
    )
  })

  it('同一场景不连着说两次同一句', () => {
    const monday = new Date(2026, 11, 21, 10)
    const first = lineAt(monday)
    expect(timeLines.monday).toContain(first)
    expect(lineAt(monday)).not.toBe(first)
    expect(pickGossipLine()).not.toBe(pickGossipLine())
  })
})

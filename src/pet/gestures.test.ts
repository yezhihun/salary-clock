import { describe, expect, it } from 'vitest'
import { LIFT_DELAY, PetGestures } from './gestures'

describe('desktop pet gestures', () => {
  const start = { x: 200, y: 300 }

  it('tolerates hand jitter and distinguishes head from body', () => {
    const g = new PetGestures()
    g.begin(1, 'head', start, 0)
    expect(g.move(1, { x: 202, y: 297 })).toBeNull()
    expect(g.end(1, 150)).toEqual({ type: 'knock', count: 1 })
    g.begin(1, 'body', start, 300)
    expect(g.end(1, 340)).toEqual({ type: 'tap' })
    expect(g.end(1, 350)).toBeNull()
  })

  it('caps repeated knocks and resets the combo after a pause', () => {
    const g = new PetGestures()
    const hits = [0, 140, 280, 420, 1200].map(at => {
      g.begin(1, 'head', start, at)
      return g.end(1, at + 60)
    })
    expect(hits).toEqual([1, 2, 3, 3, 1].map(count => ({ type: 'knock', count })))
  })

  it('lifts without moving and releases once, even after capture loss', () => {
    const g = new PetGestures()
    g.begin(1, 'head', start, 0)
    expect(g.lift(1)).toBe(true)
    expect(g.lift(1)).toBe(false)
    expect(g.end(1, LIFT_DELAY + 10, true)).toEqual({ type: 'drop' })
    expect(g.end(1, LIFT_DELAY + 11)).toBeNull()
    expect(g.active).toBe(false)
  })

  it('keeps screen deltas relative to the press and never taps after dragging back', () => {
    const g = new PetGestures()
    g.begin(1, 'body', start, 0)
    expect(g.move(1, { x: 230, y: 294 })).toEqual({ dx: 30, dy: -6 })
    expect(g.move(1, { x: 190, y: 310 })).toEqual({ dx: -10, dy: 10 })
    expect(g.move(1, start)).toEqual({ dx: 0, dy: 0 })
    expect(g.end(1, 120)).toEqual({ type: 'drop' })
  })

  it('ignores other pointers, cancelled taps and stale hold timers', () => {
    const g = new PetGestures()
    g.begin(1, 'head', start, 0)
    expect(g.lift(2)).toBe(false)
    expect(g.move(2, { x: 500, y: 500 })).toBeNull()
    expect(g.end(2, 50)).toBeNull()
    expect(g.active).toBe(true)
    expect(g.end(1, 80, true)).toBeNull()
    expect(g.lift(1)).toBe(false)
    expect(g.active).toBe(false)
  })

  it('requires a deliberate reversal over the head, with no button held', () => {
    const g = new PetGestures()
    expect([-.15, -.11, 0, .12, .11, 0, -.12, .04].map((x, i) => g.rub(x, i * 60)))
      .toEqual([false, false, false, false, false, true, false, true])
    expect(g.rub(-.11, 1600)).toBe(false)
    expect(g.rub(.11, 1700)).toBe(false)
    g.rub(null, 1720)
    expect(g.rub(-.11, 1800)).toBe(false)
    g.begin(1, 'head', start, 1900)
    expect(g.rub(.11, 1920)).toBe(false)
    expect(g.rub(-.11, 1960)).toBe(false)
  })
})

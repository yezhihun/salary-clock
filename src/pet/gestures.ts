export const LIFT_DELAY = 260
const DRAG_SLOP = 5

export type PetPart = 'head' | 'body'
type Point = { x: number; y: number }

// Losing WebKit capture is not a mouse-up. Only run this fallback after an
// interruption, with one sample in flight and a cancellation guard per press.
export function recoverMouseDrag(
  sample: () => Promise<[number, number] | null>,
  move: (x: number, y: number) => void,
  release: () => void
) {
  let stopped = false
  let timer: ReturnType<typeof setTimeout>
  async function check() {
    const point = await sample().catch(() => null)
    if (stopped) return
    if (!point) return release()
    move(...point)
    timer = setTimeout(check, 20)
  }
  void check()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

// Presses use screen coordinates: client coordinates change as the window moves.
// Strokes use canvas coordinates, scaled to the size of the character.
export class PetGestures {
  private press: { id: number; part: PetPart; start: Point; at: number; lifted: boolean } | null = null
  private stroke: { start: number; edge: number; direction: number; at: number } | null = null
  private lastKnock = -Infinity
  private knocks = 0

  get active() { return this.press !== null }
  get pointerId() { return this.press?.id }

  begin(id: number, part: PetPart, start: Point, now: number) {
    this.stroke = null
    this.press = { id, part, start, at: now, lifted: false }
  }

  lift(id: number) {
    if (!this.press || this.press.id !== id || this.press.lifted) return false
    this.press.lifted = true
    return true
  }

  move(id: number, point: Point) {
    const p = this.press
    if (!p || p.id !== id) return null
    const dx = point.x - p.start.x
    const dy = point.y - p.start.y
    if (!p.lifted && Math.hypot(dx, dy) < DRAG_SLOP) return null
    this.lift(id)
    return { dx, dy }
  }

  end(id: number, now: number, cancelled = false) {
    const p = this.press
    if (!p || p.id !== id) return null
    this.press = null
    if (p.lifted) return { type: 'drop' } as const
    if (cancelled || now - p.at >= LIFT_DELAY) return null
    if (p.part === 'body') return { type: 'tap' } as const
    this.knocks = now - this.lastKnock < 550 ? Math.min(3, this.knocks + 1) : 1
    this.lastKnock = now
    return { type: 'knock', count: this.knocks } as const
  }

  // A single pass, jitter or a stationary pointer must not count as petting.
  rub(x: number | null, now: number) {
    if (x === null || this.active) {
      this.stroke = null
      return false
    }
    const s = this.stroke
    if (!s || now - s.at > 850) {
      this.stroke = { start: x, edge: x, direction: 0, at: now }
      return false
    }
    if (!s.direction) {
      if (Math.abs(x - s.start) >= .10) {
        s.direction = Math.sign(x - s.start)
        s.edge = x
      }
      return false
    }
    const delta = (x - s.edge) * s.direction
    if (delta > 0) s.edge = x
    if (delta > -.085) return false
    s.direction *= -1
    s.edge = x
    s.at = now
    return true
  }
}

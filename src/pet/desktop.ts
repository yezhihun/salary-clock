export type Rect = { x: number; y: number; w: number; h: number }
export type Point = { x: number; y: number }
export type Size = { w: number; h: number }

type MonitorLike = {
  scaleFactor: number
  workArea: {
    position: { x: number; y: number }
    size: { width: number; height: number }
  }
}

/** Convert one monitor work area from physical pixels into the shared logical desktop. */
export function workAreaRect(monitor: MonitorLike): Rect {
  const scale = monitor.scaleFactor || 1
  return {
    x: monitor.workArea.position.x / scale,
    y: monitor.workArea.position.y / scale,
    w: monitor.workArea.size.width / scale,
    h: monitor.workArea.size.height / scale
  }
}

function overlap(a: Rect, b: Rect) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

function windowRect(pos: Point, size: Size): Rect {
  return { x: pos.x, y: pos.y, w: size.w, h: size.h }
}

function visibleOn(pos: Point, size: Size, area: Rect) {
  return overlap(windowRect(pos, size), area)
}

function nearestArea(pos: Point, size: Size, areas: Rect[]) {
  const cx = pos.x + size.w / 2
  const cy = pos.y + size.h / 2
  let best = areas[0]
  let bestDist = Infinity
  for (const area of areas) {
    const nx = Math.min(area.x + area.w, Math.max(area.x, cx))
    const ny = Math.min(area.y + area.h, Math.max(area.y, cy))
    const dist = (cx - nx) ** 2 + (cy - ny) ** 2
    if (dist < bestDist) {
      best = area
      bestDist = dist
    }
  }
  return best
}

/** Keep the pet on whichever monitor it overlaps; snap back only after it leaves every screen. */
export function clampToDesktop(pos: Point, size: Size, areas: Rect[]): Point {
  if (areas.length === 0) return pos
  if (areas.some((area) => visibleOn(pos, size, area) > 0)) return pos
  const area = nearestArea(pos, size, areas)
  const maxX = area.x + Math.max(0, area.w - size.w)
  const maxY = area.y + Math.max(0, area.h - size.h)
  return {
    x: Math.min(maxX, Math.max(area.x, pos.x)),
    y: Math.min(maxY, Math.max(area.y, pos.y))
  }
}

/** Monitor that currently holds most of the pet window. Used to keep idle walks on one screen. */
export function areaForWindow(pos: Point, size: Size, areas: Rect[]): Rect | null {
  if (areas.length === 0) return null
  let best = areas[0]
  let bestVisible = -1
  for (const area of areas) {
    const visible = visibleOn(pos, size, area)
    if (visible > bestVisible) {
      best = area
      bestVisible = visible
    }
  }
  return bestVisible > 0 ? best : nearestArea(pos, size, areas)
}

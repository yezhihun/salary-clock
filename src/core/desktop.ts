const POS_KEY = 'salary-clock-window-pos'
const SIZE_KEY = 'salary-clock-window-size'
const PIN_KEY = 'salary-clock-always-on-top'

export function isDesktop() {
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window
}

/** Default pinned. Only explicit `'0'` means unpinned. */
export function isPinned(): boolean {
  return localStorage.getItem(PIN_KEY) !== '0'
}

export async function clearWindowChrome() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  const { getCurrentWebview } = await import('@tauri-apps/api/webview')
  const transparent = { red: 0, green: 0, blue: 0, alpha: 0 }
  await getCurrentWindow().setBackgroundColor(transparent)
  await getCurrentWebview().setBackgroundColor(transparent)
}

/** Native Status-level float + all Spaces (Rust `apply_float`). */
export async function applyFloatBehavior(pinned = isPinned()) {
  const { invoke } = await import('@tauri-apps/api/core')
  await invoke('apply_float', { pinned })
}

/**
 * Native window alpha. Prefer leaving this at 1 and fading the dial via CSS,
 * so the context menu stays readable. Still used to reset panel pages to solid.
 */
export async function applyWindowOpacity(opacity: number) {
  const { invoke } = await import('@tauri-apps/api/core')
  const value = Math.min(1, Math.max(0.15, opacity))
  await invoke('set_opacity', { opacity: value })
}

export async function restoreWindowLayout(mode: 'clock' | 'panel', opacity = 1) {
  const { getCurrentWindow, LogicalSize, LogicalPosition } = await import('@tauri-apps/api/window')
  const win = getCurrentWindow()

  if (mode === 'clock') {
    const saved = Number(localStorage.getItem(SIZE_KEY) || 360)
    const size = Math.min(480, Math.max(280, saved || 360))
    await win.setResizable(false)
    await win.setSize(new LogicalSize(size, size))
    await win.setMinSize(new LogicalSize(280, 280))

    const raw = localStorage.getItem(POS_KEY)
    if (raw) {
      try {
        const { x, y } = JSON.parse(raw) as { x: number; y: number }
        if (Number.isFinite(x) && Number.isFinite(y)) {
          await win.setPosition(new LogicalPosition(x, y))
        }
      } catch {
        /* ignore */
      }
    }
  } else {
    await win.setResizable(true)
    await win.setMinSize(new LogicalSize(360, 520))
    await win.setSize(new LogicalSize(420, 720))
    await win.center()
  }

  await win.show()
  await applyFloatBehavior()
  await applyWindowOpacity(mode === 'clock' ? opacity : 1)
}

export async function persistWindowPosition() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  const win = getCurrentWindow()
  const pos = await win.outerPosition()
  const scale = await win.scaleFactor()
  localStorage.setItem(
    POS_KEY,
    JSON.stringify({ x: Math.round(pos.x / scale), y: Math.round(pos.y / scale) })
  )
}

export async function resizeClockByDelta(deltaY: number) {
  const { getCurrentWindow, LogicalSize } = await import('@tauri-apps/api/window')
  const win = getCurrentWindow()
  const size = await win.outerSize()
  const scale = await win.scaleFactor()
  const current = Math.round(size.width / scale)
  const next = Math.min(480, Math.max(280, current + (deltaY > 0 ? -16 : 16)))
  localStorage.setItem(SIZE_KEY, String(next))
  await win.setSize(new LogicalSize(next, next))
  await applyFloatBehavior()
}

export async function toggleAlwaysOnTop() {
  const { invoke } = await import('@tauri-apps/api/core')
  const value = await invoke<boolean>('toggle_pin')
  localStorage.setItem(PIN_KEY, value ? '1' : '0')
  return value
}

export async function hideWindow() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  await getCurrentWindow().hide()
}

export async function quitApp() {
  const { invoke } = await import('@tauri-apps/api/core')
  await invoke('app_quit')
}

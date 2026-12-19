import { invoke } from '@tauri-apps/api/core'
import { cursorPosition, getCurrentWindow } from '@tauri-apps/api/window'
import { calculateSnapshot } from '../core/salary'
import { getCopy } from '../core/copy'
import { loadSettings } from '../core/storage'
import { PET_ACTION_DURATION, type PetAction } from './actions'
import { LIFT_DELAY, PetGestures } from './gestures'
import { pickGossipLine, pickLine, pickTimeLine } from './lines'
import { createClockPet } from '../../pet-v2/clockwork/runtime.js'
import './pet.css'

const POS_KEY = 'salary-clock-pet-pos'
const ACCESSORY_KEY = 'salary-clock-pet-clockling-accessory'
const params = new URLSearchParams(location.search)
const canvas = document.querySelector<HTMLCanvasElement>('#pet')
if (!canvas) throw new Error('missing #pet canvas')

const savedAccessory = localStorage.getItem(ACCESSORY_KEY) ?? 'tie'
const scene = createClockPet(canvas, { accessory: savedAccessory })
if (import.meta.env.DEV) {
  Object.assign(window, { __petScene: scene, __petCharacter: scene.character })
}
const fpsEl = document.querySelector<HTMLElement>('#fps')
const zzzEl = document.querySelector<HTMLElement>('#zzz')
const menuEl = document.querySelector<HTMLElement>('#menu')
const sleepButton = menuEl?.querySelector<HTMLButtonElement>('[data-action="sleep"]') ?? null
const accessoryButton = menuEl?.querySelector<HTMLButtonElement>('[data-action="accessory"]') ?? null
const showFps = params.has('fps') && fpsEl !== null
if (fpsEl) fpsEl.style.display = showFps ? 'block' : 'none'

const isDesktop = '__TAURI_INTERNALS__' in window
const win = isDesktop ? getCurrentWindow() : null

let winPos = { x: 0, y: 0 }
let dragStartWin = { x: 0, y: 0 }
const gestures = new PetGestures()
let liftTimer = 0
let nativeDragging = false
let lastScreenX = 0
let lastMotionAt = 0
let lastRubAt = -Infinity
let lastReactionAt = -Infinity
let manualPose: 'idle' | 'sit' | 'work' = 'idle'
let mode: PetAction = 'idle'
let actionToken = 0
let scale = 1
let walkTarget: number | null = null
let lastActivity = performance.now()
let lastCursor = { x: Number.NaN, y: Number.NaN }
let lastPollAt = 0
let cursorSpeed = 0
let hoverSince = 0
let hoverReactAt = 0
let excitedAt = 0
let autoSleeping = false
let nextAutoAt = performance.now() + 4000
const dragMode: 'js' | 'native' = params.get('drag') === 'native' ? 'native' : 'js'

function updateMenuState() {
  if (sleepButton) sleepButton.textContent = mode === 'sleep' ? '起床' : '睡觉'
  if (accessoryButton) {
    accessoryButton.textContent = `配饰 · ${scene.accessoryLabel(scene.accessoryId())}`
  }
  menuEl?.querySelectorAll<HTMLButtonElement>('button[data-action]').forEach((button) => {
    const action = button.dataset.action
    button.classList.toggle(
      'active',
      action === mode || (action === 'accessory' && scene.accessoryId() !== 'none')
    )
  })
}

function leaveWalk(next: PetAction) {
  if (next === 'walk') return
  walkTarget = null
  scene.face(0)
}

function enterAction(next: PetAction, intensity = 1) {
  actionToken += 1
  leaveWalk(next)
  mode = next
  if (next !== 'sleep') autoSleeping = false
  scene.playAction(next, intensity)
  zzzEl?.classList.toggle('show', next === 'sleep')
  updateMenuState()
}

function temporaryAction(next: PetAction, intensity = 1) {
  enterAction(next, intensity)
  const token = actionToken
  window.setTimeout(() => {
    if (token !== actionToken || mode !== next) return
    enterAction(manualPose)
  }, PET_ACTION_DURATION[next] ?? 1200)
}

function togglePersistent(next: PetAction) {
  if (mode === next) {
    enterAction('idle')
    return
  }
  enterAction(next)
}

function react() {
  temporaryAction('pet')
}

function welcome() {
  temporaryAction('wave')
}

function feed() {
  temporaryAction('eat')
  void showBubble(pickLine('feed'))
}

function toggleSleep() {
  if (mode === 'sleep') {
    enterAction('idle')
    void showBubble(pickLine('wake'))
  } else {
    enterAction('sleep')
    void showBubble(pickLine('sleep'))
  }
}

function setPersistentAction(next: PetAction) {
  const alreadyActive = mode === next
  manualPose = !alreadyActive && (next === 'work' || next === 'sit') ? next : 'idle'
  togglePersistent(next)
  if (!alreadyActive) {
    if (next === 'work' || next === 'walk' || next === 'sit') {
      void showBubble(pickLine(next))
    }
  }
}

function changeAccessory() {
  scene.cycleAccessory()
  localStorage.setItem(ACCESSORY_KEY, scene.accessoryId())
  updateMenuState()
  void showBubble(pickLine('accessory'))
}

/** 环境吐槽：优先匹配当前时间/上班状态（深夜、周末、加班…），否则随机老板/余额八卦或盯表吐槽 */
function ambientLine(): string {
  const now = new Date()
  const snap = calculateSnapshot(loadSettings(), now)
  if (Math.random() < 0.65) {
    const timed = pickTimeLine(now, snap)
    if (timed) return timed
  }
  return snap.status === 'working' && Math.random() < 0.4 ? pickLine('watch') : pickGossipLine()
}

async function showBubble(text?: string) {
  if (!isDesktop) return
  let message = text
  if (!message) {
    const snap = calculateSnapshot(loadSettings())
    message = getCopy(snap, new Date())
  }
  await invoke('show_bubble', { text: message })
}

async function syncWindowPos() {
  if (!win) return
  const pos = await win.outerPosition()
  scale = await win.scaleFactor()
  winPos = { x: pos.x / scale, y: pos.y / scale }
}

function clampToScreen(pos: { x: number; y: number }) {
  const maxX = Math.max(0, window.screen.availWidth - window.innerWidth)
  const maxY = Math.max(0, window.screen.availHeight - window.innerHeight)
  return {
    x: Math.min(maxX, Math.max(0, pos.x)),
    y: Math.min(maxY, Math.max(0, pos.y))
  }
}

async function savePosition() {
  if (!win) return
  const pos = clampToScreen(winPos)
  localStorage.setItem(POS_KEY, JSON.stringify(pos))
  await invoke('pet_move_to', { x: pos.x, y: pos.y })
}

function closeMenu() {
  if (menuEl) menuEl.hidden = true
}

function openMenu(x: number, y: number) {
  if (!menuEl) return
  menuEl.hidden = false
  const width = menuEl.offsetWidth || 190
  const height = menuEl.offsetHeight || 210
  menuEl.style.left = `${Math.max(4, Math.min(x, window.innerWidth - width - 6))}px`
  menuEl.style.top = `${Math.max(4, Math.min(y, window.innerHeight - height - 6))}px`
}

menuEl?.addEventListener('pointerdown', (event) => event.stopPropagation())
menuEl?.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest('button')
  const action = button?.dataset.action
  closeMenu()
  if (!action) return
  if (action === 'sleep' || action === 'walk') manualPose = 'idle'
  nextAutoAt = performance.now() + 8000
  if (action === 'feed') feed()
  else if (action === 'pet') {
    react()
    void showBubble(pickLine('pet'))
  } else if (action === 'work') setPersistentAction('work')
  else if (action === 'walk') {
    if (mode !== 'walk' && startWalk()) void showBubble(pickLine('walk'))
    else setPersistentAction('walk')
  }
  else if (action === 'sit') setPersistentAction('sit')
  else if (action === 'sleep') toggleSleep()
  else if (action === 'wave') {
    welcome()
    void showBubble(pickLine('wave'))
  } else if (action === 'accessory') changeAccessory()
  else if (action === 'settings' && isDesktop) void invoke('pet_open_main')
  else if (action === 'hide' && win) void win.hide()
})

window.addEventListener('pointerdown', (event) => {
  if (menuEl && !menuEl.hidden && !menuEl.contains(event.target as Node)) closeMenu()
})

function pauseAutonomy(now: number) {
  lastActivity = now
  nextAutoAt = now + 8000
  hoverSince = 0
  hoverReactAt = excitedAt = now + 2600
}

function pickUp() {
  window.clearTimeout(liftTimer)
  scene.setPress(false)
  scene.clearLookAt()
  enterAction('drag')
  const now = performance.now()
  if (now - lastReactionAt > 2500) {
    void showBubble(pickLine('lift'))
    lastReactionAt = now
  }
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || gestures.active) return
  closeMenu()
  const part = scene.hitTest(event.clientX, event.clientY)
  if (!part) return
  const now = performance.now()
  pauseAutonomy(now)
  dragStartWin = { ...winPos }
  lastScreenX = event.screenX
  lastMotionAt = now
  gestures.begin(event.pointerId, part, { x: event.screenX, y: event.screenY }, now)
  canvas.setPointerCapture(event.pointerId)
  scene.setPress(true)
  liftTimer = window.setTimeout(() => {
    if (gestures.lift(event.pointerId)) pickUp()
  }, LIFT_DELAY)
})

function reactToStroke(event: PointerEvent, now: number) {
  const offset = scene.headOffset(event.clientX, event.clientY)
  // Count travel of the mouse, not movement of the animated head.
  const size = Math.min(window.innerWidth, window.innerHeight)
  const stroke = gestures.rub(offset === null ? null : event.clientX / size, now)
  if (offset === null || mode === 'sleep') return
  if (stroke && now - lastRubAt > 680) {
    pauseAutonomy(now)
    temporaryAction('pet')
    if (now - lastRubAt > 3000) void showBubble(pickLine('rub'))
    lastRubAt = now
  }
  if (mode === 'pet') scene.setRub(offset * 5)
}

canvas.addEventListener('pointermove', (event) => {
  const now = performance.now()
  if (!gestures.active) {
    if (event.buttons !== 0 || (menuEl && !menuEl.hidden)) return
    reactToStroke(event, now)
    if (!isDesktop) {
      noteActivity(now)
      const rx = event.clientX - window.innerWidth / 2
      const ry = event.clientY - window.innerHeight * 0.42
      updateGaze(rx, ry, Math.hypot(rx, ry), now)
    }
    return
  }
  if (event.pointerId !== gestures.pointerId) return
  const delta = gestures.move(event.pointerId, { x: event.screenX, y: event.screenY })
  if (!delta) return
  if (mode !== 'drag') pickUp()
  const velocity = (event.screenX - lastScreenX) / Math.max(8, now - lastMotionAt)
  scene.setTilt(velocity * .32)
  lastScreenX = event.screenX
  lastMotionAt = now
  if (!win) return
  if (dragMode === 'native') {
    if (!nativeDragging) void dragNative(event.pointerId)
    return
  }
  winPos = clampToScreen({ x: dragStartWin.x + delta.dx, y: dragStartWin.y + delta.dy })
  void invoke('pet_move_to', winPos)
})

async function dragNative(pointerId: number) {
  nativeDragging = true
  try {
    await win?.startDragging()
    await syncWindowPos()
  } finally {
    nativeDragging = false
    finishPress(pointerId, true)
  }
}

function finishPress(id: number, cancelled = false) {
  if (gestures.pointerId !== id || nativeDragging) return
  window.clearTimeout(liftTimer)
  const now = performance.now()
  const result = gestures.end(id, now, cancelled)
  if (canvas?.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  scene.setPress(false)
  pauseAutonomy(now)
  if (!result) return
  if (result.type === 'drop') {
    void savePosition()
    temporaryAction('drop')
    if (now - lastReactionAt > 1800) {
      void showBubble(pickLine('drop'))
      lastReactionAt = now
    }
  } else if (mode === 'sleep') {
    enterAction('idle')
    void showBubble(pickLine('wake'))
  } else if (result.type === 'knock') {
    temporaryAction('knock', result.count)
    if (now - lastReactionAt > 2000 || (result.count === 3 && now - lastReactionAt > 400)) {
      const knockCategory = result.count === 1 ? 'knock1' : result.count === 2 ? 'knock2' : 'knock3'
      void showBubble(pickLine(knockCategory))
      lastReactionAt = now
    }
  } else {
    react()
    void showBubble(Math.random() < 0.3 ? ambientLine() : pickLine('tap'))
  }
}

canvas.addEventListener('pointerup', (event) => finishPress(event.pointerId))
canvas.addEventListener('pointercancel', (event) => finishPress(event.pointerId, true))
canvas.addEventListener('lostpointercapture', (event) => finishPress(event.pointerId, true))
function cancelGesture() {
  if (gestures.pointerId !== undefined) finishPress(gestures.pointerId, true)
  gestures.rub(null, performance.now())
}
window.addEventListener('blur', cancelGesture)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelGesture()
})

canvas.addEventListener('pointerleave', () => {
  gestures.rub(null, performance.now())
  if (!gestures.active && !isDesktop) {
    scene.clearLookAt()
    scene.setAttention(0)
  }
})

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  if (gestures.active) return
  updateMenuState()
  openMenu(event.clientX, event.clientY)
})

async function restorePosition() {
  if (!win) return
  scale = await win.scaleFactor()
  const raw = localStorage.getItem(POS_KEY)
  if (raw) {
    try {
      const pos = JSON.parse(raw) as { x: number; y: number }
      if (Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        const next = clampToScreen(pos)
        winPos = next
        await invoke('pet_move_to', next)
        return
      }
    } catch {
      /* ignore an invalid saved position */
    }
  }
  await syncWindowPos()
}

const AUTO_SLEEP_MS = 180_000
const BORED_MS = 45_000
const GAZE_REACH = 520

function noteActivity(now: number) {
  lastActivity = now
  if (autoSleeping && mode === 'sleep') {
    autoSleeping = false
    temporaryAction('stretch')
    void showBubble(pickLine('wake'))
    nextAutoAt = now + 6000
  }
}

function updateGaze(rx: number, ry: number, distance: number, now: number) {
  if (mode === 'sleep' || distance > 900 || now - lastActivity > 6000) {
    scene.clearLookAt()
    scene.setAttention(0)
    hoverSince = 0
    return
  }
  scene.lookAtNormalized(rx / GAZE_REACH, -ry / GAZE_REACH)
  scene.setAttention(distance < 110 ? 1 : Math.max(0, 1 - (distance - 110) / 400))
  if (mode !== 'idle') return
  if (distance < 110) {
    if (!hoverSince) hoverSince = now
    else if (now - hoverSince > 900 && now > hoverReactAt) {
      hoverReactAt = now + 9000
      temporaryAction(Math.random() < 0.5 ? 'wave' : 'happy')
    }
  } else {
    hoverSince = 0
  }
  if (cursorSpeed > 2200 && distance < 350 && now > excitedAt) {
    excitedAt = now + 6000
    temporaryAction('happy')
  }
}

async function pollCursor() {
  if (!win || gestures.active || document.hidden) return
  const p = await cursorPosition()
  if (gestures.active || (menuEl && !menuEl.hidden)) return
  const now = performance.now()
  const cx = p.x / scale
  const cy = p.y / scale
  if (Number.isFinite(lastCursor.x) && lastPollAt) {
    const moved = Math.hypot(cx - lastCursor.x, cy - lastCursor.y)
    const speed = moved / Math.max(0.016, (now - lastPollAt) / 1000)
    cursorSpeed = cursorSpeed * 0.5 + speed * 0.5
    if (moved > 2) noteActivity(now)
  }
  lastCursor = { x: cx, y: cy }
  lastPollAt = now
  const rx = cx - (winPos.x + window.innerWidth / 2)
  const ry = cy - (winPos.y + window.innerHeight * 0.42)
  updateGaze(rx, ry, Math.hypot(rx, ry), now)
}

function holdAction(next: PetAction, ms: number) {
  enterAction(next)
  const token = actionToken
  window.setTimeout(() => {
    if (token === actionToken && mode === next) enterAction('idle')
  }, ms)
}

function startWalk() {
  if (!win) return false
  const span = window.screen.availWidth - window.innerWidth
  if (span < 200) return false
  let dist = (120 + Math.random() * 260) * (Math.random() < 0.5 ? -1 : 1)
  if (winPos.x + dist < 0 || winPos.x + dist > span) dist = -dist
  walkTarget = Math.min(span, Math.max(0, winPos.x + dist))
  enterAction('walk')
  scene.face(Math.sign(dist))
  return true
}

function stepWalk(dt: number) {
  if (walkTarget === null || mode !== 'walk' || gestures.active) return
  const left = walkTarget - winPos.x
  const step = Math.min(Math.abs(left), 78 * dt)
  winPos = { x: winPos.x + Math.sign(left) * step, y: winPos.y }
  void invoke('pet_move_to', winPos)
  if (Math.abs(walkTarget - winPos.x) < 0.5) {
    localStorage.setItem(POS_KEY, JSON.stringify(winPos))
    enterAction('idle')
    nextAutoAt = performance.now() + 3000 + Math.random() * 4000
  }
}

function weighted<K extends string>(options: Array<[K, number]>): K {
  const total = options.reduce((sum, [, w]) => sum + w, 0)
  let roll = Math.random() * total
  for (const [key, w] of options) {
    roll -= w
    if (roll <= 0) return key
  }
  return options[0][0]
}

function autoTick(now: number) {
  if (previewAction || gestures.active || mode !== 'idle' || (menuEl && !menuEl.hidden)) return
  const idleFor = now - lastActivity
  if (idleFor > AUTO_SLEEP_MS) {
    autoSleeping = true
    enterAction('sleep')
    return
  }
  if (now < nextAutoAt) return
  nextAutoAt = now + 6000 + Math.random() * 9000
  const working = calculateSnapshot(loadSettings()).status === 'working'
  const bored = idleFor > BORED_MS
  const next = weighted<PetAction>([
    ['look', 3],
    ['stretch', 2],
    ['watch', working ? 2.5 : 1],
    ['yawn', bored ? 3 : 0.8],
    ['walk', isDesktop ? 2 : 0],
    ['sit', bored ? 3 : 1.6],
    ['work', working ? 2 : 0],
    ['eat', 0.6]
  ])
  if (next === 'walk') {
    if (startWalk() && Math.random() < 0.3) void showBubble(pickLine('walk'))
  } else if (next === 'sit') {
    holdAction('sit', 8000 + Math.random() * 10000)
    if (Math.random() < 0.3) void showBubble(pickLine('sit'))
  } else if (next === 'work') {
    holdAction('work', 10000 + Math.random() * 15000)
    if (Math.random() < 0.3) void showBubble(pickLine('work'))
  } else {
    temporaryAction(next)
    if (next === 'watch' && Math.random() < 0.4) void showBubble(ambientLine())
    else if (next === 'yawn' && Math.random() < 0.35) void showBubble(pickLine('yawn'))
    else if (next === 'stretch' && Math.random() < 0.3) void showBubble(pickLine('stretch'))
    else if (Math.random() < 0.08) void showBubble(ambientLine())
  }
}

const previewAction = import.meta.env.DEV ? params.get('action') : null
void restorePosition()
enterAction('idle')
if (previewAction) enterAction(previewAction as PetAction)
if (isDesktop) window.setInterval(() => void pollCursor().catch(() => undefined), 100)

let lastFrame = performance.now()
let lastDraw = 0
let renderMs = 0
const frameTimes: number[] = []
const rafTimes: number[] = []

function frame(now: number) {
  requestAnimationFrame(frame)
  rafTimes.push(now)
  while (rafTimes.length > 0 && now - rafTimes[0] > 3000) rafTimes.shift()
  if (now - lastDraw < 32) return
  const dt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000))
  lastFrame = now
  lastDraw = now
  if (document.hidden) return
  stepWalk(dt)
  autoTick(now)
  const startedAt = performance.now()
  scene.render(dt)
  renderMs = renderMs * 0.9 + (performance.now() - startedAt) * 0.1
  frameTimes.push(now)
  while (frameTimes.length > 0 && now - frameTimes[0] > 3000) frameTimes.shift()
  if (showFps && fpsEl) fpsEl.textContent = `${fps().toFixed(0)} fps`
}
requestAnimationFrame(frame)

function fps() {
  if (frameTimes.length < 2) return 0
  const span = (frameTimes[frameTimes.length - 1] - frameTimes[0]) / 1000
  return span > 0 ? (frameTimes.length - 1) / span : 0
}

function rafFps() {
  if (rafTimes.length < 2) return 0
  const span = (rafTimes[rafTimes.length - 1] - rafTimes[0]) / 1000
  return span > 0 ? (rafTimes.length - 1) / span : 0
}

window.addEventListener('resize', () => {
  scene.resize()
  void syncWindowPos()
})

if (import.meta.env.DEV && params.has('debug')) {
  window.setTimeout(async () => {
    const payload = {
      fps: Number(fps().toFixed(1)),
      rafFps: Number(rafFps().toFixed(1)),
      renderMs: Number(renderMs.toFixed(2)),
      viewport: [window.innerWidth, window.innerHeight],
      dpr: window.devicePixelRatio,
      ...scene.metrics()
    }
    if (isDesktop) await invoke('report_metrics', { json: JSON.stringify(payload) })
    else console.info('[pet-metrics]', payload)
  }, 2500)

  window.setTimeout(() => {
    if (isDesktop) void invoke('pet_snapshot', { dataUrl: scene.snapshot(), name: 'pet-redesign' })
  }, 3200)
}

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  calculateSnapshot,
  formatAmount,
  formatDuration,
  formatMoney,
  formatRate
} from './core/salary'
import { DEFAULT_SETTINGS, type SalarySettings } from './core/types'
import { getCopy } from './core/copy'
import { loadSettings, saveSettings } from './core/storage'
import {
  applyWindowOpacity,
  clearWindowChrome,
  hideWindow,
  isDesktop,
  isPinned,
  persistWindowPosition,
  quitApp,
  resizeClockByDelta,
  restoreWindowLayout,
  toggleAlwaysOnTop
} from './core/desktop'

const RING_R = 50
const RING = 2 * Math.PI * RING_R
const ticks = Array.from({ length: 60 }, (_, i) => {
  const rad = (i / 60) * Math.PI * 2
  const major = i % 5 === 0
  const outer = 56.5
  const inner = major ? 51.5 : 53.2
  return {
    major,
    x1: 60 + Math.cos(rad) * inner,
    y1: 60 + Math.sin(rad) * inner,
    x2: 60 + Math.cos(rad) * outer,
    y2: 60 + Math.sin(rad) * outer
  }
})

const settings = ref<SalarySettings>(loadSettings())
const now = ref(new Date())
const page = ref<'clock' | 'settings' | 'stats'>(settings.value.setupDone ? 'clock' : 'settings')
const isTauri = isDesktop()
const menu = ref<{ open: boolean; x: number; y: number }>({ open: false, x: 0, y: 0 })
const pinLabel = ref('取消置顶')
const amountEditing = ref(false)
const amountInput = ref<HTMLInputElement | null>(null)
const clockHovered = ref(false)
let timer: number | undefined
let unlistenMove: (() => void) | undefined
let unlistenNav: (() => void) | undefined
let unlistenPin: (() => void) | undefined

const clockOpacity = computed(() => {
  if (page.value !== 'clock') return 1
  if (clockHovered.value || menu.value.open) return Math.min(1, Math.max(0.72, settings.value.opacity))
  return Math.min(1, Math.max(0.15, settings.value.opacity))
})
const opacityPercent = computed({
  get: () => Math.round(settings.value.opacity * 100),
  set: (v: number) => {
    settings.value.opacity = Math.min(1, Math.max(0.15, v / 100))
  }
})

const snapshot = computed(() => calculateSnapshot(settings.value, now.value))
const statusLabel = computed(() => ({
  before: '即将开工',
  working: '正在搬砖',
  after: '今日收工',
  off: '今天休息'
}[snapshot.value.status]))
const quote = computed(() => getCopy(snapshot.value, now.value))
const ringOffset = computed(() => RING * (1 - snapshot.value.todayProgress / 100))
const workdayOptions = [
  { label: '周一', value: 1 },
  { label: '周二', value: 2 },
  { label: '周三', value: 3 },
  { label: '周四', value: 4 },
  { label: '周五', value: 5 },
  { label: '周六', value: 6 },
  { label: '周日', value: 0 }
]

const monthProgress = computed(() => {
  if (snapshot.value.monthTarget <= 0) return 0
  return Math.min(100, (snapshot.value.monthEarned / snapshot.value.monthTarget) * 100)
})

watch(settings, (value) => saveSettings(value), { deep: true })

watch(page, async (next) => {
  if (!isTauri) return
  menu.value.open = false
  clockHovered.value = false
  try {
    // Native window stays opaque; dial fade is CSS so context menu stays crisp.
    await restoreWindowLayout(next === 'clock' ? 'clock' : 'panel', 1)
    await clearWindowChrome()
    await applyWindowOpacity(1)
  } catch {
    /* ignore */
  }
})

function persist() {
  saveSettings(settings.value)
}

function toggleDay(day: number) {
  const set = new Set(settings.value.workdays)
  set.has(day) ? set.delete(day) : set.add(day)
  settings.value.workdays = [...set].sort((a, b) => a - b)
}

function setMode(mode: SalarySettings['mode']) {
  settings.value.mode = mode
}

function reset() {
  settings.value = { ...DEFAULT_SETTINGS, setupDone: settings.value.setupDone }
}

function saveAndReturn() {
  settings.value.setupDone = true
  persist()
  page.value = 'clock'
}

function go(p: typeof page.value) {
  if (!settings.value.setupDone && p !== 'settings') return
  menu.value.open = false
  page.value = p
  amountEditing.value = false
}

async function openAmountEdit() {
  amountEditing.value = true
  await Promise.resolve()
  amountInput.value?.focus()
  amountInput.value?.select()
}

function toggleAmountHidden() {
  settings.value.hideAmount = !settings.value.hideAmount
}

function openMenu(event: MouseEvent) {
  if (!isTauri || page.value !== 'clock') return
  event.preventDefault()
  const menuW = 168
  const menuH = 248
  const pad = 10
  const vw = window.innerWidth
  const vh = window.innerHeight
  let x = event.clientX
  let y = event.clientY
  if (x + menuW > vw - pad) x = Math.max(pad, vw - menuW - pad)
  if (y + menuH > vh - pad) y = Math.max(pad, vh - menuH - pad)
  menu.value = { open: true, x, y }
}

function closeMenu() {
  menu.value.open = false
}

async function onMenuHide() {
  closeMenu()
  await hideWindow()
}

async function onMenuPin() {
  closeMenu()
  const pinned = await toggleAlwaysOnTop()
  pinLabel.value = pinned ? '取消置顶' : '保持置顶'
}

function syncPinLabel(pinned = isPinned()) {
  pinLabel.value = pinned ? '取消置顶' : '保持置顶'
  localStorage.setItem('salary-clock-always-on-top', pinned ? '1' : '0')
}

async function onMenuQuit() {
  closeMenu()
  await quitApp()
}

async function onWheel(event: WheelEvent) {
  if (!isTauri || page.value !== 'clock') return
  event.preventDefault()
  await resizeClockByDelta(event.deltaY)
}

watch(
  () => menu.value.open,
  (open) => {
    document.documentElement.classList.toggle('menu-open', open)
  }
)

onMounted(async () => {
  if (isTauri) {
    document.documentElement.classList.add('desktop')
    syncPinLabel()
    try {
      await clearWindowChrome()
      await restoreWindowLayout(page.value === 'clock' ? 'clock' : 'panel', 1)
      await applyWindowOpacity(1)
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const { listen } = await import('@tauri-apps/api/event')
      unlistenMove = await getCurrentWindow().onMoved(() => {
        // Only remember clock float position, not centered settings panel.
        if (page.value === 'clock') void persistWindowPosition()
      })
      unlistenNav = await listen<string>('desktop-navigate', (event) => {
        if (event.payload === 'settings') go('settings')
        if (event.payload === 'stats') go('stats')
      })
      unlistenPin = await listen<boolean>('desktop-pin-changed', (event) => {
        syncPinLabel(Boolean(event.payload))
      })
    } catch {
      /* ignore */
    }
  }
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 250)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
  unlistenMove?.()
  unlistenNav?.()
  unlistenPin?.()
})
</script>

<template>
  <main
    class="shell"
    :class="{
      'shell-clock': page === 'clock',
      'shell-panel': page !== 'clock',
      'menu-open': menu.open
    }"
    @click="closeMenu"
  >
    <section
      v-if="page === 'clock'"
      class="clock-window"
      :style="{ opacity: clockOpacity }"
      @contextmenu="openMenu"
      @wheel.prevent="onWheel"
      @mouseenter="clockHovered = true"
      @mouseleave="clockHovered = false"
    >
      <div class="aura" aria-hidden="true"></div>

      <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="bezelGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#3a4a3c" />
            <stop offset="35%" stop-color="#1a221c" />
            <stop offset="70%" stop-color="#2d3b30" />
            <stop offset="100%" stop-color="#121812" />
          </linearGradient>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#5f9a34" />
            <stop offset="40%" stop-color="#b8f477" />
            <stop offset="100%" stop-color="#f0ffc8" />
          </linearGradient>
          <filter id="barGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <circle class="bezel-outer" cx="60" cy="60" r="58.5" />
        <circle class="bezel" cx="60" cy="60" r="57.2" />
        <circle class="bezel-lip" cx="60" cy="60" r="54.4" />

        <g class="ticks">
          <line
            v-for="(t, i) in ticks"
            :key="i"
            :class="{ major: t.major }"
            :x1="t.x1"
            :y1="t.y1"
            :x2="t.x2"
            :y2="t.y2"
          />
        </g>

        <circle class="groove" cx="60" cy="60" :r="RING_R" />
        <circle class="track" cx="60" cy="60" :r="RING_R" />
        <circle
          class="bar"
          cx="60"
          cy="60"
          :r="RING_R"
          filter="url(#barGlow)"
          :stroke-dasharray="RING"
          :stroke-dashoffset="ringOffset"
        />
        <circle class="well-rim" cx="60" cy="60" r="44.5" />
      </svg>

      <div class="well" aria-hidden="true"></div>
      <div class="glass" aria-hidden="true"></div>

      <div class="face" data-tauri-drag-region @dblclick="go('settings')">
        <div class="status"><i></i>{{ statusLabel }}</div>
        <div class="label">今日已赚</div>
        <button
          type="button"
          class="amount"
          :title="settings.hideAmount ? '点击显示金额' : '点击隐藏整数位'"
          @click.stop="toggleAmountHidden"
        >
          {{ formatAmount(snapshot.todayEarned, settings.hideAmount, settings.hideAmountDigits) }}
        </button>
        <div class="time">{{ snapshot.clock }}</div>
        <div class="pct">{{ snapshot.todayProgress.toFixed(1) }}%</div>
        <p class="quote">{{ quote }}</p>
        <div class="remain">下班还有 {{ formatDuration(snapshot.minutesRemaining) }}</div>
      </div>

      <div class="links">
        <button type="button" @click.stop="go('settings')">设置</button>
        <button type="button" @click.stop="go('stats')">统计</button>
      </div>
    </section>

    <Teleport to="body">
      <nav
        v-if="menu.open"
        class="ctx-menu"
        :style="{ left: menu.x + 'px', top: menu.y + 'px' }"
        @click.stop
        @contextmenu.prevent
      >
        <button type="button" @click="go('settings')">工资设置</button>
        <button type="button" @click="go('stats')">收入统计</button>
        <button type="button" @click="toggleAmountHidden(); closeMenu()">
          {{ settings.hideAmount ? '显示金额' : '隐藏金额' }}
        </button>
        <button type="button" @click="onMenuPin">{{ pinLabel }}</button>
        <button type="button" @click="onMenuHide">隐藏窗口</button>
        <button type="button" class="danger" @click="onMenuQuit">退出</button>
      </nav>
    </Teleport>

    <template v-if="page !== 'clock'">
      <header class="topbar" data-tauri-drag-region>
        <div class="brand">
          <span class="brand-mark">¥</span>
          <span>薪时<span class="muted">钟</span></span>
        </div>
        <div class="top-actions">
          <div class="status-pill"><i></i>{{ statusLabel }}</div>
        </div>
      </header>

      <section v-if="page === 'settings'" class="panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">CONFIGURATION</div>
            <h1>{{ settings.setupDone ? '工资设置' : '开始设置' }}</h1>
          </div>
          <button v-if="settings.setupDone" class="text-button" type="button" @click="go('clock')">返回时钟 ←</button>
        </div>

        <p v-if="!settings.setupDone" class="hint setup-hint">
          填写月薪与上下班时间后，薪时钟会按分钟实时累计今日收入。数据只保存在本机。
        </p>

        <label>工资计算方式</label>
        <div class="segmented">
          <button type="button" :class="{ selected: settings.mode === 'monthly' }" @click="setMode('monthly')">月薪</button>
          <button type="button" :class="{ selected: settings.mode === 'daily' }" @click="setMode('daily')">日薪</button>
          <button type="button" :class="{ selected: settings.mode === 'hourly' }" @click="setMode('hourly')">时薪</button>
        </div>

        <label>
          {{ settings.mode === 'monthly' ? '月薪（元）' : settings.mode === 'daily' ? '每日工资（元）' : '每小时工资（元）' }}
        </label>
        <button
          v-if="settings.hideAmount && !amountEditing"
          type="button"
          class="amount-cover"
          @click="openAmountEdit"
        >
          {{ formatAmount(settings.amount, true, settings.hideAmountDigits) }}
          <span>点击编辑</span>
        </button>
        <input
          v-else
          ref="amountInput"
          v-model.number="settings.amount"
          type="number"
          min="0"
          step="100"
          @blur="amountEditing = false"
        />

        <div class="two-cols">
          <div>
            <label>上班时间</label>
            <input v-model="settings.startTime" type="time" />
          </div>
          <div>
            <label>下班时间</label>
            <input v-model="settings.endTime" type="time" />
          </div>
        </div>
        <p class="hint">上班到下班整段都计薪——午休也是在出卖时间。</p>

        <label>每周工作日</label>
        <div class="days">
          <button
            v-for="d in workdayOptions"
            :key="d.value"
            type="button"
            :class="{ selected: settings.workdays.includes(d.value) }"
            @click="toggleDay(d.value)"
          >
            {{ d.label }}
          </button>
        </div>

        <label class="check-row">
          <input v-model="settings.includeTodayAsWorkday" type="checkbox" />
          <span>将今天视为补班 / 上班日</span>
        </label>

        <label class="check-row">
          <input v-model="settings.hideAmount" type="checkbox" />
          <span>隐藏金额整数位（保留小数跳动，时钟上可点击切换）</span>
        </label>

        <label>隐藏位数（1–7，与真实金额无关）</label>
        <div class="segmented mask-digits">
          <button
            v-for="n in 7"
            :key="n"
            type="button"
            :class="{ selected: settings.hideAmountDigits === n }"
            @click="settings.hideAmountDigits = n"
          >
            {{ n }}
          </button>
        </div>
        <p class="hint">预览：{{ formatAmount(1234567.89, true, settings.hideAmountDigits) }}</p>

        <label>时钟透明度（{{ opacityPercent }}%）</label>
        <input
          v-model.number="opacityPercent"
          class="opacity-range"
          type="range"
          min="15"
          max="100"
          step="1"
        />
        <div class="opacity-presets segmented">
          <button type="button" :class="{ selected: opacityPercent === 35 }" @click="opacityPercent = 35">更透</button>
          <button type="button" :class="{ selected: opacityPercent === 48 }" @click="opacityPercent = 48">默认</button>
          <button type="button" :class="{ selected: opacityPercent === 70 }" @click="opacityPercent = 70">适中</button>
          <button type="button" :class="{ selected: opacityPercent === 100 }" @click="opacityPercent = 100">不透明</button>
        </div>
        <p class="hint">置顶时调低可透出下层内容；悬停或打开菜单时会略提高透明度，方便点选。</p>

        <p class="hint">提示：滚轮可缩放时钟大小；右键打开快捷菜单；拖动圆心区域移动窗口。</p>

        <div class="actions">
          <button class="primary" type="button" @click="saveAndReturn">保存设置</button>
          <button class="secondary" type="button" @click="reset">恢复默认</button>
        </div>
      </section>

      <section v-else class="panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">YOUR PAYDAY</div>
            <h1>收入统计</h1>
          </div>
          <button class="text-button" type="button" @click="go('clock')">返回时钟 ←</button>
        </div>

        <div class="stats-grid">
          <div class="stats-card">
            <span>今日实时收入</span>
            <strong>{{ formatMoney(snapshot.todayEarned, settings.currency, settings.hideAmount, settings.hideAmountDigits) }}</strong>
            <small>
              目标 {{ formatMoney(snapshot.todayTarget, settings.currency, settings.hideAmount, settings.hideAmountDigits) }}
              · 进度 {{ snapshot.todayProgress.toFixed(1) }}%
            </small>
          </div>
          <div class="stats-card">
            <span>本月累计收入</span>
            <strong>{{ formatMoney(snapshot.monthEarned, settings.currency, settings.hideAmount, settings.hideAmountDigits) }}</strong>
            <small>
              目标 {{ formatMoney(snapshot.monthTarget, settings.currency, settings.hideAmount, settings.hideAmountDigits) }}
              · 进度 {{ monthProgress.toFixed(1) }}% ·
              本月约 {{ snapshot.workdaysInMonth }} 个工作日
            </small>
          </div>
        </div>

        <div class="metrics stats-metrics">
          <div class="metric">
            <span>已工作</span>
            <strong>{{ formatDuration(snapshot.minutesWorked) }}</strong>
          </div>
          <div class="metric">
            <span>每分钟</span>
            <strong>{{ formatRate(snapshot.perMinute, settings.hideAmount, settings.hideAmountDigits) }}</strong>
          </div>
        </div>
      </section>
    </template>
  </main>
</template>

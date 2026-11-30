export type PayMode = 'monthly' | 'daily' | 'hourly'

export interface SalarySettings {
  mode: PayMode
  amount: number
  startTime: string
  endTime: string
  workdays: number[] // JS weekday: Sunday=0
  currency: string
  includeTodayAsWorkday: boolean
  /** Extra rest dates YYYY-MM-DD */
  extraOffDays: string[]
  /** Extra work / makeup dates YYYY-MM-DD */
  extraWorkDays: string[]
  setupDone: boolean
  /** Mask integer digits on clock; keep decimals visible for live tick. */
  hideAmount: boolean
  /** How many `*` to show when hidden (1–7), unrelated to real digit count. */
  hideAmountDigits: number
  /** Clock dial opacity 0.15–1 (CSS). Lower = more see-through when pinned. */
  opacity: number
}

export interface EarningsSnapshot {
  todayEarned: number
  todayTarget: number
  todayProgress: number
  monthEarned: number
  monthTarget: number
  minutesWorked: number
  minutesRemaining: number
  perMinute: number
  perSecond: number
  status: 'before' | 'working' | 'after' | 'off'
  clock: string
  isWorkday: boolean
  workdaysInMonth: number
}

export const DEFAULT_SETTINGS: SalarySettings = {
  mode: 'monthly',
  amount: 2000,
  startTime: '09:00',
  endTime: '18:00',
  workdays: [1, 2, 3, 4, 5],
  currency: 'CNY',
  includeTodayAsWorkday: false,
  extraOffDays: [],
  extraWorkDays: [],
  setupDone: false,
  hideAmount: false,
  hideAmountDigits: 4,
  opacity: 0.48
}

export const STORAGE_KEY = 'salary-clock-settings'

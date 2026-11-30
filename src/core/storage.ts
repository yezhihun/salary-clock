import { DEFAULT_SETTINGS, STORAGE_KEY, type SalarySettings } from './types'

export function loadSettings(): SalarySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<SalarySettings> & {
      breakStart?: string
      breakEnd?: string
    }
    const { breakStart: _b1, breakEnd: _b2, ...rest } = parsed
    const digits = Number(rest.hideAmountDigits ?? DEFAULT_SETTINGS.hideAmountDigits)
    // Old default 0.78 was too opaque; treat it as unset so new default applies.
    const rawOpacity = rest.opacity
    const opacity = Number(
      rawOpacity === 0.78 || rawOpacity === undefined ? DEFAULT_SETTINGS.opacity : rawOpacity
    )
    return {
      ...DEFAULT_SETTINGS,
      ...rest,
      workdays: rest.workdays ?? DEFAULT_SETTINGS.workdays,
      extraOffDays: rest.extraOffDays ?? [],
      extraWorkDays: rest.extraWorkDays ?? [],
      hideAmountDigits: Math.min(7, Math.max(1, Math.round(digits) || 4)),
      opacity: Math.min(1, Math.max(0.15, Number.isFinite(opacity) ? opacity : 0.48)),
      // Legacy saves without setupDone are treated as already configured.
      setupDone: rest.setupDone ?? true
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: SalarySettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

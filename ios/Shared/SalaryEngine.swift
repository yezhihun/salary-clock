import Foundation

enum SalaryEngine {
  private static let dayMinutes = 1440.0

  private static func toMinutes(_ hhmm: String) -> Double {
    let parts = hhmm.split(separator: ":").compactMap { Double($0) }
    let h = parts.first ?? 0
    let m = parts.count > 1 ? parts[1] : 0
    return h * 60 + m
  }

  private static func money(_ n: Double) -> Double {
    (n * 100).rounded() / 100
  }

  private static func dateKey(_ date: Date, calendar: Calendar = .current) -> String {
    let y = calendar.component(.year, from: date)
    let m = calendar.component(.month, from: date)
    let d = calendar.component(.day, from: date)
    return String(format: "%04d-%02d-%02d", y, m, d)
  }

  static func isWorkday(_ settings: SalarySettings, date: Date, calendar: Calendar = .current) -> Bool {
    if settings.includeTodayAsWorkday, dateKey(date, calendar: calendar) == dateKey(Date(), calendar: calendar) {
      return true
    }
    let weekday = calendar.component(.weekday, from: date) - 1 // Sunday = 0
    return settings.workdays.contains(weekday)
  }

  private static func intervals(_ settings: SalarySettings) -> (start: Double, end: Double, overnight: Bool) {
    let start = toMinutes(settings.startTime)
    var end = toMinutes(settings.endTime)
    let overnight = end <= start
    if overnight { end += dayMinutes }
    return (start, end, overnight)
  }

  static func workMinutes(_ settings: SalarySettings) -> Double {
    let x = intervals(settings)
    return max(1, x.end - x.start)
  }

  static func monthWorkdays(_ settings: SalarySettings, date: Date, calendar: Calendar = .current) -> Int {
    let y = calendar.component(.year, from: date)
    let m = calendar.component(.month, from: date)
    let days = calendar.range(of: .day, in: .month, for: date)?.count ?? 30
    var count = 0
    for d in 1...days {
      if let day = calendar.date(from: DateComponents(year: y, month: m, day: d)),
         isWorkday(settings, date: day, calendar: calendar) {
        count += 1
      }
    }
    return max(1, count)
  }

  static func dayTarget(_ settings: SalarySettings, date: Date, calendar: Calendar = .current) -> Double {
    let gross = workMinutes(settings)
    switch settings.mode {
    case .monthly:
      return settings.amount / Double(monthWorkdays(settings, date: date, calendar: calendar))
    case .daily:
      return settings.amount
    case .hourly:
      return settings.amount * (gross / 60)
    }
  }

  static func minuteRate(_ settings: SalarySettings, date: Date, calendar: Calendar = .current) -> Double {
    dayTarget(settings, date: date, calendar: calendar) / workMinutes(settings)
  }

  private static func timelineNow(_ settings: SalarySettings, now: Date, calendar: Calendar = .current) -> (nowMin: Double, shiftDate: Date) {
    let x = intervals(settings)
    let local = Double(calendar.component(.hour, from: now) * 60
      + calendar.component(.minute, from: now))
      + Double(calendar.component(.second, from: now)) / 60
      + Double(calendar.component(.nanosecond, from: now)) / 60_000_000_000

    if !x.overnight {
      let day = calendar.startOfDay(for: now)
      return (local, day)
    }
    if local < x.end - dayMinutes {
      let prev = calendar.date(byAdding: .day, value: -1, to: calendar.startOfDay(for: now)) ?? now
      return (local + dayMinutes, prev)
    }
    return (local, calendar.startOfDay(for: now))
  }

  private static func elapsedOnShift(_ settings: SalarySettings, nowMin: Double) -> (elapsed: Double, status: WorkStatus) {
    let x = intervals(settings)
    let gross = workMinutes(settings)
    if nowMin < x.start { return (0, .before) }
    if nowMin >= x.end { return (gross, .after) }
    let elapsed = min(max(nowMin - x.start, 0), gross)
    return (elapsed, .working)
  }

  static func snapshot(settings: SalarySettings, now: Date = Date(), calendar: Calendar = .current) -> EarningsSnapshot {
    let tl = timelineNow(settings, now: now, calendar: calendar)
    let workday = isWorkday(settings, date: tl.shiftDate, calendar: calendar)
    let gross = workMinutes(settings)
    let target = dayTarget(settings, date: tl.shiftDate, calendar: calendar)
    let rate = minuteRate(settings, date: tl.shiftDate, calendar: calendar)

    var elapsed = 0.0
    var status: WorkStatus = .off
    if !workday {
      status = .off
    } else {
      let result = elapsedOnShift(settings, nowMin: tl.nowMin)
      elapsed = result.elapsed
      status = result.status
    }
    if status == .off || status == .before { elapsed = 0 }

    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "zh_CN")
    formatter.dateFormat = "HH:mm:ss"

    return EarningsSnapshot(
      todayEarned: money(rate * elapsed),
      todayTarget: money(target),
      todayProgress: min(100, max(0, (elapsed / gross) * 100)),
      minutesRemaining: max(0, gross - elapsed),
      status: status,
      clock: formatter.string(from: now),
      isWorkday: workday
    )
  }
}

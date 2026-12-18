import Foundation

enum PayMode: String, Codable, CaseIterable, Identifiable {
  case monthly, daily, hourly
  var id: String { rawValue }
  var label: String {
    switch self {
    case .monthly: return "月薪"
    case .daily: return "日薪"
    case .hourly: return "时薪"
    }
  }
}

struct SalarySettings: Codable, Equatable, Hashable {
  var mode: PayMode
  var amount: Double
  var startTime: String
  var endTime: String
  /// JS weekday: Sunday = 0
  var workdays: [Int]
  var includeTodayAsWorkday: Bool
  var hideAmount: Bool
  var hideAmountDigits: Int

  /// Match desktop DEFAULT_SETTINGS.
  static let `default` = SalarySettings(
    mode: .monthly,
    amount: 2000,
    startTime: "09:00",
    endTime: "18:00",
    workdays: [1, 2, 3, 4, 5],
    includeTodayAsWorkday: false,
    hideAmount: false,
    hideAmountDigits: 4
  )
}

enum WorkStatus: String, Codable {
  case before, working, after, off

  var label: String {
    switch self {
    case .before: return "即将开工"
    case .working: return "正在搬砖"
    case .after: return "今日收工"
    case .off: return "今天休息"
    }
  }
}

struct EarningsSnapshot: Equatable {
  var todayEarned: Double
  var todayTarget: Double
  var todayProgress: Double
  var minutesRemaining: Double
  var status: WorkStatus
  var clock: String
  var isWorkday: Bool
}

/// Keep in sync with desktop `src/core/salary.ts` maskAmount / formatAmount.
enum MoneyFormat {
  static func clampMaskDigits(_ digits: Int) -> Int {
    min(7, max(1, digits))
  }

  /// Shared hide rule: N stars for integer, keep real fractional digits.
  static func maskAmount(_ value: Double, digits: Int = 4, fractionDigits: Int = 2) -> String {
    let n = clampMaskDigits(digits)
    let signed = value < 0 ? "-" : ""
    let fixed = String(format: "%.\(fractionDigits)f", abs(value))
    let dec: String
    if let dot = fixed.firstIndex(of: ".") {
      dec = String(fixed[fixed.index(after: dot)...])
    } else {
      dec = String(repeating: "0", count: fractionDigits)
    }
    return "\(signed)\(String(repeating: "*", count: n)).\(dec)"
  }

  static func displayAmount(_ value: Double, hidden: Bool, digits: Int) -> String {
    if hidden { return maskAmount(value, digits: digits, fractionDigits: 2) }
    // Match desktop: toLocaleString('zh-CN', min/maxFractionDigits: 2)
    let formatter = NumberFormatter()
    formatter.locale = Locale(identifier: "zh_CN")
    formatter.numberStyle = .decimal
    formatter.usesGroupingSeparator = true
    formatter.groupingSeparator = ","
    formatter.minimumFractionDigits = 2
    formatter.maximumFractionDigits = 2
    return formatter.string(from: NSNumber(value: value)) ?? String(format: "%.2f", value)
  }

  /// Compact Island trailing: never mutilate mask stars (no suffix truncate).
  static func compactIslandAmount(_ text: String) -> String {
    if text.contains("*") { return text }
    if text.count <= 8 { return text }
    // Visible long amounts: drop grouping commas first.
    let plain = text.replacingOccurrences(of: ",", with: "")
    if plain.count <= 8 { return plain }
    return String(plain.suffix(8))
  }

  static func duration(_ minutes: Double) -> String {
    let total = max(0, Int(ceil(minutes)))
    let h = total / 60
    let m = total % 60
    if h > 0 { return "\(h)小时\(m)分" }
    return "\(m)分钟"
  }

}

import ActivityKit
import Foundation

/// Shared between app + widget extension for Dynamic Island / Lock Screen Live Activity.
struct SalaryClockAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var amountText: String
    var statusLabel: String
    var remainText: String
    /// Full copy line (lock screen / expanded).
    var marqueeText: String
    /// Pre-sliced LED window for Dynamic Island compactLeading (always a short Text).
    var islandLeadingText: String
    var clock: String
    var todayProgress: Double
    /// Work window for system-driven ProgressView (updates without app).
    var shiftStart: Date
    var shiftEnd: Date
    var isWorking: Bool
  }

  var title: String
}

import ActivityKit
import Combine
import Foundation
import UIKit

@MainActor
final class LiveActivityManager: ObservableObject {
  @Published private(set) var isActive = false
  @Published var lastError: String?

  private var activity: Activity<SalaryClockAttributes>?
  private var activeSettings: SalarySettings = .default
  private var ticker: Task<Void, Never>?

  func start(settings: SalarySettings) {
    guard ActivityAuthorizationInfo().areActivitiesEnabled else {
      lastError = "系统未开启实时活动，请到「设置 → 薪时钟 → 实时活动」打开。"
      return
    }

    end()
    activeSettings = settings

    let attributes = SalaryClockAttributes(title: "薪时钟")
    let state = makeState(now: Date())

    do {
      let activity = try Activity.request(
        attributes: attributes,
        content: .init(state: state, staleDate: Date().addingTimeInterval(120)),
        pushType: nil
      )
      self.activity = activity
      isActive = true
      lastError = nil
      BackgroundKeepAlive.shared.start()
      startTicker()
    } catch {
      lastError = "启动灵动岛失败：\(error.localizedDescription)"
      isActive = false
    }
  }

  func update(settings: SalarySettings? = nil) {
    if let settings { activeSettings = settings }
    pushState()
  }

  func noteAppBackgrounded() {
    BackgroundKeepAlive.shared.beginTask()
  }

  func end() {
    ticker?.cancel()
    ticker = nil
    BackgroundKeepAlive.shared.stop()

    let current = activity
    activity = nil
    isActive = false
    guard let current else { return }
    Task {
      await current.end(nil, dismissalPolicy: .immediate)
    }
  }

  private func startTicker() {
    ticker?.cancel()
    // 0.25s so LED window advances ~1 character per tick at 4 chars/sec.
    ticker = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(nanoseconds: 250_000_000)
        guard !Task.isCancelled else { break }
        await MainActor.run {
          self?.pushState()
        }
      }
    }
  }

  private func pushState() {
    guard let activity else { return }
    let state = makeState(now: Date())
    Task {
      await activity.update(
        .init(state: state, staleDate: Date().addingTimeInterval(120))
      )
    }
  }

  private func makeState(now: Date) -> SalaryClockAttributes.ContentState {
    let snap = SalaryEngine.snapshot(settings: activeSettings, now: now)
    let hidden = activeSettings.hideAmount
    let window = shiftWindow(settings: activeSettings, now: now)
    let remain = snap.status == .working
      ? "距离下班还有 \(MoneyFormat.duration(snap.minutesRemaining))"
      : snap.status.label
    let full = IslandCopy.fullLine(snapshot: snap, now: now)

    return SalaryClockAttributes.ContentState(
      amountText: MoneyFormat.displayAmount(
        snap.todayEarned,
        hidden: hidden,
        digits: activeSettings.hideAmountDigits
      ),
      statusLabel: snap.status.label,
      remainText: remain,
      marqueeText: full,
      islandLeadingText: IslandCopy.window(
        full: full,
        now: now,
        charsPerSecond: 4,
        visibleChars: 12
      ),
      clock: snap.clock,
      todayProgress: snap.todayProgress,
      shiftStart: window.start,
      shiftEnd: window.end,
      isWorking: snap.status == .working
    )
  }

  private func shiftWindow(settings: SalarySettings, now: Date) -> (start: Date, end: Date) {
    let calendar = Calendar.current
    let day = calendar.startOfDay(for: now)
    let startParts = settings.startTime.split(separator: ":").compactMap { Int($0) }
    let endParts = settings.endTime.split(separator: ":").compactMap { Int($0) }
    let start = calendar.date(
      byAdding: DateComponents(hour: startParts.first ?? 9, minute: startParts.count > 1 ? startParts[1] : 0),
      to: day
    ) ?? day
    var end = calendar.date(
      byAdding: DateComponents(hour: endParts.first ?? 18, minute: endParts.count > 1 ? endParts[1] : 0),
      to: day
    ) ?? day.addingTimeInterval(9 * 3600)
    if end <= start {
      end = end.addingTimeInterval(24 * 3600)
    }
    return (start, end)
  }
}

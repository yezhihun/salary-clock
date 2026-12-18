import Foundation

/// Keep slogans in sync with desktop `src/core/copy.ts`.
enum SalaryCopy {
  private static let lines: [WorkStatus: [String]] = [
    .before: [
      "工资还没开始跑，建议先把咖啡续上。",
      "老板还没上线，你的收入也还没上线。",
      "今日第一笔收入即将到账，准备就绪。"
    ],
    .working: [
      "老板的饼还没熟，你的钱已经熟了。",
      "工作可以摸鱼，工资不能停。",
      "你的时间正在变现，请勿随意浪费在无效会议上。",
      "每一分钟，都在兑现你的价值。",
      "生命在流逝，工资在缓慢到账。",
      "午休也在卖时间，时钟不会停。"
    ],
    .after: [
      "今日交易结束，恭喜成功出售部分人生。",
      "下班了！老板暂时失去对你的使用权。",
      "今日搬砖进度 100%，准点收工。"
    ],
    .off: [
      "今天不搬砖，薪时钟也要休息。",
      "休息不是偷懒，是给明天的自己续费。",
      "非工作日，收入暂停积累。"
    ]
  ]

  static func slogan(snapshot: EarningsSnapshot, now: Date = Date()) -> String {
    if snapshot.status == .working {
      if snapshot.todayProgress >= 90 { return "胜利就在眼前，再坚持一会儿。" }
      if snapshot.todayProgress >= 50, snapshot.todayProgress < 55 {
        return "今天已经完成一半，继续稳住。"
      }
      let weekday = Calendar.current.component(.weekday, from: now) // 1=Sun
      if weekday == 6, snapshot.todayProgress > 70 {
        return "再坚持一天，老板就暂时失去你了。"
      }
    }
    let options = lines[snapshot.status] ?? lines[.working]!
    let day = Calendar.current.component(.day, from: now)
    let index = (day + Int(snapshot.todayProgress)) % options.count
    return options[index]
  }

  /// RTL marquee: 距离下班 + slogan (same as desktop getMarqueeText).
  /// Remain text uses whole minutes so the string stays stable within a minute
  /// (avoids restarting the marquee animation every second).
  static func marqueeText(snapshot: EarningsSnapshot, now: Date = Date()) -> String {
    let quote = slogan(snapshot: snapshot, now: now)
    let head: String
    switch snapshot.status {
    case .working:
      head = "距离下班还有 \(MoneyFormat.duration(floor(snapshot.minutesRemaining)))"
    case .before:
      head = "距离上班不远了"
    case .after:
      head = "今日已收工"
    case .off:
      head = "今天休息"
    }
    return "\(head)  ·  \(quote)"
  }
}

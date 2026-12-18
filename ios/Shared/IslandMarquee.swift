import SwiftUI
import UIKit

/// App / lock-screen marquee (SwiftUI). Dynamic Island compact uses `IslandCopy.window`
/// instead — TimelineView animations are unreliable there.
struct IslandMarquee: View {
  let text: String
  var width: CGFloat? = nil
  var fontSize: CGFloat = 12
  var speed: CGFloat = 30

  private let gap: CGFloat = 36

  private var label: String {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
    return t.isEmpty ? "薪时钟" : t
  }

  private var loop: CGFloat {
    max(Self.measure(label, fontSize: fontSize) + gap, 1)
  }

  var body: some View {
    Group {
      if let width {
        lane(viewport: width)
          .frame(width: width, height: 20, alignment: .leading)
      } else {
        GeometryReader { geo in
          lane(viewport: max(geo.size.width, 1))
        }
        .frame(maxWidth: .infinity)
        .frame(height: 20)
      }
    }
    .clipped()
  }

  private func lane(viewport: CGFloat) -> some View {
    let cycle = loop
    return TimelineView(.periodic(from: .now, by: 1.0 / 30.0)) { context in
      let traveled = CGFloat(context.date.timeIntervalSinceReferenceDate) * speed
      let x = -traveled.truncatingRemainder(dividingBy: cycle)
      HStack(spacing: gap) {
        segment
        segment
      }
      .offset(x: x)
      .frame(width: viewport, alignment: .leading)
      .clipped()
    }
  }

  private var segment: some View {
    Text(label)
      .font(.system(size: fontSize, weight: .semibold, design: .rounded))
      .foregroundStyle(Color(red: 0.72, green: 0.96, blue: 0.47))
      .fixedSize(horizontal: true, vertical: false)
      .lineLimit(1)
  }

  private static func measure(_ string: String, fontSize: CGFloat) -> CGFloat {
    let base = UIFont.systemFont(ofSize: fontSize, weight: .semibold)
    let font: UIFont
    if let rounded = base.fontDescriptor.withDesign(.rounded) {
      font = UIFont(descriptor: rounded, size: fontSize)
    } else {
      font = base
    }
    return ceil((string as NSString).size(withAttributes: [.font: font]).width)
  }
}

/// Live Activity–safe “LED” marquee: shift a fixed character window each update.
/// Renders as a normal `Text` — always visible on Dynamic Island compact.
enum IslandCopy {
  static func fullLine(snapshot: EarningsSnapshot, now: Date = Date()) -> String {
    SalaryCopy.marqueeText(snapshot: snapshot, now: now) + "   "
  }

  /// Visible slice that advances over time (looping).
  static func window(
    full: String,
    now: Date = Date(),
    charsPerSecond: Double = 4,
    visibleChars: Int = 11
  ) -> String {
    let source = full.isEmpty ? "薪时钟   " : full
    let chars = Array(source)
    guard !chars.isEmpty else { return "薪时钟" }
    let n = chars.count
    let start = Int(now.timeIntervalSinceReferenceDate * charsPerSecond) % n
    var out = String()
    out.reserveCapacity(visibleChars)
    for i in 0..<visibleChars {
      out.append(chars[(start + i) % n])
    }
    return out
  }
}

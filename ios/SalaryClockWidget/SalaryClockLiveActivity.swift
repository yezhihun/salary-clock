import ActivityKit
import SwiftUI
import WidgetKit

struct SalaryClockLiveActivity: Widget {
  private let accent = Color(red: 0.72, green: 0.96, blue: 0.47)

  var body: some WidgetConfiguration {
    ActivityConfiguration(for: SalaryClockAttributes.self) { context in
      lockScreenView(context: context)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.statusLabel)
              .font(.caption2.weight(.semibold))
              .foregroundStyle(Color(red: 0.72, green: 0.82, blue: 0.74))
            Text("今日已赚")
              .font(.caption2)
              .foregroundStyle(.secondary)
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text(String(format: "%.0f%%", context.state.todayProgress))
            .font(.title3.weight(.bold).monospacedDigit())
            .foregroundStyle(accent)
        }
        DynamicIslandExpandedRegion(.center) {
          Text(context.state.amountText)
            .font(.title2.weight(.bold).monospacedDigit())
            .foregroundStyle(accent)
            .minimumScaleFactor(0.6)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 6) {
            IslandMarquee(text: context.state.marqueeText, width: nil, fontSize: 12, speed: 30)
              .frame(height: 18)

            if context.state.isWorking {
              ProgressView(
                timerInterval: context.state.shiftStart...context.state.shiftEnd,
                countsDown: false
              )
              .tint(accent)
            } else {
              ProgressView(value: min(max(context.state.todayProgress, 0), 100), total: 100)
                .tint(accent)
            }

            HStack {
              Text(context.state.remainText)
              Spacer()
              Text(context.state.clock)
                .font(.caption.monospacedDigit())
            }
            .font(.caption)
            .foregroundStyle(.secondary)
          }
        }
      } compactLeading: {
        // Plain Text only — no TimelineView / UIView (those fail on Island compact).
        // islandLeadingText is a sliding character window → reads as RTL scroll.
        Text(context.state.islandLeadingText)
          .font(.system(size: 12, weight: .semibold, design: .rounded))
          .foregroundStyle(accent)
          .lineLimit(1)
          .minimumScaleFactor(0.85)
          .frame(minWidth: 100, idealWidth: 140, maxWidth: 180, alignment: .leading)
          .contentTransition(.identity)
      } compactTrailing: {
        Text(MoneyFormat.compactIslandAmount(context.state.amountText))
          .font(.system(size: 14, weight: .bold, design: .rounded).monospacedDigit())
          .foregroundStyle(accent)
          .frame(minWidth: 54, alignment: .trailing)
          .contentTransition(.identity)
      } minimal: {
        Text("¥")
          .font(.caption.weight(.bold))
          .foregroundStyle(accent)
      }
      .keylineTint(accent)
    }
  }

  private func lockScreenView(context: ActivityViewContext<SalaryClockAttributes>) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        Circle()
          .fill(accent)
          .frame(width: 7, height: 7)
        Text(context.state.statusLabel)
          .font(.caption.weight(.semibold))
        Spacer()
        Text(context.state.clock)
          .font(.caption.monospacedDigit())
          .foregroundStyle(.secondary)
      }

      Text(context.state.amountText)
        .font(.system(size: 28, weight: .bold, design: .rounded).monospacedDigit())
        .foregroundStyle(accent)

      IslandMarquee(text: context.state.marqueeText, width: nil, fontSize: 13, speed: 30)
        .frame(height: 20)

      if context.state.isWorking {
        ProgressView(
          timerInterval: context.state.shiftStart...context.state.shiftEnd,
          countsDown: false
        )
        .tint(accent)
      } else {
        ProgressView(value: min(max(context.state.todayProgress, 0), 100), total: 100)
          .tint(accent)
      }

      Text(context.state.remainText)
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .padding(16)
    .activityBackgroundTint(Color(red: 0.07, green: 0.1, blue: 0.08).opacity(0.92))
    .activitySystemActionForegroundColor(.white)
  }
}

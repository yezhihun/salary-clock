import Combine
import SwiftUI

struct ContentView: View {
  @EnvironmentObject private var store: SettingsStore
  @EnvironmentObject private var live: LiveActivityManager
  @Environment(\.scenePhase) private var scenePhase
  @State private var now = Date()
  @State private var amountEditing = false
  @FocusState private var amountFocused: Bool

  private let timer = Timer.publish(every: 0.25, on: .main, in: .common).autoconnect()

  private var snap: EarningsSnapshot {
    SalaryEngine.snapshot(settings: store.settings, now: now)
  }

  private var hideMoney: Bool { store.settings.hideAmount }
  private var maskDigits: Int { store.settings.hideAmountDigits }

  private let cardBg = Color(red: 0.08, green: 0.11, blue: 0.09)
  private let cardStroke = Color(red: 0.16, green: 0.23, blue: 0.18)
  private let accent = Color(red: 0.72, green: 0.96, blue: 0.47)

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 16) {
          heroCard
          liveControls
          settingsForm
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .background(Color(red: 0.05, green: 0.08, blue: 0.06).ignoresSafeArea())
      .navigationTitle("薪时钟 · 灵动岛")
      .navigationBarTitleDisplayMode(.inline)
      .onReceive(timer) { now = $0 }
      .onChange(of: store.settings) { settings in
        if live.isActive { live.update(settings: settings) }
      }
      .onChange(of: scenePhase) { phase in
        guard live.isActive else { return }
        switch phase {
        case .active:
          // Push latest settings (incl. hide toggle) when returning.
          live.update(settings: store.settings)
        case .inactive, .background:
          live.noteAppBackgrounded()
          // Sync once more so Island reflects current hideAmount (no force-mask).
          live.update(settings: store.settings)
        @unknown default:
          break
        }
      }
      .onChange(of: amountFocused) { focused in
        if !focused { amountEditing = false }
      }
    }
  }

  private var heroCard: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        Circle()
          .fill(Color(red: 0.65, green: 0.95, blue: 0.38))
          .frame(width: 8, height: 8)
        Text(snap.status.label)
          .font(.subheadline.weight(.semibold))
          .foregroundStyle(Color(red: 0.72, green: 0.82, blue: 0.74))
        Spacer(minLength: 8)
        Text(snap.clock)
          .font(.system(.subheadline, design: .monospaced))
          .foregroundStyle(.secondary)
      }

      Text("今日已赚")
        .font(.caption)
        .foregroundStyle(.secondary)

      Text(MoneyFormat.displayAmount(
        snap.todayEarned,
        hidden: hideMoney,
        digits: maskDigits
      ))
      .font(.system(size: 40, weight: .bold, design: .rounded).monospacedDigit())
      .foregroundStyle(accent)
      .contentTransition(.numericText())
      .onTapGesture { store.settings.hideAmount.toggle() }

      ProgressView(value: snap.todayProgress, total: 100)
        .tint(accent)

      IslandMarquee(
        text: SalaryCopy.marqueeText(snapshot: snap, now: now),
        width: nil,
        fontSize: 12,
        speed: 28
      )
    }
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(RoundedRectangle(cornerRadius: 16).fill(cardBg))
    .overlay(RoundedRectangle(cornerRadius: 16).stroke(cardStroke, lineWidth: 1))
  }

  private var liveControls: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text("灵动岛 / 实时活动")
        .font(.headline)

      Text("灵动岛左侧滚动文案；金额是否打码只跟下方「隐藏金额」开关，退出不会强制隐藏。")
        .font(.caption)
        .foregroundStyle(.secondary)
        .fixedSize(horizontal: false, vertical: true)

      HStack(spacing: 10) {
        Button {
          live.start(settings: store.settings)
        } label: {
          Label(live.isActive ? "刷新中…" : "开始搬砖", systemImage: "dot.radiowaves.left.and.right")
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.borderedProminent)
        .tint(Color(red: 0.45, green: 0.75, blue: 0.25))
        .disabled(live.isActive)

        Button(role: .destructive) {
          live.end()
        } label: {
          Label("结束", systemImage: "stop.circle")
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.bordered)
        .disabled(!live.isActive)
      }

      if let err = live.lastError {
        Text(err)
          .font(.caption)
          .foregroundStyle(.orange)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(.vertical, 4)
  }

  private var settingsForm: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text("工资设置")
        .font(.headline)

      Picker("计薪方式", selection: $store.settings.mode) {
        ForEach(PayMode.allCases) { mode in
          Text(mode.label).tag(mode)
        }
      }
      .pickerStyle(.segmented)

      VStack(alignment: .leading, spacing: 6) {
        Text(store.settings.mode.label)
          .font(.caption)
          .foregroundStyle(.secondary)
        if hideMoney && !amountEditing {
          Button {
            amountEditing = true
            amountFocused = true
          } label: {
            HStack {
              Text(MoneyFormat.displayAmount(
                store.settings.amount,
                hidden: true,
                digits: maskDigits
              ))
              .font(.title3.monospacedDigit().weight(.bold))
              .foregroundStyle(accent)
              Spacer()
              Text("点击编辑")
                .font(.caption)
                .foregroundStyle(.secondary)
            }
            .padding(12)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.black.opacity(0.25)))
          }
          .buttonStyle(.plain)
        } else {
          TextField("金额", value: $store.settings.amount, format: .number)
            .keyboardType(.decimalPad)
            .focused($amountFocused)
            .padding(12)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.black.opacity(0.25)))
            .onSubmit {
              amountEditing = false
              amountFocused = false
            }
        }
      }

      HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 6) {
          Text("上班")
            .font(.caption)
            .foregroundStyle(.secondary)
          TextField("09:00", text: $store.settings.startTime)
            .textInputAutocapitalization(.never)
            .padding(10)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.black.opacity(0.25)))
        }
        .frame(maxWidth: .infinity, alignment: .leading)

        VStack(alignment: .leading, spacing: 6) {
          Text("下班")
            .font(.caption)
            .foregroundStyle(.secondary)
          TextField("18:00", text: $store.settings.endTime)
            .textInputAutocapitalization(.never)
            .padding(10)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.black.opacity(0.25)))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }

      VStack(alignment: .leading, spacing: 10) {
        HStack {
          Text("隐藏金额整数位")
            .font(.body)
            .lineLimit(1)
            .minimumScaleFactor(0.85)
          Spacer(minLength: 8)
          Toggle("", isOn: $store.settings.hideAmount)
            .labelsHidden()
        }

        HStack {
          Text("隐藏位数")
          Spacer(minLength: 8)
          Stepper(
            value: $store.settings.hideAmountDigits,
            in: 1...7
          ) {
            Text("\(store.settings.hideAmountDigits)")
              .font(.body.monospacedDigit().weight(.semibold))
              .foregroundStyle(accent)
              .frame(minWidth: 24, alignment: .trailing)
          }
        }

        Text("预览 \(MoneyFormat.displayAmount(1234567.89, hidden: true, digits: maskDigits))")
          .font(.caption.monospacedDigit())
          .foregroundStyle(.secondary)

        HStack {
          Text("将今天视为上班日")
            .font(.body)
            .lineLimit(1)
            .minimumScaleFactor(0.85)
          Spacer(minLength: 8)
          Toggle("", isOn: $store.settings.includeTodayAsWorkday)
            .labelsHidden()
        }
      }
    }
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(RoundedRectangle(cornerRadius: 16).fill(cardBg))
    .overlay(RoundedRectangle(cornerRadius: 16).stroke(cardStroke, lineWidth: 1))
  }
}

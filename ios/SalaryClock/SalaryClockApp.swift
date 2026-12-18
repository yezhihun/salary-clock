import SwiftUI

@main
struct SalaryClockApp: App {
  @StateObject private var store = SettingsStore()
  @StateObject private var live = LiveActivityManager()

  var body: some Scene {
    WindowGroup {
      ContentView()
        .environmentObject(store)
        .environmentObject(live)
        .preferredColorScheme(.dark)
    }
  }
}

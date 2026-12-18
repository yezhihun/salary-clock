import Foundation
import Combine

@MainActor
final class SettingsStore: ObservableObject {
  @Published var settings: SalarySettings {
    didSet { save() }
  }

  /// Bumped to reset mistaken default amount 20000 → 2000 (match desktop).
  private let key = "salary-clock-ios-settings-v2"

  init() {
    if let data = UserDefaults.standard.data(forKey: key),
       let decoded = try? JSONDecoder().decode(SalarySettings.self, from: data) {
      settings = decoded
    } else {
      settings = .default
    }
  }

  private func save() {
    if let data = try? JSONEncoder().encode(settings) {
      UserDefaults.standard.set(data, forKey: key)
    }
  }
}

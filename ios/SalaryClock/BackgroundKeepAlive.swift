import AVFoundation
import Foundation
import UIKit

/// Keeps the process awake so Live Activity can receive local `activity.update` every second
/// after the user leaves the app. (Dynamic Island will not run TimelineView/your code by itself.)
@MainActor
final class BackgroundKeepAlive {
  static let shared = BackgroundKeepAlive()

  private var player: AVAudioPlayer?
  private var bgTask: UIBackgroundTaskIdentifier = .invalid

  func start() {
    activateSession()
    startSilentPlayer()
    beginTask()
  }

  func stop() {
    player?.stop()
    player = nil
    endTask()
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  func beginTask() {
    endTask()
    bgTask = UIApplication.shared.beginBackgroundTask(withName: "salary-clock-live") { [weak self] in
      self?.endTask()
    }
  }

  private func endTask() {
    guard bgTask != .invalid else { return }
    UIApplication.shared.endBackgroundTask(bgTask)
    bgTask = .invalid
  }

  private func activateSession() {
    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
      try session.setActive(true)
    } catch {
      // Keep-alive is best-effort; Live Activity still works in foreground.
    }
  }

  private func startSilentPlayer() {
    guard
      let url = Bundle.main.url(forResource: "silence", withExtension: "wav"),
      let audio = try? AVAudioPlayer(contentsOf: url)
    else { return }
    audio.numberOfLoops = -1
    audio.volume = 0.001
    audio.prepareToPlay()
    audio.play()
    player = audio
  }
}

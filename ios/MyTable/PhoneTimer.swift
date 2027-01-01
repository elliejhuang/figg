import AlarmKit
import CryptoKit
import SwiftUI
import UIKit
import UserNotifications

/// Cooking timers that ring with the phone locked or Figg closed.
///
/// The page keeps the timer and rings by itself while it's on screen. This sets a real alarm for just after that, and takes it
/// back if Figg is on screen when the time comes. So only one of the two rings, and if the app is asleep, closed or gone,
/// the alarm is already with the system. On iOS 26 it's an alarm, which the Silent switch and Focus don't mute. Before that,
/// it's a notification, which they do.
@MainActor
final class PhoneTimer {
    static let shared = PhoneTimer()

    private struct Want: Equatable {
        let at: Date
        let title: String
    }
    /// What the page last asked for. A missing key means no alarm.
    private var wanted: [String: Want] = [:]
    /// What the system has, kept across launches so the same timer isn't set twice.
    private var made: [String: Double] {
        get { UserDefaults.standard.dictionary(forKey: "phone-timers") as? [String: Double] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: "phone-timers") }
    }
    private var working: Set<String> = []
    private var watches: [String: Timer] = [:]
    private var replies: [String: [(String) -> Void]] = [:]
    /// The alarm is this much later than the page's own ring.
    private let after: TimeInterval = 2

    /// Whether the page is there to ring by itself.
    var pageCanRing: () -> Bool = { false }

    /// `done` hears "alarm", "notification" (the Silent switch mutes it), "denied" or "cleared".
    func setTimer(key: String, at: Date, title: String, done: @escaping (String) -> Void) {
        guard at > Date() else { return done("cleared") }
        wanted[key] = Want(at: at, title: title)
        replies[key, default: []].append(done)
        watches[key]?.invalidate()
        let watch = Timer(fire: at, interval: 0, repeats: false) { _ in
            MainActor.assumeIsolated { PhoneTimer.shared.timeIsUp(key, at: at) }
        }
        RunLoop.main.add(watch, forMode: .common)
        watches[key] = watch
        settle(key)
    }

    func clear(key: String) {
        wanted[key] = nil
        watches.removeValue(forKey: key)?.invalidate()
        settle(key)
    }

    /// Runs only if the app is awake. Woken late, it's after the alarm and too late to take back.
    private func timeIsUp(_ key: String, at: Date) {
        watches[key] = nil
        guard wanted[key]?.at == at, Date().timeIntervalSince(at) < after else { return }
        guard UIApplication.shared.applicationState == .active, pageCanRing() else { return }
        clear(key: key)
    }

    /// Setting and clearing take a moment each, and she may change her mind meanwhile: one at a time for each timer, until what
    /// the system has is what she last asked for.
    private func settle(_ key: String) {
        guard !working.contains(key) else { return }
        working.insert(key)
        Task {
            var how = "cleared"
            var tries = 0
            while tries < 6 {
                tries += 1
                let want = wanted[key]
                if let want {
                    if made[key] == want.at.timeIntervalSince1970 {
                        how = UserDefaults.standard.string(forKey: "phone-timer-how") ?? "alarm"
                    } else {
                        remove(key)
                        how = await add(key, want)
                        if how == "denied" {
                            made[key] = nil
                        } else {
                            made[key] = want.at.timeIntervalSince1970
                            UserDefaults.standard.set(how, forKey: "phone-timer-how")
                        }
                    }
                } else {
                    how = "cleared"
                    // Not only when one is known to be set: a stray alarm is worse than an extra cancel.
                    remove(key)
                    made[key] = nil
                }
                if wanted[key] == want { break }
            }
            working.remove(key)
            replies.removeValue(forKey: key)?.forEach { $0(how) }
        }
    }

    /// The same id for the same meal every time, so an alarm can always be found again.
    private func id(_ key: String) -> UUID {
        let b = Array(Insecure.MD5.hash(data: Data("figg-timer-\(key)".utf8)))
        return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
    }

    private func remove(_ key: String) {
        if #available(iOS 26.0, *) {
            // One that's ringing is stopped, one still to come is cancelled.
            try? AlarmManager.shared.stop(id: id(key))
            try? AlarmManager.shared.cancel(id: id(key))
        }
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [id(key).uuidString])
        center.removeDeliveredNotifications(withIdentifiers: [id(key).uuidString])
    }

    private func add(_ key: String, _ want: Want) async -> String {
        let fire = want.at.addingTimeInterval(after)
        if #available(iOS 26.0, *) {
            guard (try? await AlarmManager.shared.requestAuthorization()) == .authorized else { return "denied" }
            // She may have been asked for permission for longer than the timer runs.
            guard fire > Date() else { return "denied" }
            let words = LocalizedStringResource(stringLiteral: want.title.isEmpty ? "Time's up" : "Time's up: \(want.title)")
            let alert: AlarmPresentation.Alert
            if #available(iOS 26.1, *) {
                alert = AlarmPresentation.Alert(title: words)
            } else {
                alert = AlarmPresentation.Alert(title: words, stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.fill"))
            }
            let look = AlarmAttributes<CookingTimer>(presentation: AlarmPresentation(alert: alert), metadata: CookingTimer(), tintColor: Color(red: 0.36, green: 0.23, blue: 0.43))
            let alarm = AlarmManager.AlarmConfiguration<CookingTimer>(schedule: .fixed(fire), attributes: look)
            return (try? await AlarmManager.shared.schedule(id: id(key), configuration: alarm)) == nil ? "denied" : "alarm"
        }
        let center = UNUserNotificationCenter.current()
        guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return "denied" }
        let wait = fire.timeIntervalSinceNow
        guard wait > 0 else { return "denied" }
        let content = UNMutableNotificationContent()
        content.title = "Time's up"
        content.body = want.title
        content.sound = .default
        content.interruptionLevel = .active
        let request = UNNotificationRequest(identifier: id(key).uuidString, content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: wait, repeats: false))
        return (try? await center.add(request)) == nil ? "denied" : "notification"
    }
}

@available(iOS 26.0, *)
private nonisolated struct CookingTimer: AlarmMetadata {}

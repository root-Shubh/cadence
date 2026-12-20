import Capacitor
import CoreMotion

/// Raw iOS step data for the web layer (STEPW-73). CoreMotion keeps about a week of step history,
/// so it can answer "steps since midnight" directly and nothing needs to run in the background.
@objc(StepCounterPlugin)
public class StepCounterPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StepCounterPlugin"
    public let jsName = "StepCounter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readRaw", returnType: CAPPluginReturnPromise),
    ]

    private let pedometer = CMPedometer()

    private func status() -> String {
        if !CMPedometer.isStepCountingAvailable() { return "unsupported" }
        switch CMPedometer.authorizationStatus() {
        case .authorized: return "granted"
        case .denied, .restricted: return "denied"
        default: return "prompt"
        }
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": CMPedometer.isStepCountingAvailable()])
    }

    @objc func checkPermission(_ call: CAPPluginCall) {
        call.resolve(["status": status()])
    }

    /// iOS has no separate permission call: the first query shows the Motion & Fitness prompt.
    @objc func requestPermission(_ call: CAPPluginCall) {
        guard CMPedometer.isStepCountingAvailable() else { return call.resolve(["status": "unsupported"]) }
        let now = Date()
        pedometer.queryPedometerData(from: now.addingTimeInterval(-60), to: now) { [weak self] _, _ in
            call.resolve(["status": self?.status() ?? "denied"])
        }
    }

    /// Nothing to start: CoreMotion records in the background on its own.
    @objc func start(_ call: CAPPluginCall) { call.resolve() }
    @objc func stop(_ call: CAPPluginCall) { call.resolve() }

    @objc func readRaw(_ call: CAPPluginCall) {
        guard CMPedometer.isStepCountingAvailable() else { return call.reject("No step counter on this device") }
        let now = Date()
        let calendar = Calendar.current
        let midnight = calendar.startOfDay(for: now)
        pedometer.queryPedometerData(from: midnight, to: now) { [weak self] data, error in
            if let error = error { return call.reject(error.localizedDescription) }
            let today = data?.numberOfSteps.intValue ?? 0
            self?.history(now: now, calendar: calendar) { days in
                call.resolve(["mode": "sinceMidnight", "steps": today, "days": days])
            }
        }
    }

    /// The last seven days, one query per hour. Each hour is filed under its first five-minute slot.
    private func history(now: Date, calendar: Calendar, done: @escaping ([[String: Any]]) -> Void) {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.calendar = Calendar(identifier: .gregorian)
        format.dateFormat = "yyyy-MM-dd"

        let group = DispatchGroup()
        let lock = NSLock()
        var hours: [String: [Int: Int]] = [:]
        let midnight = calendar.startOfDay(for: now)
        for back in 0..<7 {
            guard let day = calendar.date(byAdding: .day, value: -back, to: midnight) else { continue }
            let key = format.string(from: day)
            for hour in 0..<24 {
                guard let from = calendar.date(byAdding: .hour, value: hour, to: day), from < now else { continue }
                let to = min(from.addingTimeInterval(3600), now)
                group.enter()
                pedometer.queryPedometerData(from: from, to: to) { data, _ in
                    if let steps = data?.numberOfSteps.intValue, steps > 0 {
                        lock.lock()
                        hours[key, default: [:]][hour] = steps
                        lock.unlock()
                    }
                    group.leave()
                }
            }
        }
        group.notify(queue: .main) {
            done(hours.map { key, byHour in
                [
                    "dateIso": key,
                    "steps": byHour.values.reduce(0, +),
                    "slots": byHour.map { [$0.key * 12, $0.value] },
                ]
            })
        }
    }
}

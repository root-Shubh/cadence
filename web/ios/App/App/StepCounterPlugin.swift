import Capacitor
import CoreMotion

/// Raw iOS step data for the web layer (STEPW-73). CoreMotion keeps about a week of step history,
/// so it can answer "steps since midnight" directly and nothing needs to run in the background.
///
/// NOT COMPILED OR RUN in the session that wrote it (no Xcode there). Treat as a first draft to
/// build and check on a device. See web/native/README.md.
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
        let midnight = Calendar.current.startOfDay(for: now)
        pedometer.queryPedometerData(from: midnight, to: now) { data, error in
            if let error = error { return call.reject(error.localizedDescription) }
            call.resolve(["mode": "sinceMidnight", "steps": data?.numberOfSteps.intValue ?? 0])
        }
    }
}

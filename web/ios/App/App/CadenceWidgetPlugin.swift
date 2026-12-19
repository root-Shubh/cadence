import Capacitor
import WidgetKit

/// Receives the widget text from the web layer and refreshes the widget. The app and the widget
/// share data through an App Group; replace the group id below with yours.
/// NOT COMPILED OR RUN; see web/native/README.md.
@objc(CadenceWidgetPlugin)
public class CadenceWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CadenceWidgetPlugin"
    public let jsName = "CadenceWidget"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)]

    static let appGroup = "group.com.example.cadence"

    @objc func update(_ call: CAPPluginCall) {
        guard let defaults = UserDefaults(suiteName: Self.appGroup) else { return call.reject("App Group is not set up") }
        defaults.set(call.getString("title") ?? "", forKey: "title")
        defaults.set(call.getString("subtitle") ?? "", forKey: "subtitle")
        defaults.set(call.getDouble("progress") ?? 0, forKey: "progress")
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }
}

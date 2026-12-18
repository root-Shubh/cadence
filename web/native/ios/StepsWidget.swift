import SwiftUI
import WidgetKit

/// Home Screen and Lock Screen widget (a Widget Extension target). Shows what the web layer sent.
/// NOT COMPILED OR RUN; see web/native/README.md.
struct StepsEntry: TimelineEntry {
    let date: Date
    let title: String
    let subtitle: String
    let progress: Double
}

struct StepsProvider: TimelineProvider {
    private func current() -> StepsEntry {
        let d = UserDefaults(suiteName: "group.com.example.cadence")
        return StepsEntry(
            date: Date(),
            title: d?.string(forKey: "title") ?? "Cadence",
            subtitle: d?.string(forKey: "subtitle") ?? "Open Cadence to start",
            progress: d?.double(forKey: "progress") ?? 0
        )
    }
    func placeholder(in context: Context) -> StepsEntry { StepsEntry(date: Date(), title: "5,000 steps", subtitle: "50% of 10,000", progress: 0.5) }
    func getSnapshot(in context: Context, completion: @escaping (StepsEntry) -> Void) { completion(current()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<StepsEntry>) -> Void) {
        completion(Timeline(entries: [current()], policy: .after(Date().addingTimeInterval(15 * 60))))
    }
}

struct StepsWidgetView: View {
    let entry: StepsEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(entry.title).font(.title2).bold()
            Text(entry.subtitle).font(.footnote)
            ProgressView(value: entry.progress)
        }
        .padding()
    }
}

@main
struct StepsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StepsWidget", provider: StepsProvider()) { StepsWidgetView(entry: $0) }
            .configurationDisplayName("Steps today")
            .description("Today's steps and your daily goal.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

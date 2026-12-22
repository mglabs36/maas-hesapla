// Ertelenen alarmın kilit ekranı / Dinamik Ada görünümü (AlarmKit geri sayımı için gerekir)
#if canImport(AlarmKit)
import AlarmKit
import ActivityKit
import SwiftUI
import WidgetKit

@available(iOS 26.0, *)
struct AlarmLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AlarmAttributes<VardiyaAlarmMeta>.self) { ctx in
            HStack(spacing: 12) {
                Image(systemName: "alarm.fill").font(.title2).foregroundStyle(.orange)
                VStack(alignment: .leading, spacing: 2) {
                    Text(ctx.attributes.metadata?.shift.isEmpty == false ? ctx.attributes.metadata!.shift : "Vardiya alarmı").font(.headline)
                    AlarmLiveText(state: ctx.state)
                    if let tm = ctx.attributes.metadata?.team, !tm.isEmpty {
                        Text("Ekip: " + tm).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                    }
                }
                Spacer()
            }
            .padding()
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    VStack { Text("Vardiya alarmı").font(.headline); AlarmLiveText(state: ctx.state) }
                }
            } compactLeading: {
                Image(systemName: "alarm.fill").foregroundStyle(.orange)
            } compactTrailing: {
                AlarmLiveText(state: ctx.state).font(.caption2).frame(maxWidth: 52)
            } minimal: {
                Image(systemName: "alarm.fill").foregroundStyle(.orange)
            }
        }
    }
}

@available(iOS 26.0, *)
struct AlarmLiveText: View {
    let state: AlarmPresentationState
    var body: some View {
        switch state.mode {
        case .countdown(let c):
            Text(timerInterval: Date()...max(Date(), c.fireDate), countsDown: true).monospacedDigit()
        case .paused:
            Text("Duraklatıldı")
        default:
            Text("Çalıyor")
        }
    }
}
#endif

// Uygulama ve widget uzantısının ortak kullandığı alarm bilgisi (AlarmKit, iOS 26+)
#if canImport(AlarmKit)
import AlarmKit

@available(iOS 26.0, *)
struct VardiyaAlarmMeta: AlarmMetadata {
    /// Bugün çalışacağın ekip (alarm ertelenince kilit ekranında gösterilir)
    var team: String = ""
    var shift: String = ""
}
#endif

import Foundation
import AppIntents

// Siri ve Kestirmeler: "Maaş Hesapla yarın vardiyam ne"
@available(iOS 16.0, *)
struct YarinVardiyaIntent: AppIntent {
    static var title: LocalizedStringResource = "Yarınki vardiyam"
    static var description = IntentDescription("Nöbet çizelgene göre yarınki vardiyanı söyler.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        .result(dialog: IntentDialog(stringLiteral: VardiyaStore.describe(dayOffset: 1)))
    }
}

@available(iOS 16.0, *)
struct BugunVardiyaIntent: AppIntent {
    static var title: LocalizedStringResource = "Bugünkü vardiyam"
    static var description = IntentDescription("Nöbet çizelgene göre bugünkü vardiyanı söyler.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        .result(dialog: IntentDialog(stringLiteral: VardiyaStore.describe(dayOffset: 0)))
    }
}

@available(iOS 16.0, *)
struct VardiyaKisayollari: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: YarinVardiyaIntent(), phrases: [
            "\(.applicationName) yarın vardiyam ne",
            "\(.applicationName) yarınki vardiyam",
            "Yarın vardiyam ne \(.applicationName)",
        ], shortTitle: "Yarınki vardiyam", systemImageName: "calendar")
        AppShortcut(intent: BugunVardiyaIntent(), phrases: [
            "\(.applicationName) bugün vardiyam ne",
            "\(.applicationName) bugünkü vardiyam",
        ], shortTitle: "Bugünkü vardiyam", systemImageName: "calendar.badge.clock")
    }
}

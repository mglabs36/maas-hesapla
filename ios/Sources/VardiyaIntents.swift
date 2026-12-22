import Foundation
import AppIntents
import JavaScriptCore

// Siri ve Kestirmeler. Sorular telefonda, siri.js içindeki soru motoruyla cevaplanır (internet yok).
// Info.plist'teki takma adlar (Vardiyam, İzinli, Maaşım) sayesinde "Yarın vardiyam var mı" gibi doğal cümleler çalışır.
enum SiriMotor {
    static let anahtar = "siri.veri"
    static func kaydet(_ json: String) { UserDefaults.standard.set(json, forKey: anahtar) }

    static func cevap(_ soru: String) -> String {
        guard let json = UserDefaults.standard.string(forKey: anahtar) else {
            return "Önce MG Security PRO uygulamasını bir kez aç, sonra tekrar sor."
        }
        guard let url = Bundle.main.url(forResource: "siri", withExtension: "js"), let kod = try? String(contentsOf: url, encoding: .utf8), let ctx = JSContext() else {
            return "Şu an cevap veremiyorum."
        }
        ctx.evaluateScript(kod)
        ctx.setObject(json, forKeyedSubscript: "__veri" as NSString)
        ctx.setObject(soru, forKeyedSubscript: "__soru" as NSString)
        let r = ctx.evaluateScript("siriCevap(__soru, JSON.parse(__veri), Date.now()).t")
        guard ctx.exception == nil, let s = r?.toString(), !s.isEmpty, s != "undefined" else { return "Şu an cevap veremiyorum." }
        return s
    }
}

@available(iOS 16.0, *)
enum SiriGun: String, AppEnum {
    case bugun, yarin, obur, pazartesi, sali, carsamba, persembe, cuma, cumartesi, pazar
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Gün"
    static var caseDisplayRepresentations: [SiriGun: DisplayRepresentation] = [
        .bugun: "Bugün", .yarin: "Yarın", .obur: "Öbür gün", .pazartesi: "Pazartesi", .sali: "Salı",
        .carsamba: "Çarşamba", .persembe: "Perşembe", .cuma: "Cuma", .cumartesi: "Cumartesi", .pazar: "Pazar",
    ]
    var soz: String {
        switch self {
        case .bugun: return "bugün"
        case .yarin: return "yarın"
        case .obur: return "öbür gün"
        case .pazartesi: return "pazartesi"
        case .sali: return "salı"
        case .carsamba: return "çarşamba"
        case .persembe: return "perşembe"
        case .cuma: return "cuma"
        case .cumartesi: return "cumartesi"
        case .pazar: return "pazar"
        }
    }
}

@available(iOS 16.0, *)
struct VardiyaVarMiIntent: AppIntent {
    static var title: LocalizedStringResource = "Vardiyam var mı"
    static var description = IntentDescription("Seçtiğin gün çalışıp çalışmadığını ve saatini söyler.")
    @Parameter(title: "Gün", requestValueDialog: "Hangi gün?") var gun: SiriGun
    static var parameterSummary: some ParameterSummary { Summary("\(\.$gun) vardiyam var mı") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("\(gun.soz) vardiyam var mı")))
    }
}

@available(iOS 16.0, *)
struct IzinliMiyimIntent: AppIntent {
    static var title: LocalizedStringResource = "İzinli miyim"
    static var description = IntentDescription("Seçtiğin gün izinli olup olmadığını söyler.")
    @Parameter(title: "Gün", requestValueDialog: "Hangi gün?") var gun: SiriGun
    static var parameterSummary: some ParameterSummary { Summary("\(\.$gun) izinli miyim") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("\(gun.soz) izinli miyim")))
    }
}

@available(iOS 16.0, *)
struct KimlerleIntent: AppIntent {
    static var title: LocalizedStringResource = "Kimlerle çalışıyorum"
    static var description = IntentDescription("Seçtiğin gün aynı vardiyadaki ekibini söyler.")
    @Parameter(title: "Gün", requestValueDialog: "Hangi gün?") var gun: SiriGun
    static var parameterSummary: some ParameterSummary { Summary("\(\.$gun) kimlerle çalışıyorum") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("\(gun.soz) kimlerle çalışıyorum")))
    }
}

@available(iOS 16.0, *)
struct SiradakiVardiyaIntent: AppIntent {
    static var title: LocalizedStringResource = "Sıradaki vardiyam"
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("sıradaki vardiyam ne zaman"))) }
}

@available(iOS 16.0, *)
struct SiradakiIzinIntent: AppIntent {
    static var title: LocalizedStringResource = "Sıradaki iznim"
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("sıradaki iznim ne zaman"))) }
}

@available(iOS 16.0, *)
struct BuHaftaIntent: AppIntent {
    static var title: LocalizedStringResource = "Bu haftaki vardiyalarım"
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("bu hafta nasıl"))) }
}

@available(iOS 16.0, *)
struct BuAyIntent: AppIntent {
    static var title: LocalizedStringResource = "Bu ayki vardiyalarım"
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("bu ay kaç vardiyam var"))) }
}

@available(iOS 16.0, *)
struct YillikIzinIntent: AppIntent {
    static var title: LocalizedStringResource = "Kalan yıllık iznim"
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("kaç gün yıllık iznim kaldı"))) }
}

// Maaş bilgisi: telefon kilitliyken söylenmez
@available(iOS 16.0, *)
struct MaasIntent: AppIntent {
    static var title: LocalizedStringResource = "Bu ayki maaşım"
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("bu ay maaşım ne kadar"))) }
}

// Serbest soru: Siri "Ne öğrenmek istiyorsun?" der, söylenen her şey soru motoruna gider
@available(iOS 16.0, *)
struct SoruSorIntent: AppIntent {
    static var title: LocalizedStringResource = "Soru sor"
    static var description = IntentDescription("Vardiya, izin, ekip, bayram ve maaşla ilgili her soruyu cevaplar.")
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    @Parameter(title: "Soru", requestValueDialog: "Ne öğrenmek istiyorsun?") var soru: String
    static var parameterSummary: some ParameterSummary { Summary("\(\.$soru) sorusunu cevapla") }
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap(soru))) }
}

@available(iOS 16.0, *)
struct VardiyaKisayollari: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: VardiyaVarMiIntent(), phrases: [
            "\(\.$gun) \(.applicationName) var mı",
            "\(\.$gun) \(.applicationName) ne",
            "\(\.$gun) \(.applicationName) kaçta",
            "\(\.$gun) \(.applicationName)",
            "\(.applicationName) \(\.$gun) var mı",
            "\(.applicationName) \(\.$gun) vardiyam var mı",
            "\(.applicationName) \(\.$gun) çalışıyor muyum",
            "\(\.$gun) çalışıyor muyum \(.applicationName)",
            "\(.applicationName) var mı",
        ], shortTitle: "Vardiyam var mı", systemImageName: "calendar")
        AppShortcut(intent: IzinliMiyimIntent(), phrases: [
            "\(\.$gun) \(.applicationName) miyim",
            "\(.applicationName) miyim \(\.$gun)",
            "\(.applicationName) \(\.$gun) izinli miyim",
            "\(\.$gun) izinli miyim \(.applicationName)",
            "\(.applicationName) miyim",
        ], shortTitle: "İzinli miyim", systemImageName: "sun.max")
        AppShortcut(intent: KimlerleIntent(), phrases: [
            "\(\.$gun) \(.applicationName) kimlerle",
            "\(\.$gun) kimlerle çalışıyorum \(.applicationName)",
            "\(.applicationName) \(\.$gun) kimlerle çalışıyorum",
        ], shortTitle: "Kimlerle çalışıyorum", systemImageName: "person.2")
        AppShortcut(intent: SiradakiVardiyaIntent(), phrases: [
            "\(.applicationName) ne zaman",
            "Sıradaki \(.applicationName) ne zaman",
            "\(.applicationName) sıradaki vardiyam ne zaman",
        ], shortTitle: "Sıradaki vardiyam", systemImageName: "calendar.badge.clock")
        AppShortcut(intent: SiradakiIzinIntent(), phrases: [
            "Ne zaman \(.applicationName) olacağım",
            "\(.applicationName) sıradaki iznim ne zaman",
            "Sıradaki iznim ne zaman \(.applicationName)",
        ], shortTitle: "Sıradaki iznim", systemImageName: "beach.umbrella")
        AppShortcut(intent: BuHaftaIntent(), phrases: [
            "Bu hafta \(.applicationName) nasıl",
            "Bu hafta \(.applicationName) ne",
            "\(.applicationName) bu hafta nasıl",
        ], shortTitle: "Bu hafta", systemImageName: "calendar.day.timeline.left")
        AppShortcut(intent: BuAyIntent(), phrases: [
            "Bu ay kaç \(.applicationName) var",
            "\(.applicationName) bu ay kaç vardiyam var",
        ], shortTitle: "Bu ay", systemImageName: "chart.bar")
        AppShortcut(intent: YillikIzinIntent(), phrases: [
            "\(.applicationName) kaç gün iznim kaldı",
            "Kaç gün iznim kaldı \(.applicationName)",
        ], shortTitle: "Kalan iznim", systemImageName: "leaf")
        AppShortcut(intent: MaasIntent(), phrases: [
            "\(.applicationName) ne kadar",
            "Bu ay \(.applicationName) ne kadar",
        ], shortTitle: "Maaşım", systemImageName: "turkishlirasign.circle")
        AppShortcut(intent: SoruSorIntent(), phrases: [
            "\(.applicationName) soru sor",
            "\(.applicationName) sor",
            "\(.applicationName) uygulamasına sor",
        ], shortTitle: "Soru sor", systemImageName: "questionmark.bubble")
    }
}

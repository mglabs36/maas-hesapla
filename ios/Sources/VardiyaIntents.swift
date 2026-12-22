import Foundation
import AppIntents
import JavaScriptCore

// Siri ve Kestirmeler. Sorular telefonda, siri.js içindeki soru motoruyla cevaplanır (internet yok).
// Info.plist'teki takma adlar (Vardiyam, İzinli, Maaşım) sayesinde "Yarın vardiyam var mı" gibi doğal cümleler çalışır.
enum SiriMotor {
    static let anahtar = "siri.veri"
    static func kaydet(_ json: String) { UserDefaults.standard.set(json, forKey: anahtar) }

    static func cevap(_ soru: String) -> String { sor(soru).0 }

    /// Yapay zekâlı Siri'nin araçları: (ayrıntılı bilgi, söylenecek kısa cevap)
    static func arac(_ ad: String, _ p: [String: Any]) -> (String, String) {
        let olmadi = ("Bilgi alınamadı. MG Security PRO uygulaması bir kez açılmalı.", "Önce MG Security PRO uygulamasını bir kez aç, sonra tekrar sor.")
        guard let json = UserDefaults.standard.string(forKey: anahtar), let url = Bundle.main.url(forResource: "siri", withExtension: "js"),
              let kod = try? String(contentsOf: url, encoding: .utf8), let ctx = JSContext() else { return olmadi }
        ctx.evaluateScript(kod)
        ctx.setObject(json, forKeyedSubscript: "__veri" as NSString)
        ctx.setObject(ad, forKeyedSubscript: "__ad" as NSString)
        ctx.setObject(p, forKeyedSubscript: "__p" as NSString)
        let r = ctx.evaluateScript("siriArac(__ad, __p, JSON.parse(__veri), Date.now())")
        guard ctx.exception == nil, let t = r?.forProperty("t")?.toString(), let k = r?.forProperty("k")?.toString(), !t.isEmpty, t != "undefined" else { return olmadi }
        return (t, k)
    }

    /// (cevap, soru anlaşıldı mı)
    static func sor(_ soru: String) -> (String, Bool) {
        guard let json = UserDefaults.standard.string(forKey: anahtar) else {
            return ("Önce MG Security PRO uygulamasını bir kez aç, sonra tekrar sor.", true)
        }
        guard let url = Bundle.main.url(forResource: "siri", withExtension: "js"), let kod = try? String(contentsOf: url, encoding: .utf8), let ctx = JSContext() else {
            return ("Şu an cevap veremiyorum.", true)
        }
        ctx.evaluateScript(kod)
        ctx.setObject(json, forKeyedSubscript: "__veri" as NSString)
        ctx.setObject(soru, forKeyedSubscript: "__soru" as NSString)
        let r = ctx.evaluateScript("siriCevap(__soru, JSON.parse(__veri), Date.now())")
        guard ctx.exception == nil, let s = r?.forProperty("t")?.toString(), !s.isEmpty, s != "undefined" else { return ("Şu an cevap veremiyorum.", true) }
        return (s, r?.forProperty("yok")?.toBool() != true)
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
    static var title: LocalizedStringResource = "Bir günün vardiyası"
    static var description = IntentDescription("Seçtiğin gün çalışıp çalışmadığını ve saatini söyler.")
    @Parameter(title: "Gün", requestValueDialog: "Hangi gün?") var gun: SiriGun
    static var parameterSummary: some ParameterSummary { Summary("\(\.$gun) vardiyam var mı") }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("\(gun.soz) hangi vardiya")))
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
    static var title: LocalizedStringResource = "Durumum ve sıradaki vardiyam"
    static var description = IntentDescription("Şu anki durumunu, sıradaki vardiyanı ve sıradaki iznini söyler.")
    func perform() async throws -> some IntentResult & ProvidesDialog { .result(dialog: IntentDialog(stringLiteral: SiriMotor.cevap("genel durumum"))) }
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
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let (c, anladi) = SiriMotor.sor(soru)
        if !anladi { throw $soru.needsValueError(IntentDialog(stringLiteral: c)) } // anlaşılmadıysa yeniden sorulur
        return .result(dialog: IntentDialog(stringLiteral: c))
    }
}

// Siri "Vardiyam", "İzinli" ve "Maaşım" adlarını birbirinin yerine sayar (hepsi uygulamanın adı) ve hangisinin söylendiğini bildirmez.
// Bu yüzden adın anlamına bağlı ayrı komut yok: aynı kalıba düşen sorular tek komutta toplanır, cevap her ikisi için de doğru olur.
@available(iOS 16.0, *)
struct VardiyaKisayollari: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: VardiyaVarMiIntent(), phrases: [
            "\(\.$gun) \(.applicationName) var mı",
            "\(\.$gun) \(.applicationName) miyim",
            "\(\.$gun) \(.applicationName) ne",
            "\(\.$gun) \(.applicationName) kaçta",
            "\(\.$gun) \(.applicationName)",
            "\(.applicationName) \(\.$gun)",
            "\(.applicationName) \(\.$gun) var mı",
            "\(.applicationName) \(\.$gun) çalışıyor muyum",
            "\(.applicationName) \(\.$gun) izinli miyim",
            "\(\.$gun) çalışıyor muyum \(.applicationName)",
            "\(\.$gun) izinli miyim \(.applicationName)",
        ], shortTitle: "Bir günün vardiyası", systemImageName: "calendar")
        AppShortcut(intent: SiradakiVardiyaIntent(), phrases: [
            "\(.applicationName) ne zaman",
            "Sıradaki \(.applicationName) ne zaman",
            "Ne zaman \(.applicationName) olacağım",
            "\(.applicationName) var mı",
            "\(.applicationName) miyim",
            "\(.applicationName) durumum ne",
            "\(.applicationName) kaçta",
        ], shortTitle: "Durumum", systemImageName: "calendar.badge.clock")
        AppShortcut(intent: KimlerleIntent(), phrases: [
            "\(\.$gun) kimlerle çalışıyorum \(.applicationName)",
            "\(.applicationName) \(\.$gun) kimlerle çalışıyorum",
            "\(\.$gun) \(.applicationName) kimlerle",
        ], shortTitle: "Kimlerle çalışıyorum", systemImageName: "person.2")
        AppShortcut(intent: BuHaftaIntent(), phrases: [
            "Bu hafta \(.applicationName) nasıl",
            "Bu hafta \(.applicationName) ne",
            "Bu hafta \(.applicationName) miyim",
            "\(.applicationName) bu hafta nasıl",
        ], shortTitle: "Bu hafta", systemImageName: "calendar.day.timeline.left")
        AppShortcut(intent: BuAyIntent(), phrases: [
            "Bu ay kaç \(.applicationName) var",
            "\(.applicationName) bu ay kaç vardiyam var",
        ], shortTitle: "Bu ay", systemImageName: "chart.bar")
        AppShortcut(intent: YillikIzinIntent(), phrases: [
            "\(.applicationName) kaç gün yıllık iznim kaldı",
            "Kaç gün yıllık iznim kaldı \(.applicationName)",
        ], shortTitle: "Kalan yıllık iznim", systemImageName: "leaf")
        AppShortcut(intent: MaasIntent(), phrases: [
            "\(.applicationName) ne kadar",
            "Bu ay \(.applicationName) ne kadar",
        ], shortTitle: "Maaşım", systemImageName: "turkishlirasign.circle")
        AppShortcut(intent: SoruSorIntent(), phrases: [
            "\(.applicationName) soru sor",
            "\(.applicationName) bir şey soracağım",
            "\(.applicationName) uygulamasına sor",
        ], shortTitle: "Soru sor", systemImageName: "questionmark.bubble")
    }
}

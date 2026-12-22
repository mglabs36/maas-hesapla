import Foundation
import AppIntents

// Yapay zekâlı Siri (Siri AI, iOS 27.3 ve sonrası) için araçlar.
// Siri kişinin sorusunu kendisi anlar, tarihi çözer, uygun aracı başlık ve açıklamasına göre seçer ve dönen bilgiyle cevap verir.
// Araç işareti (ToolIntent) dosyanın sonundadır; eski iOS sürümlerinde bunlar yalnız Kestirmeler'de görünür.
@available(iOS 16.0, *)
private func gunYaz(_ d: Date?) -> String {
    guard let d = d else { return "" }
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

@available(iOS 16.0, *)
struct CalismaGunleriIntent: AppIntent {
    static var title: LocalizedStringResource = "Çalışma günlerimi ve vardiyamı sorgula"
    static var description = IntentDescription("Kullanıcının işyerindeki nöbet çizelgesine bakar: verilen gün ya da tarih aralığında çalışıyor mu, izinli ya da boş mu, gündüz mü gece mi, saat kaçta başlayıp bitiyor, kimlerle çalışıyor, bir iş arkadaşı o gün çalışıyor mu. 'Ayın 25'inde çalışıyor muyum', 'yarın işe gidiyor muyum', 'cumartesi boş muyum', 'hafta sonu izinli miyim', 'yarın vardiyam ne', 'cuma kiminle çalışıyorum' gibi iş, vardiya, nöbet, mesai ve izin sorularının kaynağı budur. Bu bilgiler Takvim uygulamasında bulunmaz.")
    @Parameter(title: "İlk gün", description: "Sorulan gün ya da aralığın ilk günü. 'Ayın 25'i' gibi ifadelerde içinde bulunulan ay kastedilir.", kind: .date) var bas: Date
    @Parameter(title: "Son gün", description: "Bir hafta, hafta sonu ya da başka bir aralık soruluyorsa son gün. Tek gün için boş bırakılır.", kind: .date) var son: Date?
    @Parameter(title: "Ekip bilgisi", description: "Kimlerle çalıştığı, vardiya amiri ya da bir iş arkadaşının çalışıp çalışmadığı soruluyorsa açık olmalı.", default: false) var ekip: Bool
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let (t, k) = SiriMotor.arac("gunler", ["bas": gunYaz(bas), "son": gunYaz(son), "ekip": ekip])
        return .result(value: t, dialog: IntentDialog(stringLiteral: k))
    }
}

@available(iOS 16.0, *)
struct AylikVardiyaIntent: AppIntent {
    static var title: LocalizedStringResource = "Aylık vardiya özetimi sorgula"
    static var description = IntentDescription("Kullanıcının bir aydaki vardiya sayısını verir: kaç gündüz, kaç gece, kaç OFF günü, kaç vardiya kaldı, hangi günler, toplam çalışma ve fazla mesai saati. 'Bu ay kaç gece vardiyam var', 'ocakta kaç gün çalışıyorum', 'bu ay kaç saat mesaim var' gibi sorular içindir.")
    @Parameter(title: "Ay", description: "Ayın numarası, 1 ile 12 arası. Söylenmezse içinde bulunulan ay.") var ay: Int?
    @Parameter(title: "Yıl", description: "Dört haneli yıl. Söylenmezse içinde bulunulan yıl.") var yil: Int?
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let (t, k) = SiriMotor.arac("ay", ["m": ay ?? 0, "y": yil ?? 0])
        return .result(value: t, dialog: IntentDialog(stringLiteral: k))
    }
}

@available(iOS 16.0, *)
struct VardiyaDurumIntent: AppIntent {
    static var title: LocalizedStringResource = "Vardiya ve izin durumumu sorgula"
    static var description = IntentDescription("Kullanıcı şu an vardiyada mı, vardiyası ne zaman bitiyor, sıradaki vardiyası ve sıradaki izin günü ne zaman, kaç gün yıllık izni kaldı ve yaklaşan resmî tatiller. 'Bir sonraki vardiyam ne zaman', 'ne zaman izinliyim', 'ne zaman boşum', 'kaçta çıkıyorum', 'kaç gün iznim kaldı' gibi tarih söylenmeyen iş ve izin soruları içindir.")
    @Parameter(title: "Yıllık izin soruluyor", description: "Kalan yıllık izin hakkı soruluyorsa açık olmalı.", default: false) var izin: Bool
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let (t, k) = SiriMotor.arac("durum", ["izin": izin])
        return .result(value: t, dialog: IntentDialog(stringLiteral: k))
    }
}

@available(iOS 16.0, *)
struct MaasSorguIntent: AppIntent {
    static var title: LocalizedStringResource = "Maaşımı sorgula"
    static var description = IntentDescription("Kullanıcının bir ay için tahmini net maaşını ve fazla mesai saatini verir. 'Bu ay maaşım ne kadar', 'ne kadar alacağım', 'kasım maaşım ne kadardı' gibi sorular içindir.")
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    @Parameter(title: "Ay", description: "Ayın numarası, 1 ile 12 arası. Söylenmezse içinde bulunulan ay.") var ay: Int?
    @Parameter(title: "Yıl", description: "Dört haneli yıl. Söylenmezse içinde bulunulan yıl.") var yil: Int?
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let (t, k) = SiriMotor.arac("maas", ["m": ay ?? 0, "y": yil ?? 0])
        return .result(value: t, dialog: IntentDialog(stringLiteral: k))
    }
}

#if SIRI_AI // Xcode 27.3 ve sonrasıyla derlenirken açılır (.github/workflows/ios-ipa.yml)
@available(iOS 27.3, *) extension CalismaGunleriIntent: ToolIntent {}
@available(iOS 27.3, *) extension AylikVardiyaIntent: ToolIntent {}
@available(iOS 27.3, *) extension VardiyaDurumIntent: ToolIntent {}
@available(iOS 27.3, *) extension MaasSorguIntent: ToolIntent {}
#endif

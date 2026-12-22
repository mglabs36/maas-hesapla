import Foundation
import Security

// Uygulama ile widget'ın ortak verisi: aynı geliştiricinin uygulama parçalarının paylaştığı anahtar zinciri grubu.
// (App Group, Apple sitesinde elle ayar istiyor; bu yol istemiyor.) Grup adı imzalanırken Info.plist'e yazılır.
enum OrtakKasa {
    static var grup: String? { Bundle.main.object(forInfoDictionaryKey: "MGOrtakGrup") as? String }
    private static func sorgu(_ ad: String, _ g: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "mg.ortak", kSecAttrAccount as String: ad, kSecAttrAccessGroup as String: g]
    }
    @discardableResult static func yaz(_ ad: String, _ metin: String) -> Bool {
        guard let g = grup else { return false }
        let d = Data(metin.utf8), q = sorgu(ad, g)
        // ana ekran widget'ı telefon kilitliyken de yenilenebilsin
        let deger: [String: Any] = [kSecValueData as String: d, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        var s = SecItemUpdate(q as CFDictionary, deger as CFDictionary)
        if s == errSecItemNotFound { s = SecItemAdd(q.merging(deger) { $1 } as CFDictionary, nil) }
        return s == errSecSuccess
    }
    static func oku(_ ad: String) -> String? {
        guard let g = grup else { return nil }
        var q = sorgu(ad, g); q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
        var r: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
}

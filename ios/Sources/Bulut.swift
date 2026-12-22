import Foundation

// iCloud yedeği: uygulamanın kayıtları iCloud anahtar-değer deposunda sıkıştırılmış olarak durur.
// "son" her değişiklikte yenilenir; "onceki" en az bir hafta önceki hali ya da başka bir kurulumdan kalan yedektir.
enum Bulut {
    static let depo = NSUbiquitousKeyValueStore.default
    static var dolu = false // iCloud sınırı aşıldı uyarısı geldi
    static let sinir = 480_000 // iki yedek birlikte iCloud'un 1 MB sınırını aşmasın
    static var acik: Bool { (Bundle.main.object(forInfoDictionaryKey: "MGBulut") as? String) == "1" }

    static func basla(_ degisti: @escaping () -> Void) {
        guard acik else { return }
        NotificationCenter.default.addObserver(forName: NSUbiquitousKeyValueStore.didChangeExternallyNotification, object: depo, queue: .main) { n in
            dolu = (n.userInfo?[NSUbiquitousKeyValueStoreChangeReasonKey] as? Int) == NSUbiquitousKeyValueStoreQuotaViolationChange
            degisti()
        }
        depo.synchronize()
    }

    static func kaydet(kimlik: String, json: String, ozet: String, elle: Bool = false) -> String {
        guard acik else { return "{\"ok\":false}" }
        if elle { dolu = false }
        if dolu { return "{\"ok\":false,\"err\":\"boyut\"}" }
        // içerik değişmediyse eski yedek olduğu gibi kalır
        if !elle, let s = depo.dictionary(forKey: "son"), s["v"] is Data, let t = s["t"] as? Double, !ozet.isEmpty, s["h"] as? String == ozet, s["k"] as? String == kimlik {
            depo.synchronize()
            return "{\"ok\":true,\"same\":true,\"at\":\"\(ISO8601DateFormatter().string(from: Date(timeIntervalSince1970: t)))\"}"
        }
        guard let v = try? (Data(json.utf8) as NSData).compressed(using: .zlib) as Data else { return "{\"ok\":false}" }
        guard v.count < sinir else { return "{\"ok\":false,\"err\":\"boyut\"}" }
        let simdi = Date().timeIntervalSince1970
        if let s = depo.dictionary(forKey: "son"), s["v"] is Data {
            let o = depo.dictionary(forKey: "onceki")
            let baska = (s["k"] as? String) != kimlik
            let eski = simdi - ((o?["t"] as? Double) ?? 0) > 14 * 86400
            if baska || o == nil || eski { depo.set(s, forKey: "onceki") }
        }
        depo.set(["v": v, "t": simdi, "k": kimlik, "h": ozet] as [String: Any], forKey: "son")
        // yazılanı geri oku: yedek gerçekten durmuyorsa başarılı denmez
        guard depo.synchronize(), let y = depo.dictionary(forKey: "son"), y["t"] as? Double == simdi, y["v"] as? Data == v,
              (try? (v as NSData).decompressed(using: .zlib) as Data) == Data(json.utf8) else { return "{\"ok\":false}" }
        return "{\"ok\":true,\"at\":\"\(ISO8601DateFormatter().string(from: Date(timeIntervalSince1970: simdi)))\"}"
    }

    static func liste() -> String {
        guard acik else { return "[]" }
        depo.synchronize()
        let f = ISO8601DateFormatter()
        let l: [[String: String]] = ["son", "onceki"].compactMap { id in
            guard let d = depo.dictionary(forKey: id), d["v"] is Data, let t = d["t"] as? Double else { return nil }
            return ["id": id, "at": f.string(from: Date(timeIntervalSince1970: t))]
        }
        guard let d = try? JSONSerialization.data(withJSONObject: l) else { return "[]" }
        return String(data: d, encoding: .utf8) ?? "[]"
    }

    static func oku(_ id: String) -> String? {
        guard acik, id == "son" || id == "onceki", let v = depo.dictionary(forKey: id)?["v"] as? Data,
              let d = try? (v as NSData).decompressed(using: .zlib) as Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
}

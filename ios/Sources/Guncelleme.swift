import Foundation
import UIKit

// Uygulama içi güncelleme (yalnız Ad Hoc sürüm): kurulum sayfasındaki sürüm numarasına bakılır, kurulumu iOS yapar.
enum Guncelleme {
    static let site = "https://mglabs36.github.io/maas-hesapla"
    static var acik: Bool { (Bundle.main.object(forInfoDictionaryKey: "MGDagitim") as? String) == "adhoc" }

    static func denetle(_ bitti: @escaping (String) -> Void) {
        func ver(_ o: [String: Any]) {
            let d = (try? JSONSerialization.data(withJSONObject: o)) ?? Data("{\"ok\":false}".utf8)
            bitti(String(data: d, encoding: .utf8) ?? "{\"ok\":false}")
        }
        guard acik, let u = URL(string: "\(site)/surum.json?t=\(Int(Date().timeIntervalSince1970))") else { ver(["ok": false]); return }
        var r = URLRequest(url: u, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: 12)
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        URLSession(configuration: .ephemeral).dataTask(with: r) { data, res, _ in
            guard (res as? HTTPURLResponse)?.statusCode == 200, let data = data,
                  let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let v = o["v"] as? String,
                  v.range(of: #"^\d+\.\d+\.\d+$"#, options: .regularExpression) != nil else { ver(["ok": false]); return }
            ver(["ok": true, "v": v, "not": (o["not"] as? String) ?? ""])
        }.resume()
    }

    static func kur() {
        guard acik else { return }
        // adres sabit: sayfadan gelen hiçbir bilgi kurulum adresini değiştiremez
        let m = "\(site)/manifest.plist?t=\(Int(Date().timeIntervalSince1970))"
        guard let e = m.addingPercentEncoding(withAllowedCharacters: .alphanumerics), let u = URL(string: "itms-services://?action=download-manifest&url=\(e)") else { return }
        DispatchQueue.main.async { UIApplication.shared.open(u) }
    }
}

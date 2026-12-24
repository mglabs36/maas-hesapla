import Foundation
import UIKit
import Vision
import UserNotifications
import PhotosUI
import QuickLook
import Photos
import AVFoundation
import AudioToolbox
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(AlarmKit)
import AlarmKit
import ActivityKit
import SwiftUI
#endif

// Vardiyalarım: çizelge fotoğrafını okuma (Vision, cihaz içinde), bildirim / alarm zamanlama,
// widget ve Siri için ortak veri. Hesap motoruyla ilgisi yoktur.

enum VardiyaStore {
    static let key = "vardiya.plan"
    // SideStore / AltStore uygulama grubunu yeniden adlandırır; gerçek adı Info.plist'teki ALTAppGroups'ta yazar
    static var groupID: String {
        if let g = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String])?.first { return g }
        return "group.com.mglabs.maashesapla"
    }
    static var shared: UserDefaults? { UserDefaults(suiteName: groupID) }

    static func save(_ json: String) {
        UserDefaults.standard.set(json, forKey: key)
        shared?.set(json, forKey: key)
        // widget yalnız günleri kullanır; bildirim metinleri ortak kasaya yazılmaz
        if let d = json.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let g = o["days"],
           let k = try? JSONSerialization.data(withJSONObject: ["days": g]), let t = String(data: k, encoding: .utf8) { OrtakKasa.yaz(key, t) }
        #if canImport(WidgetKit)
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        #endif
    }

    static func load() -> [String: Any]? {
        let s = shared?.string(forKey: key) ?? UserDefaults.standard.string(forKey: key)
        guard let d = s?.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return nil }
        return o
    }
}

final class VardiyaNative: NSObject, PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate, QLPreviewControllerDataSource, UNUserNotificationCenterDelegate {
    weak var webView: WKWebViewLike?
    private var previewURL: URL?

    static var alarmKind: String {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { return "alarmkit" }
        #endif
        return "notif"
    }
    // Uygulamayla gelen alarm sesleri (iPhone, uygulamaların telefonun kendi alarm/SMS seslerini kullanmasına izin vermez)
    static let sounds: [(String, String)] = [("default", "iPhone alarm sesi"), ("siren", "Siren (en yüksek)"), ("klasik", "Klasik (yüksek)"), ("zil", "Zil (yüksek)"), ("dijital", "Dijital"), ("can", "Çan"), ("melodi", "Melodi"), ("yumusak", "Yumuşak")]
    static var capsJSON: String {
        let s = sounds.map { "{\"id\":\"\($0.0)\",\"t\":\"\($0.1)\"}" }.joined(separator: ",")
        return "{\"ocr\":true,\"notif\":true,\"alarm\":\"\(alarmKind)\",\"widget\":true,\"siri\":true,\"update\":\(Guncelleme.acik),\"cloud\":\(Bulut.acik),\"cam\":true,\"bitis\":\(izinBitisi),\"ics\":true,\"cells\":true,\"crop\":true,\"gallery\":true,\"sounds\":[\(s)]}"
    }
    /// Kurulum izninin (imza profili) bitişi, ms; okunamazsa 0
    static let izinBitisi: Int64 = {
        guard let u = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let d = try? Data(contentsOf: u),
              let a = d.range(of: Data("<?xml".utf8)), let z = d.range(of: Data("</plist>".utf8), in: a.lowerBound..<d.endIndex),
              let p = try? PropertyListSerialization.propertyList(from: d.subdata(in: a.lowerBound..<z.upperBound), format: nil) as? [String: Any],
              let t = p["ExpirationDate"] as? Date else { return 0 }
        return Int64(t.timeIntervalSince1970 * 1000)
    }()
    private var pickOnly = false
    private var player: AVAudioPlayerLike?

    override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
        let snooze = UNNotificationAction(identifier: "snooze", title: "Ertele", options: [])
        let stop = UNNotificationAction(identifier: "stop", title: "Kapat", options: [.destructive])
        UNUserNotificationCenter.current().setNotificationCategories([UNNotificationCategory(identifier: "vrd.alarm", actions: [snooze, stop], intentIdentifiers: [], options: [])])
    }

    // Uygulama açıkken de bildirim görünsün
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        // uygulama açıkken gelen vardiya alarmında telefon birkaç kez titrer
        if notification.request.content.threadIdentifier == "vardiya.alarm" {
            for i in 0..<8 { DispatchQueue.main.asyncAfter(deadline: .now() + Double(i) * 1.3) { AudioServicesPlaySystemSound(kSystemSoundID_Vibrate) } }
        }
        if #available(iOS 14.0, *) { completionHandler([.banner, .sound, .list]) } else { completionHandler([.alert, .sound]) }
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        if response.actionIdentifier == "snooze" {
            let old = response.notification.request.content
            let mins = (old.userInfo["snooze"] as? Int) ?? 5
            let c = old.mutableCopy() as! UNMutableNotificationContent
            c.subtitle = "Ertelendi · \(mins) dk"
            center.add(UNNotificationRequest(identifier: "vrd.s.\(Int(Date().timeIntervalSince1970))", content: c,
                                             trigger: UNTimeIntervalNotificationTrigger(timeInterval: TimeInterval(max(1, mins) * 60), repeats: false)))
            completionHandler(); return
        }
        if response.actionIdentifier != "stop" { js("window.__openShift&&window.__openShift()") }
        completionHandler()
    }
    // Bildirimde sağda görünen renkli vardiya kodu rozeti
    static func badgeAttachment(code: String, color: String) -> UNNotificationAttachment? {
        let palette: [String: (UIColor, UIColor)] = [
            "day": (UIColor(red: 0.96, green: 0.90, blue: 0.77, alpha: 1), UIColor(red: 0.48, green: 0.33, blue: 0.07, alpha: 1)),
            "night": (UIColor(red: 0.85, green: 0.87, blue: 0.95, alpha: 1), UIColor(red: 0.18, green: 0.23, blue: 0.47, alpha: 1)),
            "mid": (UIColor(red: 0.84, green: 0.93, blue: 0.91, alpha: 1), UIColor(red: 0.14, green: 0.37, blue: 0.35, alpha: 1)),
            "leave": (UIColor(red: 0.86, green: 0.94, blue: 0.89, alpha: 1), UIColor(red: 0.17, green: 0.42, blue: 0.27, alpha: 1)),
            "sick": (UIColor(red: 0.96, green: 0.87, blue: 0.87, alpha: 1), UIColor(red: 0.61, green: 0.23, blue: 0.21, alpha: 1)),
            "off": (UIColor(red: 0.89, green: 0.90, blue: 0.92, alpha: 1), UIColor(red: 0.36, green: 0.40, blue: 0.44, alpha: 1)),
            "h24": (UIColor(red: 0.95, green: 0.86, blue: 0.78, alpha: 1), UIColor(red: 0.48, green: 0.24, blue: 0.07, alpha: 1)),
        ]
        let (bg, fg) = palette[color] ?? (UIColor(red: 0.92, green: 0.90, blue: 0.96, alpha: 1), UIColor(red: 0.35, green: 0.29, blue: 0.56, alpha: 1))
        // Bildirim açılınca ekranı kaplamasın diye ince bir şerit; küçük görselde şeridin ortasındaki kare görünür
        let size = CGSize(width: 1080, height: 180)
        let img = UIGraphicsImageRenderer(size: size).image { ctx in
            bg.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            let font = UIFont.systemFont(ofSize: code.count > 2 ? 64 : 96, weight: .heavy)
            let attr: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: fg]
            let t = code as NSString
            let ts = t.size(withAttributes: attr)
            t.draw(at: CGPoint(x: (size.width - ts.width) / 2, y: (size.height - ts.height) / 2), withAttributes: attr)
        }
        guard let data = img.pngData() else { return nil }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("rozet", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let safe = code.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) ? String($0) : "_" }.joined()
        let url = dir.appendingPathComponent("\(safe)-\(UUID().uuidString.prefix(6)).png")
        do { try data.write(to: url) } catch { return nil }
        return try? UNNotificationAttachment(identifier: "rozet", url: url, options: [
            UNNotificationAttachmentOptionsThumbnailHiddenKey: false,
            UNNotificationAttachmentOptionsThumbnailClippingRectKey: CGRect(x: 5.0 / 12, y: 0, width: 1.0 / 6, height: 1).dictionaryRepresentation,
        ])
    }
    static func notifSound(_ id: String) -> UNNotificationSound {
        id == "default" || id.isEmpty ? .default : UNNotificationSound(named: UNNotificationSoundName(id + ".wav"))
    }

    private func js(_ code: String) {
        DispatchQueue.main.async { self.webView?.runJS(code) }
    }
    private func topVC() -> UIViewController? {
        guard let root = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).flatMap({ $0.windows }).first(where: { $0.isKeyWindow })?.rootViewController else { return nil }
        var top = root
        while let next = top.presentedViewController { top = next }
        return top
    }

    // ----- Çizelge fotoğrafı -----
    // Kırpma için yalnızca fotoğrafı alır (okuma, sayfadaki kırpma ekranından sonra yapılır)
    func pick(source: String) { pickOnly = true; present(source) }
    func scanImage(b64: String) {
        guard let d = Data(base64Encoded: b64, options: .ignoreUnknownCharacters), let img = UIImage(data: d) else { result(["ok": false, "err": "Fotoğraf açılamadı."]); return }
        recognize(img)
    }
    private func got(_ img: UIImage) {
        if pickOnly {
            pickOnly = false
            DispatchQueue.global(qos: .userInitiated).async {
                let u = self.upright(img, maxSide: 3200)
                let b64 = u.jpegData(compressionQuality: 0.9)?.base64EncodedString() ?? ""
                self.picked(b64.isEmpty ? ["ok": false, "err": "Fotoğraf açılamadı."] : ["ok": true, "b64": b64])
            }
        } else { recognize(img) }
    }
    private func fail(_ err: String) {
        if pickOnly { pickOnly = false; picked(["ok": false, "err": err]) } else { result(["ok": false, "err": err]) }
    }
    private func picked(_ o: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return }
        js("window.__onPicked&&window.__onPicked(\(s))")
    }
    func scan(source: String) { pickOnly = false; present(source) }
    private func present(_ source: String) {
        DispatchQueue.main.async {
            guard let top = self.topVC() else { return }
            if source == "camera", UIImagePickerController.isSourceTypeAvailable(.camera) {
                let p = UIImagePickerController()
                p.sourceType = .camera
                p.delegate = self
                top.present(p, animated: true)
            } else {
                var cfg = PHPickerConfiguration()
                cfg.filter = .images
                cfg.selectionLimit = 1
                let p = PHPickerViewController(configuration: cfg)
                p.delegate = self
                top.present(p, animated: true)
            }
        }
    }
    func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        if let img = info[.originalImage] as? UIImage { got(img) } else { fail("cancel") }
    }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        fail("cancel")
    }
    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let item = results.first?.itemProvider, item.canLoadObject(ofClass: UIImage.self) else { fail("cancel"); return }
        item.loadObject(ofClass: UIImage.self) { [weak self] obj, _ in
            if let img = obj as? UIImage { self?.got(img) } else { self?.fail("Fotoğraf açılamadı.") }
        }
    }

    private func upright(_ img: UIImage, maxSide: CGFloat) -> UIImage {
        let s = min(1, maxSide / max(img.size.width, img.size.height))
        let size = CGSize(width: floor(img.size.width * s), height: floor(img.size.height * s))
        let fmt = UIGraphicsImageRendererFormat.default()
        fmt.scale = 1
        return UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    }

    private func recognize(_ image: UIImage) {
        js("window.__onOcrStart&&window.__onOcrStart()")
        DispatchQueue.global(qos: .userInitiated).async {
            let img = self.upright(image, maxSide: 3200)
            guard let cg = img.cgImage else { self.result(["ok": false, "err": "Fotoğraf okunamadı."]); return }
            let W = CGFloat(cg.width), H = CGFloat(cg.height)
            var words: [[String: Any]]
            do { words = try VardiyaNative.words(cg, minHeight: 0.006) } catch {
                self.result(["ok": false, "err": "Metin tanıma çalışmadı: \(error.localizedDescription)"]); return
            }
            words = VardiyaNative.addTileWords(cg, base: words)
            let thumb = self.upright(img, maxSide: 3000)
            let b64 = thumb.jpegData(compressionQuality: 0.78)?.base64EncodedString() ?? ""
            self.result(["ok": true, "words": words, "w": Double(W), "h": Double(H), "img": b64.isEmpty ? "" : "data:image/jpeg;base64," + b64])
        }
    }
    // Fotoğraf büyütülmüş parçalar halinde de okunur; bütün okumada kaçan küçük yazılar eklenir
    static func addTileWords(_ cg: CGImage, base: [[String: Any]]) -> [[String: Any]] {
        let W = cg.width, H = cg.height
        let cols = W >= H ? 3 : 2, rows = W >= H ? 2 : 3
        let tw = Double(W) / Double(cols), th = Double(H) / Double(rows)
        let ovx = tw * 0.18, ovy = th * 0.18
        var rects: [CGRect] = []
        for ry in 0..<rows { for cx in 0..<cols {
            let l = max(0, Double(cx) * tw - ovx), t = max(0, Double(ry) * th - ovy)
            let r = min(Double(W), Double(cx + 1) * tw + ovx), b = min(Double(H), Double(ry + 1) * th + ovy)
            rects.append(CGRect(x: l, y: t, width: r - l, height: b - t))
        } }
        var parts = [[[String: Any]]](repeating: [], count: rects.count)
        let lock = NSLock()
        DispatchQueue.concurrentPerform(iterations: rects.count) { i in
            let rc = rects[i]
            guard let crop = cg.cropping(to: rc.integral) else { return }
            let k = min(2.0, 2400.0 / Double(max(crop.width, crop.height)))
            let sw = Int(Double(crop.width) * max(1.0, k)), sh = Int(Double(crop.height) * max(1.0, k))
            guard let ctx = CGContext(data: nil, width: sw, height: sh, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return }
            ctx.interpolationQuality = .high
            ctx.draw(crop, in: CGRect(x: 0, y: 0, width: sw, height: sh))
            guard let up = ctx.makeImage(), let ws = try? VardiyaNative.words(up, minHeight: 0) else { return }
            let f = Double(crop.width) / Double(sw)
            let mapped: [[String: Any]] = ws.compactMap { w in
                guard let x = w["x"] as? Double, let y = w["y"] as? Double, let ww = w["w"] as? Double, let hh = w["h"] as? Double else { return nil }
                var o = w; o["x"] = Double(rc.minX) + x * f; o["y"] = Double(rc.minY) + y * f; o["w"] = ww * f; o["h"] = hh * f
                return o
            }
            lock.lock(); parts[i] = mapped; lock.unlock()
        }
        func box(_ w: [String: Any]) -> CGRect { CGRect(x: w["x"] as? Double ?? 0, y: w["y"] as? Double ?? 0, width: w["w"] as? Double ?? 0, height: w["h"] as? Double ?? 0) }
        var out = base
        var boxes = base.map(box)
        for p in parts { for w in p {
            let b = box(w)
            if b.width <= 0 || b.height <= 0 { continue }
            var hit = false
            for o in boxes { let inter = o.intersection(b); if !inter.isNull && inter.width * inter.height > 0.25 * min(o.width * o.height, b.width * b.height) { hit = true; break } }
            if !hit { out.append(w); boxes.append(b) }
        } }
        return out
    }
    // Vision ile kelimeler ve kutuları (piksel, sol üst köşe)
    static func words(_ cg: CGImage, minHeight: Float) throws -> [[String: Any]] {
        let W = CGFloat(cg.width), H = CGFloat(cg.height)
        var words: [[String: Any]] = []
        let req = VNRecognizeTextRequest { req, _ in
            for obs in (req.results as? [VNRecognizedTextObservation]) ?? [] {
                guard let cand = obs.topCandidates(1).first else { continue }
                let str = cand.string
                // her kelimenin kendi kutusu (satır halinde birleşmiş hücreleri ayırmak için)
                var idx = str.startIndex
                while idx < str.endIndex {
                    while idx < str.endIndex, str[idx] == " " { idx = str.index(after: idx) }
                    guard idx < str.endIndex else { break }
                    var end = idx
                    while end < str.endIndex, str[end] != " " { end = str.index(after: end) }
                    let r = idx..<end
                    let bb = (try? cand.boundingBox(for: r))?.boundingBox ?? obs.boundingBox
                    words.append(["t": String(str[r]), "x": Double(bb.minX * W), "y": Double((1 - bb.maxY) * H), "w": Double(bb.width * W), "h": Double(bb.height * H)])
                    idx = end
                }
            }
        }
        req.recognitionLevel = .accurate
        req.usesLanguageCorrection = false
        req.minimumTextHeight = minHeight
        if #available(iOS 16.0, *) {
            req.revision = VNRecognizeTextRequestRevision3
            let sup = (try? req.supportedRecognitionLanguages()) ?? []
            req.recognitionLanguages = ["tr-TR", "en-US"].filter { sup.contains($0) }
        }
        try VNImageRequestHandler(cgImage: cg, orientation: .up, options: [:]).perform([req])
        return words
    }

    // Hücre kesitlerinden oluşan görüntüyü oku (ikinci okuma)
    func ocrImage(id: String, b64: String) {
        DispatchQueue.global(qos: .userInitiated).async {
            var out: [String: Any] = ["ok": false]
            if let d = Data(base64Encoded: b64, options: .ignoreUnknownCharacters), let img = UIImage(data: d), let cg = img.cgImage,
               let w = try? VardiyaNative.words(cg, minHeight: 0) {
                out = ["ok": true, "words": w]
            }
            guard let j = try? JSONSerialization.data(withJSONObject: out), let s = String(data: j, encoding: .utf8) else { return }
            self.js("window.__onOcrImg&&window.__onOcrImg(\(String(reflecting: id)),\(s))")
        }
    }

    private func result(_ o: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return }
        js("window.__onOcr&&window.__onOcr(\(s))")
    }

    // ----- Resmi galeriye kaydet -----
    func saveImage(b64: String) {
        guard let d = Data(base64Encoded: b64, options: .ignoreUnknownCharacters), UIImage(data: d) != nil else { savedJS(false, "Resim hazırlanamadı."); return }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { st in
            guard st == .authorized || st == .limited else { self.savedJS(false, "Fotoğraflara ekleme izni yok. Ayarlar › MG Security PRO › Fotoğraflar bölümünden “Yalnızca Fotoğraf Ekle” seçeneğini aç."); return }
            PHPhotoLibrary.shared().performChanges({
                let r = PHAssetCreationRequest.forAsset()
                r.addResource(with: .photo, data: d, options: nil)
            }) { ok, err in self.savedJS(ok, err?.localizedDescription ?? "") }
        }
    }
    private func savedJS(_ ok: Bool, _ msg: String) {
        js("window.__onImgSaved&&window.__onImgSaved(\(ok ? "true" : "false"),\(String(reflecting: msg)))")
    }
    func stopSound() { DispatchQueue.main.async { self.player?.stop(); self.player = nil } }
    func previewSound(_ id: String) {
        DispatchQueue.main.async {
            self.player?.stop()
            self.player = nil
            guard id != "default", let url = Bundle.main.url(forResource: id, withExtension: "wav") else { AudioServicesPlaySystemSound(1005); return }
            self.player = AVAudioPlayerLike(url: url)
        }
    }

    // ----- İzinler -----
    func notifPermission() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { ok, _ in
            self.js("window.__vardiyaPerm&&window.__vardiyaPerm(\(ok ? "true" : "false"))")
        }
    }
    func alarmPermission() {
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            Task {
                let ok = await AlarmBridge.authorize()
                self.js("window.__vardiyaPerm&&window.__vardiyaPerm(\(ok ? "true" : "false"))")
            }
            return
        }
        #endif
        notifPermission()
    }

    /// iPhone Ayarları'nda uygulamanın sayfası (bildirim ve alarm izinleri)
    func openSettings() {
        DispatchQueue.main.async { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }
    }

    // ----- Plan: bildirimler, alarmlar, widget ve Siri verisi -----
    func sync(_ json: String) {
        VardiyaStore.save(json)
        guard let d = json.data(using: .utf8), let plan = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        let notifs = (plan["notifs"] as? [[String: Any]]) ?? []
        var alarms = (plan["alarms"] as? [[String: Any]]) ?? []
        let center = UNUserNotificationCenter.current()
        var useAlarmKit = false
        let group = DispatchGroup()
        let box = SyncBox()
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) {
            useAlarmKit = true
            let a = alarms
            group.enter()
            Task {
                let r = await AlarmBridge.replace(a)
                box.set(alarms: r.0, err: r.1)
                group.leave()
            }
        }
        #endif
        if useAlarmKit { alarms = [] }
        center.getPendingNotificationRequests { pending in
            let mine = pending.map { $0.identifier }.filter { $0.hasPrefix("vrd.") && !$0.hasPrefix("vrd.s.") }
            center.removePendingNotificationRequests(withIdentifiers: mine)
            var all: [(String, [String: Any], Bool)] = notifs.map { ("vrd.n.", $0, false) } + alarms.map { ("vrd.a.", $0, true) }
            all.sort { (($0.1["at"] as? Double) ?? 0) < (($1.1["at"] as? Double) ?? 0) }
            group.enter()
            for (prefix, n, isAlarm) in all.prefix(60) {
                guard let at = n["at"] as? Double, let id = n["id"] as? String else { continue }
                let date = Date(timeIntervalSince1970: at / 1000)
                if date <= Date() { continue }
                let c = UNMutableNotificationContent()
                c.title = (n["title"] as? String) ?? "Vardiya"
                if let sub = n["sub"] as? String, !sub.isEmpty { c.subtitle = sub }
                c.body = (n["body"] as? String) ?? ""
                if isAlarm, let tm = n["team"] as? String, !tm.isEmpty { c.body += "\n" + ((n["teamT"] as? String) ?? "Çalışacağın ekip") + ": " + tm }
                c.sound = isAlarm ? VardiyaNative.notifSound((n["sound"] as? String) ?? "default") : .default
                c.threadIdentifier = isAlarm ? "vardiya.alarm" : "vardiya"
                if #available(iOS 15.0, *) {
                    c.interruptionLevel = .timeSensitive
                    c.relevanceScore = isAlarm ? 1.0 : 0.8
                }
                if let code = n["code"] as? String, !code.isEmpty, let att = VardiyaNative.badgeAttachment(code: code, color: (n["color"] as? String) ?? "") {
                    c.attachments = [att]
                }
                if isAlarm {
                    let sz = (n["snooze"] as? Int) ?? 0
                    if sz > 0 { c.categoryIdentifier = "vrd.alarm"; c.userInfo = ["snooze": sz] }
                }
                let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
                let trigger: UNNotificationTrigger = date.timeIntervalSinceNow < 120
                    ? UNTimeIntervalNotificationTrigger(timeInterval: max(1, date.timeIntervalSinceNow), repeats: false)
                    : UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date), repeats: false)
                _ = comps
                center.add(UNNotificationRequest(identifier: prefix + id, content: c, trigger: trigger)) { err in if err == nil { box.addNotif() } }
            }
            // izin durumu ve sonuç sayfaya bildirilir (deneme düğmesi için)
            #if DEBUG
            let ornek = ProcessInfo.processInfo.environment["MG_ORNEK"] != nil
            #else
            let ornek = false
            #endif
            center.getNotificationSettings { st in
                let auth: String
                switch st.authorizationStatus {
                case .denied: auth = "denied"
                case .notDetermined: auth = "notDetermined"
                default: auth = "authorized"
                }
                if st.authorizationStatus == .notDetermined && !all.isEmpty && !ornek {
                    center.requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { group.leave() }
                group.notify(queue: .main) {
                    let o: [String: Any] = ["auth": auth, "notifs": box.notifs, "alarms": box.alarms, "alarmErr": box.err]
                    if let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) {
                        self.js("window.__vardiyaSynced&&window.__vardiyaSynced(\(s))")
                    }
                }
            }
        }
    }

    // ----- Çizelge fotoğrafı: Belgeler/cizelgeler/YYYY-MM.jpg (aynı ay için yenisi eskisinin üstüne yazılır) -----
    private func photoURL(_ ym: String) -> URL? {
        let safe = ym.filter { $0.isNumber || $0 == "-" }
        guard !safe.isEmpty, let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return nil }
        let dir = docs.appendingPathComponent("cizelgeler", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent(safe + ".jpg")
    }
    func savePhoto(ym: String, b64: String) {
        DispatchQueue.global(qos: .utility).async {
            guard let u = self.photoURL(ym), let d = Data(base64Encoded: b64, options: .ignoreUnknownCharacters) else { return }
            try? d.write(to: u, options: .atomic)
        }
    }
    func loadPhoto(id: String, ym: String) {
        DispatchQueue.global(qos: .userInitiated).async {
            var url = ""
            if let u = self.photoURL(ym), let d = try? Data(contentsOf: u) { url = "data:image/jpeg;base64," + d.base64EncodedString() }
            self.js("window.__onSheetImg&&window.__onSheetImg(\(String(reflecting: id)),\(String(reflecting: url)))")
        }
    }
    func deletePhoto(ym: String) {
        if let u = photoURL(ym) { try? FileManager.default.removeItem(at: u) }
    }

    // ----- Takvim dosyası: Hızlı Bakış'ta açılır, "Tümünü Ekle" ile takvime eklenir -----
    func openCalendar(name: String, text: String) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("takvim", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent(name.hasSuffix(".ics") ? name : name + ".ics")
        do { try Data(text.utf8).write(to: url, options: .atomic) } catch { return }
        previewURL = url
        DispatchQueue.main.async {
            let q = QLPreviewController()
            q.dataSource = self
            self.topVC()?.present(q, animated: true)
        }
    }
    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { previewURL == nil ? 0 : 1 }
    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { (previewURL ?? URL(fileURLWithPath: "/")) as NSURL }
}

// Zamanlama sonuçlarını iş parçacıkları arasında güvenle toplamak için
final class SyncBox: @unchecked Sendable {
    private let q = DispatchQueue(label: "vardiya.sync")
    private var n = 0, a = 0, e = ""
    func addNotif() { q.sync { n += 1 } }
    func set(alarms: Int, err: String) { q.sync { a = alarms; e = err } }
    var notifs: Int { q.sync { n } }
    var alarms: Int { q.sync { a } }
    var err: String { q.sync { e } }
}

// WKWebView'e gevşek bağlılık (test ve derleme kolaylığı için)
protocol WKWebViewLike: AnyObject { func runJS(_ code: String) }

#if canImport(AlarmKit)
@available(iOS 26.0, *)
enum AlarmBridge {
    static let idsKey = "vardiya.alarmIds"
    static func authorize() async -> Bool {
        do { return try await AlarmManager.shared.requestAuthorization() == .authorized } catch { return false }
    }
    static func replace(_ items: [[String: Any]]) async -> (Int, String) {
        let mgr = AlarmManager.shared
        for s in UserDefaults.standard.stringArray(forKey: idsKey) ?? [] {
            if let u = UUID(uuidString: s) { try? mgr.cancel(id: u) }
        }
        UserDefaults.standard.set([String](), forKey: idsKey)
        if mgr.authorizationState == .notDetermined, !items.isEmpty { _ = await authorize() }
        guard mgr.authorizationState == .authorized else { return (0, items.isEmpty ? "" : "Alarm izni verilmedi. Ayarlar › MG Security PRO › Alarmlar bölümünden izin ver.") }
        var ids: [String] = []
        var lastErr = ""
        for it in items.prefix(40) {
            guard let at = it["at"] as? Double else { continue }
            let date = Date(timeIntervalSince1970: at / 1000)
            if date <= Date() { continue }
            let title = (it["title"] as? String) ?? "Vardiya"
            let snooze = (it["snooze"] as? Int) ?? 0
            let soundId = (it["sound"] as? String) ?? "default"
            let stop = AlarmButton(text: "Kapat", textColor: .white, systemImageName: "stop.circle")
            let presentation: AlarmPresentation
            if snooze > 0 {
                let alert = AlarmPresentation.Alert(title: LocalizedStringResource(stringLiteral: title), stopButton: stop,
                                                    secondaryButton: AlarmButton(text: "Ertele", textColor: .white, systemImageName: "zzz"),
                                                    secondaryButtonBehavior: .countdown)
                presentation = AlarmPresentation(alert: alert,
                                                 countdown: AlarmPresentation.Countdown(title: "Ertelendi · \(snooze) dk"),
                                                 paused: AlarmPresentation.Paused(title: "Duraklatıldı", resumeButton: AlarmButton(text: "Devam", textColor: .white, systemImageName: "play.fill")))
            } else {
                presentation = AlarmPresentation(alert: AlarmPresentation.Alert(title: LocalizedStringResource(stringLiteral: title), stopButton: stop))
            }
            let attrs = AlarmAttributes<VardiyaAlarmMeta>(presentation: presentation, metadata: VardiyaAlarmMeta(team: (it["team"] as? String) ?? "", shift: title), tintColor: Color(red: 0.27, green: 0.41, blue: 0.61))
            let id = UUID()
            let sound: AlertConfiguration.AlertSound = soundId == "default" ? .default : .named(soundId + ".wav")
            let config = AlarmManager.AlarmConfiguration<VardiyaAlarmMeta>(countdownDuration: snooze > 0 ? Alarm.CountdownDuration(preAlert: nil, postAlert: TimeInterval(snooze * 60)) : nil,
                                                                            schedule: .fixed(date), attributes: attrs, sound: sound)
            do { _ = try await mgr.schedule(id: id, configuration: config); ids.append(id.uuidString) } catch { lastErr = error.localizedDescription }
        }
        UserDefaults.standard.set(ids, forKey: idsKey)
        return (ids.count, ids.isEmpty ? lastErr : "")
    }
}
#endif

// Ses önizlemesi için küçük oynatıcı (30 saniyelik sesin ilk 4 saniyesi)
final class AVAudioPlayerLike {
    private var p: AVAudioPlayer?
    init(url: URL) {
        try? AVAudioSession.sharedInstance().setCategory(.playback, options: [.duckOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        p = try? AVAudioPlayer(contentsOf: url)
        p?.play()
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in self?.stop() }
    }
    func stop() {
        p?.stop(); p = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    }
}

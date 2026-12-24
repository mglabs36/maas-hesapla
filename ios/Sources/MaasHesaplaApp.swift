import SwiftUI
import WebKit
import UIKit

// Uygulamanın arka plan rengi: sayfadaki --bg ile aynı (açık / koyu tema)
private let appBackground = UIColor { trait in
    trait.userInterfaceStyle == .dark
        ? UIColor(red: 0x13 / 255.0, green: 0x15 / 255.0, blue: 0x18 / 255.0, alpha: 1)
        : UIColor(red: 0xec / 255.0, green: 0xee / 255.0, blue: 0xf1 / 255.0, alpha: 1)
}

@main
struct MaasHesaplaApp: App {
    var body: some Scene {
        WindowGroup {
            AppWebView()
                .ignoresSafeArea()
                .background(Color(appBackground).ignoresSafeArea())
        }
    }
}

struct AppWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = true
        // Apple'ın Liquid Glass malzemesi sayfada da kullanılabilsin (-apple-visual-effect). App Store'da kullanılamayan bir ayar; bu uygulama mağazada değil.
        if configuration.preferences.responds(to: NSSelectorFromString("_setUseSystemAppearance:")) { configuration.preferences.setValue(true, forKey: "useSystemAppearance") }

        // Sayfa, Android sürümündeki gibi window.Android üzerinden PDF / metin / yedek paylaşır.
        // iPhone'da aynı adları taşıyan küçük bir köprü kuruyoruz; hesap kodu değişmiyor.
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        let bridge = """
        (function () {
          var post = function (fn, args) { try { window.webkit.messageHandlers.native.postMessage({ fn: fn, args: args }); } catch (e) {} };
          window.Android = {
            sharePdf: function (name, b64) { post('sharePdf', [String(name), String(b64)]); },
            shareText: function (text) { post('shareText', [String(text)]); },
            saveFile: function (name, mime, content) { post('saveFile', [String(name), String(mime), String(content)]); },
            shareFile: function (name, mime, content) { post('shareFile', [String(name), String(mime), String(content)]); },
            haptic: function () { post('haptic', []); },
            scanSheet: function (src) { post('scanSheet', [String(src || 'library')]); },
            ocrImage: function (id, b64) { post('ocrImage', [String(id), String(b64)]); },
            saveSheetImg: function (ym, b64) { post('saveSheetImg', [String(ym), String(b64)]); },
            loadSheetImg: function (id, ym) { post('loadSheetImg', [String(id), String(ym)]); },
            delSheetImg: function (ym) { post('delSheetImg', [String(ym)]); },
            vardiyaSync: function (json) { post('vardiyaSync', [String(json)]); },
            siriSync: function (json) { post('siriSync', [String(json)]); },
            updateCheck: function () { post('updateCheck', []); },
            updateInstall: function () { post('updateInstall', []); },
            cloudSave: function (id, json, h, elle) { post('cloudSave', [String(id), String(json), String(h || ''), String(elle || '')]); },
            openShortcuts: function () { post('openShortcuts', []); },
            cloudList: function () { post('cloudList', []); },
            cloudLoad: function (id) { post('cloudLoad', [String(id)]); },
            notifPerm: function () { post('notifPerm', []); },
            alarmPerm: function () { post('alarmPerm', []); },
            ayarAc: function () { post('ayarAc', []); },
            openCalendar: function (name, text) { post('openCalendar', [String(name), String(text)]); },
            shareImage: function (name, b64) { post('shareImage', [String(name), String(b64)]); },
            pickImage: function (src) { post('pickImage', [String(src || 'library')]); },
            scanImage: function (b64) { post('scanImage', [String(b64)]); },
            saveImage: function (name, b64) { post('saveImage', [String(name), String(b64)]); },
            previewSound: function (id) { post('previewSound', [String(id)]); },
            stopSound: function () { post('stopSound', []); },
            caps: function () { return \(String(reflecting: VardiyaNative.capsJSON)); },
            version: function () { return \(String(reflecting: version)); }
          };
        })();
        """
        let script = WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        configuration.userContentController.addUserScript(script)
        #if DEBUG // ekran görüntüsü denemeleri (.github/workflows/ekran.yml): örnek veri ortam değişkeninden
        if let d = ProcessInfo.processInfo.environment["MG_ORNEK"] { configuration.userContentController.addUserScript(WKUserScript(source: d, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        #endif
        configuration.userContentController.add(context.coordinator, name: "native")

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.isOpaque = false
        webView.backgroundColor = appBackground
        webView.scrollView.backgroundColor = appBackground
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.keyboardDismissMode = .interactive
        webView.navigationDelegate = context.coordinator
        context.coordinator.webView = webView
        context.coordinator.vardiya.webView = webView
        Bulut.basla { [weak c = context.coordinator] in c?.bulutListe() }

        if let html = Bundle.main.url(forResource: "index", withExtension: "html") {
            webView.loadFileURL(html, allowingReadAccessTo: html.deletingLastPathComponent())
        } else {
            webView.loadHTMLString("<html><body><h2>Uygulama dosyası bulunamadı.</h2></body></html>", baseURL: nil)
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        weak var webView: WKWebView?
        let vardiya = VardiyaNative()

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if let url = navigationAction.request.url, let scheme = url.scheme?.lowercased() {
                let external = (scheme == "https" && navigationAction.targetFrame == nil) || scheme == "mailto" || scheme == "tel"
                if external {
                    UIApplication.shared.open(url)
                    decisionHandler(.cancel)
                    return
                }
            }
            decisionHandler(.allow)
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let fn = body["fn"] as? String else { return }
            let args = (body["args"] as? [Any])?.map { "\($0)" } ?? []
            switch fn {
            case "sharePdf" where args.count >= 2:
                guard let data = Data(base64Encoded: args[1], options: .ignoreUnknownCharacters) else { return }
                if let url = writeTemp(name: safeName(args[0], ext: "pdf"), data: data) { share([url]) }
            case "shareText" where args.count >= 1:
                share([args[0]])
            case "shareFile" where args.count >= 3:
                if let url = writeTemp(name: safeName(args[0], ext: (args[0] as NSString).pathExtension.isEmpty ? "json" : (args[0] as NSString).pathExtension), data: Data(args[2].utf8)) { share([url]) }
            case "scanSheet":
                vardiya.scan(source: args.first ?? "library")
            case "pickImage":
                vardiya.pick(source: args.first ?? "library")
            case "scanImage" where args.count >= 1:
                vardiya.scanImage(b64: args[0])
            case "saveImage" where args.count >= 2:
                vardiya.saveImage(b64: args[1])
            case "previewSound" where args.count >= 1:
                vardiya.previewSound(args[0])
            case "stopSound":
                vardiya.stopSound()
            case "ocrImage" where args.count >= 2:
                vardiya.ocrImage(id: args[0], b64: args[1])
            case "saveSheetImg" where args.count >= 2:
                vardiya.savePhoto(ym: args[0], b64: args[1])
            case "loadSheetImg" where args.count >= 2:
                vardiya.loadPhoto(id: args[0], ym: args[1])
            case "delSheetImg" where args.count >= 1:
                vardiya.deletePhoto(ym: args[0])
            case "vardiyaSync" where args.count >= 1:
                vardiya.sync(args[0])
            case "ayarAc":
                vardiya.openSettings()
            case "siriSync" where args.count >= 1:
                SiriMotor.kaydet(args[0])
                if #available(iOS 16.0, *) { VardiyaKisayollari.updateAppShortcutParameters() }
            case "updateCheck":
                Guncelleme.denetle { [weak self] j in DispatchQueue.main.async { self?.webView?.evaluateJavaScript("window.__onUpdate&&window.__onUpdate(\(j))", completionHandler: nil) } }
            case "updateInstall":
                Guncelleme.kur()
            case "cloudSave" where args.count >= 2:
                DispatchQueue.global(qos: .utility).async { [weak self] in
                    let r = Bulut.kaydet(kimlik: args[0], json: args[1], ozet: args.count > 2 ? args[2] : "", elle: args.count > 3 && args[3] == "1")
                    DispatchQueue.main.async { self?.webView?.evaluateJavaScript("window.__onCloudSaved&&window.__onCloudSaved(\(r))", completionHandler: nil) }
                }
            case "openShortcuts":
                if let u = URL(string: "shortcuts://") { UIApplication.shared.open(u) }
            case "cloudList":
                bulutListe()
            case "cloudLoad" where args.count >= 1:
                var j = "null"
                if let t = Bulut.oku(args[0]), let d = try? JSONSerialization.data(withJSONObject: [t]), let s = String(data: d, encoding: .utf8) { j = "\(s)[0]" }
                webView?.evaluateJavaScript("window.__onCloudData&&window.__onCloudData(\(j))", completionHandler: nil)
            case "notifPerm":
                vardiya.notifPermission()
            case "alarmPerm":
                vardiya.alarmPermission()
            case "openCalendar" where args.count >= 2:
                vardiya.openCalendar(name: args[0], text: args[1])
            case "shareImage" where args.count >= 2:
                if let data = Data(base64Encoded: args[1], options: .ignoreUnknownCharacters), let img = UIImage(data: data) { share([img]) }
            case "saveFile" where args.count >= 3:
                // Paylaşım penceresindeki "Dosyalar'a Kaydet" ile kaydedilir; sonuç sayfaya bildirilir
                if let url = writeTemp(name: safeName(args[0], ext: "json"), data: Data(args[2].utf8)) {
                    share([url]) { [weak self] done in
                        self?.webView?.evaluateJavaScript("window.__onSaved&&window.__onSaved(\(done ? "true" : "false"))", completionHandler: nil)
                    }
                }
            case "haptic":
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            default:
                break
            }
        }

        func bulutListe() {
            webView?.evaluateJavaScript("window.__onCloudList&&window.__onCloudList(\(Bulut.liste()))", completionHandler: nil)
        }

        private func safeName(_ name: String, ext: String) -> String {
            var base = name.trimmingCharacters(in: .whitespacesAndNewlines)
            if base.isEmpty { base = "Maas_Hesap" }
            base = base.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_")
            return base.lowercased().hasSuffix("." + ext) ? base : base + "." + ext
        }

        private func writeTemp(name: String, data: Data) -> URL? {
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent("paylas", isDirectory: true)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let url = dir.appendingPathComponent(name)
            do {
                try data.write(to: url, options: .atomic)
                return url
            } catch {
                return nil
            }
        }

        private func share(_ items: [Any], done: ((Bool) -> Void)? = nil) {
            DispatchQueue.main.async {
                guard let root = UIApplication.shared.connectedScenes
                    .compactMap({ $0 as? UIWindowScene })
                    .flatMap({ $0.windows })
                    .first(where: { $0.isKeyWindow })?.rootViewController else { return }
                var top = root
                while let next = top.presentedViewController { top = next }
                let vc = UIActivityViewController(activityItems: items, applicationActivities: nil)
                if let done = done { vc.completionWithItemsHandler = { _, completed, _, _ in done(completed) } }
                if let pop = vc.popoverPresentationController, let view = self.webView {
                    pop.sourceView = view
                    pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 80, width: 1, height: 1)
                }
                top.present(vc, animated: true)
            }
        }
    }
}

extension WKWebView: WKWebViewLike {
    func runJS(_ code: String) { evaluateJavaScript(code, completionHandler: nil) }
}

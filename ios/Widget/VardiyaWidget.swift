import WidgetKit
import SwiftUI

// Ana ekran ve kilit ekranı widget'ı: bugünkü / sıradaki vardiya ve geri sayım
struct Gun: Identifiable {
    let id: String
    let date: Date
    let code: String
    let title: String
    let kind: String
    let color: String
    let start: Date?
    let end: Date?
}

enum Plan {
    static var groupID: String {
        if let g = (Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String])?.first { return g }
        return "group.com.mglabs.maashesapla"
    }
    static func days() -> [Gun]? {
        guard let s = OrtakKasa.oku("vardiya.plan") ?? UserDefaults(suiteName: groupID)?.string(forKey: "vardiya.plan"),
              let d = s.data(using: .utf8),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let arr = o["days"] as? [[String: Any]] else { return nil }
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        return arr.compactMap { x in
            guard let ds = x["date"] as? String, let dt = f.date(from: ds) else { return nil }
            let s = (x["start"] as? Double) ?? 0, e = (x["end"] as? Double) ?? 0
            return Gun(id: ds, date: dt, code: (x["code"] as? String) ?? "", title: (x["t"] as? String) ?? "", kind: (x["kind"] as? String) ?? "",
                       color: (x["c"] as? String) ?? "", start: s > 0 ? Date(timeIntervalSince1970: s / 1000) : nil, end: e > 0 ? Date(timeIntervalSince1970: e / 1000) : nil)
        }
    }
}

struct Giris: TimelineEntry {
    let date: Date
    let days: [Gun]?
}

struct Saglayici: TimelineProvider {
    func placeholder(in context: Context) -> Giris { Giris(date: Date(), days: []) }
    func getSnapshot(in context: Context, completion: @escaping (Giris) -> Void) { completion(Giris(date: Date(), days: Plan.days())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Giris>) -> Void) {
        let now = Date()
        let days = Plan.days()
        var points: [Date] = [now]
        for g in days ?? [] { for t in [g.start, g.end].compactMap({ $0 }) where t > now { points.append(t) } }
        let cal = Calendar.current
        for k in 1...3 { if let m = cal.date(byAdding: .day, value: k, to: cal.startOfDay(for: now)) { points.append(m) } }
        let entries = Array(Set(points)).sorted().prefix(40).map { Giris(date: $0, days: days) }
        completion(Timeline(entries: entries, policy: .after(cal.date(byAdding: .hour, value: 6, to: now) ?? now)))
    }
}

func renk(_ c: String) -> (Color, Color) {
    switch c {
    case "day": return (Color(red: 0.95, green: 0.90, blue: 0.78), Color(red: 0.48, green: 0.33, blue: 0.07))
    case "night": return (Color(red: 0.87, green: 0.88, blue: 0.95), Color(red: 0.20, green: 0.25, blue: 0.49))
    case "mid": return (Color(red: 0.84, green: 0.93, blue: 0.91), Color(red: 0.14, green: 0.37, blue: 0.35))
    case "leave": return (Color(red: 0.86, green: 0.94, blue: 0.89), Color(red: 0.17, green: 0.42, blue: 0.27))
    case "sick": return (Color(red: 0.96, green: 0.87, blue: 0.87), Color(red: 0.61, green: 0.23, blue: 0.21))
    case "unpaid": return (Color(red: 0.97, green: 0.89, blue: 0.83), Color(red: 0.54, green: 0.29, blue: 0.11))
    case "h24": return (Color(red: 0.95, green: 0.86, blue: 0.78), Color(red: 0.48, green: 0.24, blue: 0.07))
    case "off": return (Color.gray.opacity(0.18), Color.secondary)
    default: return (Color.gray.opacity(0.15), Color.primary)
    }
}

struct Durum {
    let baslik: String
    let alt: String
    let hedef: Date?
    let simdi: Bool
    let bugun: Gun?
    init(_ e: Giris) {
        let now = e.date
        let cal = Calendar.current
        let days = e.days ?? []
        bugun = days.first { cal.isDate($0.date, inSameDayAs: now) }
        if let cur = days.first(where: { ($0.start ?? .distantFuture) <= now && ($0.end ?? .distantPast) > now }) {
            baslik = "\(cur.title) vardiyası"; alt = "Bitişe"; hedef = cur.end; simdi = true
        } else if let nx = days.first(where: { ($0.start ?? .distantPast) > now }), let s = nx.start {
            let w = cal.isDate(s, inSameDayAs: now) ? "Bugün" : cal.isDateInTomorrow(s) ? "Yarın" : DateFormatter.localizedString(from: s, dateStyle: .short, timeStyle: .none)
            baslik = "\(w) \(nx.title.lowercased(with: Locale(identifier: "tr_TR")))"; alt = "Başlamasına"; hedef = s; simdi = false
        } else {
            baslik = days.isEmpty ? "Çizelge yok" : "Yaklaşan vardiya yok"; alt = ""; hedef = nil; simdi = false
        }
    }
}

struct KucukGorunum: View {
    let e: Giris
    var body: some View {
        let d = Durum(e)
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("Vardiya").font(.caption2.weight(.semibold)).foregroundColor(.secondary)
                Spacer()
                if let b = d.bugun, !b.code.isEmpty {
                    let r = renk(b.color)
                    Text(b.code).font(.caption.weight(.bold)).padding(.horizontal, 7).padding(.vertical, 3).background(r.0).foregroundColor(r.1).clipShape(Capsule())
                }
            }
            Spacer(minLength: 0)
            Text(d.baslik).font(.headline).lineLimit(2).minimumScaleFactor(0.8)
            if let h = d.hedef {
                Text(d.alt).font(.caption2).foregroundColor(.secondary)
                Text(h, style: .relative).font(.subheadline.weight(.semibold)).monospacedDigit()
            } else if e.days == nil {
                Text("Uygulamayı aç").font(.caption).foregroundColor(.secondary)
            }
        }
    }
}

struct OrtaGorunum: View {
    let e: Giris
    var body: some View {
        let d = Durum(e)
        let cal = Calendar.current
        let week = (e.days ?? []).filter { $0.date >= cal.startOfDay(for: e.date) }.prefix(7)
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(d.baslik).font(.headline).lineLimit(1)
                    if let h = d.hedef { (Text(d.alt + " ") + Text(h, style: .relative)).font(.caption).foregroundColor(.secondary) }
                }
                Spacer()
            }
            HStack(spacing: 5) {
                ForEach(Array(week)) { g in
                    let r = renk(g.color)
                    VStack(spacing: 3) {
                        Text(gunAdi(g.date)).font(.system(size: 10, weight: .semibold)).foregroundColor(.secondary)
                        Text(g.code.isEmpty ? "–" : g.code).font(.system(size: g.code.count > 2 ? 10 : 13, weight: .bold))
                            .frame(maxWidth: .infinity, minHeight: 26).background(r.0).foregroundColor(r.1).clipShape(RoundedRectangle(cornerRadius: 7))
                        Text("\(cal.component(.day, from: g.date))").font(.system(size: 10)).foregroundColor(.secondary)
                    }
                }
            }
        }
    }
    func gunAdi(_ d: Date) -> String { ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"][Calendar.current.component(.weekday, from: d) - 1] }
}

struct KilitGorunum: View {
    let e: Giris
    var body: some View {
        let d = Durum(e)
        VStack(alignment: .leading, spacing: 1) {
            Text(d.baslik).font(.headline).lineLimit(1)
            if let h = d.hedef { (Text(d.alt + " ") + Text(h, style: .relative)).font(.caption).lineLimit(1) }
        }
    }
}

struct VardiyaWidgetView: View {
    @Environment(\.widgetFamily) var family
    let e: Giris
    var body: some View {
        Group {
            switch family {
            case .systemMedium: OrtaGorunum(e: e)
            case .accessoryRectangular: KilitGorunum(e: e)
            case .accessoryInline: Text(Durum(e).baslik)
            default: KucukGorunum(e: e)
            }
        }
        .modifier(Arkaplan())
    }
}

struct Arkaplan: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 17.0, *) { content.containerBackground(.fill.tertiary, for: .widget) } else { content.padding() }
    }
}

struct VardiyaWidget: Widget {
    var body: some WidgetConfiguration {
        let fams: [WidgetFamily]
        if #available(iOS 16.0, *) { fams = [.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline] } else { fams = [.systemSmall, .systemMedium] }
        return StaticConfiguration(kind: "VardiyaWidget", provider: Saglayici()) { e in VardiyaWidgetView(e: e) }
            .configurationDisplayName("Vardiyam")
            .description("Bugünkü ve sıradaki vardiyan, geri sayımla.")
            .supportedFamilies(fams)
    }
}

@main
struct VardiyaBundle: WidgetBundle {
    var body: some Widget {
        VardiyaWidget()
        #if canImport(AlarmKit)
        if #available(iOS 26.0, *) { AlarmLiveWidget() }
        #endif
    }
}

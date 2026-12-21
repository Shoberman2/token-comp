import Charts
import SwiftUI
import UIKit

/// The command people run on their computer to fill this screen.
let kSyncCommand = "npx aitokenmaxxing sync"

enum UsageRange: String, CaseIterable, Identifiable {
    case today, week, month, all
    var id: String { rawValue }
    var label: String {
        switch self {
        case .today: return "Today"
        case .week: return "7 Days"
        case .month: return "30 Days"
        case .all: return "All"
        }
    }
    /// How many calendar days the range covers, ending today; nil for everything.
    var span: Int? {
        switch self {
        case .today: return 1
        case .week: return 7
        case .month: return 30
        case .all: return nil
        }
    }
}

/// yyyy-MM-dd keys in the phone's calendar, matching the days the command posts.
enum DayKey {
    private static let formatter: DateFormatter = {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = .current
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    static func key(_ date: Date) -> String { formatter.string(from: date) }
    static func date(_ key: String) -> Date? { formatter.date(from: key) }
    static func back(_ days: Int, from now: Date = .now) -> String {
        key(Calendar.current.date(byAdding: .day, value: -days, to: now) ?? now)
    }
    static func label(_ key: String) -> String {
        guard let d = date(key) else { return key }
        return d.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
    }
}

struct UsageSummary {
    var tokens = 0
    var cost = 0.0
    var sessions = 0
    var computers = 0
    var tools: [UsageRow] = []
    var models: [UsageRow] = []
    var cacheShare: Double?

    init(_ days: [UsageDay]) {
        var tools: [String: Int] = [:]
        var models: [String: (Int, Double)] = [:]
        var cached = 0.0
        var cachedWeight = 0.0
        for d in days {
            tokens += d.tokens
            cost += d.cost
            sessions += d.sessions
            computers = max(computers, d.computers)
            for t in d.tools { tools[t.name, default: 0] += t.tokens }
            for m in d.models {
                let prior = models[m.name] ?? (0, 0)
                models[m.name] = (prior.0 + m.tokens, prior.1 + (m.cost ?? 0))
            }
            if let share = d.cacheShare {
                cached += share * Double(d.tokens)
                cachedWeight += Double(d.tokens)
            }
        }
        self.tools = tools.map { UsageRow(name: $0.key, tokens: $0.value) }.sorted { $0.tokens > $1.tokens }
        self.models = models.map { UsageRow(name: $0.key, tokens: $0.value.0, cost: $0.value.1) }.sorted { $0.tokens > $1.tokens }
        cacheShare = cachedWeight > 0 ? cached / cachedWeight : nil
    }
}

struct UsageView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    @State private var range: UsageRange = .today
    @State private var copied = false

    private var inRange: [UsageDay] {
        guard let span = range.span else { return model.usage }
        let start = DayKey.back(span - 1)
        return model.usage.filter { $0.day >= start }
    }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 16) {
                    header
                    if model.usage.isEmpty && model.usageFailed {
                        retryWallet
                    } else if model.usage.isEmpty && (model.loadingUsage || !model.usageLoaded) {
                        ProgressView().tint(Palette.bone).padding(.top, 60)
                    } else if model.usage.isEmpty {
                        gettingStarted
                    } else {
                        let trends = UsageTrends(days: model.usage, rank: model.usageRank)
                        DailyWallet(records: model.usage, handle: model.profile?.handle, inviteURL: inviteURL)
                            .id("wallet")
                        rangePicker
                        totals
                        if !summary.tools.isEmpty { toolsCard }
                        if !summary.models.isEmpty { modelsCard.id("models") }
                        DailyTrendCard(trends: trends, highlightFrom: range.span.map { DayKey.back($0 - 1) })
                            .id("daily")
                        if trends.weekly.count >= 2 { WeeklyTrendCard(weeks: trends.weekly).id("weekly") }
                        ActivityMapCard(heat: trends.heat).id("activity")
                        InsightsCard(facts: trends.facts).id("insights")
                        syncFooter
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 130)
            }
            .refreshable { await refreshWallet() }
            #if DEBUG
            // Screenshots: BURNT_SCROLL=wallet|models|daily|weekly|activity|insights scrolls to that section.
            .task(id: model.usageLoaded) {
                guard let target = ProcessInfo.processInfo.environment["BURNT_SCROLL"], model.usageLoaded else { return }
                try? await Task.sleep(nanoseconds: 600_000_000)
                proxy.scrollTo(target, anchor: .top)
            }
            #endif
        }
        .onChange(of: scenePhase) { _, phase in
            // Ran the command on the computer, then picked up the phone: show the new numbers.
            if phase == .active { Task { await refreshWallet() } }
        }
        .sensoryFeedback(.success, trigger: copied) { _, now in now }
    }

    private func refreshWallet() async {
        guard model.isAuthenticated, !model.loadingAccount else { return }
        await model.loadUsage()
    }

    private var summary: UsageSummary { UsageSummary(inRange) }

    /// The owner's invite link (the same /join link as the web Invite pop-up), else their public profile.
    private var inviteURL: URL {
        if let code = model.profile?.joinCode, !code.isEmpty {
            return AppConfig.baseURL.appending(path: "join/\(code)")
        }
        if let handle = model.profile?.handle, !handle.isEmpty {
            return AppConfig.baseURL.appending(path: "u/\(handle)")
        }
        return AppConfig.baseURL
    }

    // MARK: Sections

    private var header: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Usage").font(.display(26, .bold)).foregroundStyle(Palette.bone)
                Text("Every AI coding tool, every computer").font(.geist(.subheadline)).foregroundStyle(Palette.fog)
            }
            Spacer()
            StreakChip(me: model.me).fixedSize()
        }
        .padding(.top, 6)
    }

    private var rangePicker: some View {
        HStack(spacing: 4) {
            ForEach(UsageRange.allCases) { r in
                let active = range == r
                Button {
                    withAnimation(.snappy) { range = r }
                } label: {
                    Text(r.label)
                        .font(.geist(14, .semibold))
                        .foregroundStyle(active ? Palette.ink : Palette.fog)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 9)
                        .background { if active { Capsule().fill(Palette.bone) } }
                }
            }
        }
        .padding(4)
        .controlGlass(in: Capsule(), interactive: false)
        .sensoryFeedback(.selection, trigger: range)
    }

    private var totals: some View {
        let s = summary
        return VStack(spacing: 6) {
            CountUp(value: s.tokens, font: .display(60, .heavy))
                .silverFill()
            Text("tokens")
                .font(.geist(16, .medium))
                .foregroundStyle(Palette.fog)
            Text(costLine(s))
                .font(.geist(16))
                .foregroundStyle(Palette.fog)
                .multilineTextAlignment(.center)
            if let change = rangeChange, let span = range.span {
                Text("\(change >= 0 ? "Up" : "Down") \(UsageTrends.pct(abs(change))) on the \(span) days before")
                    .font(.geist(15, .semibold))
                    .foregroundStyle(Palette.bone)
                    .padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 26)
        .padding(.horizontal, 18)
        .glass(stroke: true)
    }

    /// This range against the same number of days just before it, only when syncing covered all of them.
    private var rangeChange: Double? {
        guard let span = range.span, span > 1 else { return nil }
        let start = DayKey.back(span - 1), prevStart = DayKey.back(2 * span - 1), prevEnd = DayKey.back(span)
        guard let first = model.usage.filter({ $0.tokens > 0 }).map(\.day).min(), first <= prevStart else { return nil }
        let prev = model.usage.filter { $0.day >= prevStart && $0.day <= prevEnd }.reduce(0) { $0 + $1.tokens }
        guard prev > 0 else { return nil }
        let current = model.usage.filter { $0.day >= start }.reduce(0) { $0 + $1.tokens }
        return Double(current) / Double(prev) - 1
    }

    private func costLine(_ s: UsageSummary) -> String {
        if s.tokens == 0 { return range == .today ? "Nothing synced for today yet" : "Nothing synced in this range" }
        var parts = ["\(usd(s.cost)) at API prices"]
        if s.sessions > 0 { parts.append("\(s.sessions) session\(s.sessions == 1 ? "" : "s")") }
        return parts.joined(separator: " · ")
    }

    private var toolsCard: some View {
        let s = summary
        let top = max(1, s.tools.first?.tokens ?? 1)
        return VStack(alignment: .leading, spacing: 16) {
            Text("By Tool").font(.display(17, .bold)).foregroundStyle(Palette.bone)
            ForEach(s.tools, id: \.name) { tool in
                HStack(spacing: 12) {
                    LogoTile(asset: Logos.tool(tool.name), name: tool.name, size: 34)
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(tool.name).font(.geist(16, .semibold)).foregroundStyle(Palette.bone)
                            Spacer()
                            Text(compact(tool.tokens)).font(.geist(16, .semibold)).monospacedDigit()
                                .foregroundStyle(Palette.bone)
                            Text(share(tool.tokens, of: s.tokens)).font(.geist(14)).monospacedDigit()
                                .foregroundStyle(Palette.dim)
                                .frame(width: 44, alignment: .trailing)
                        }
                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                Capsule().fill(Palette.panel2)
                                Capsule().fill(Palette.bone)
                                    .frame(width: max(6, geo.size.width * CGFloat(tool.tokens) / CGFloat(top)))
                            }
                        }
                        .frame(height: 8)
                    }
                }
            }
        }
        .padding(18)
        .glass(stroke: true)
    }

    private var modelsCard: some View {
        let s = summary
        return VStack(alignment: .leading, spacing: 14) {
            Text("By Model").font(.display(17, .bold)).foregroundStyle(Palette.bone)
            ForEach(s.models.prefix(6), id: \.name) { m in
                HStack(spacing: 12) {
                    LogoTile(asset: Logos.model(m.name), name: m.name, size: 34)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(m.name).font(.geist(16)).foregroundStyle(Palette.bone).lineLimit(1)
                        if let cost = m.cost, cost > 0 {
                            Text(usd(cost)).font(.geist(14)).monospacedDigit().foregroundStyle(Palette.dim)
                        }
                    }
                    Spacer(minLength: 8)
                    Text(compact(m.tokens)).font(.geist(16, .semibold)).monospacedDigit()
                        .foregroundStyle(Palette.bone)
                }
            }
        }
        .padding(18)
        .glass(stroke: true)
    }

    private var syncFooter: some View {
        let last = model.usage.map(\.lastActivityAt).max()
        return VStack(spacing: 10) {
            if let last, !timeAgo(last).isEmpty {
                Text("Last activity \(timeAgo(last)) ago")
                    .font(.geist(14)).foregroundStyle(Palette.dim)
            }
            Text("Run \(Text(kSyncCommand).font(.geistMono(15)).foregroundStyle(Palette.bone)) on your computer to update.")
                .font(.geist(15)).foregroundStyle(Palette.fog)
                .multilineTextAlignment(.center)
            copyButton(primary: false)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 6)
    }

    // MARK: Empty states

    private var gettingStarted: some View {
        VStack(spacing: 20) {
            TokenMark(size: 64)
            VStack(spacing: 8) {
                Text("Track Your Tokens").font(.display(26, .bold)).foregroundStyle(Palette.bone)
                Text("Run this once on your computer. It reads Claude Code, Codex, Gemini CLI, OpenCode, Copilot and 20 more AI coding tools, and your daily usage shows up here.")
                    .font(.geist(16)).foregroundStyle(Palette.fog)
                    .multilineTextAlignment(.center)
            }
            Text(kSyncCommand)
                .font(.geistMono(17, .medium))
                .foregroundStyle(Palette.bone)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .background(Palette.panel2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .textSelection(.enabled)
            Text("Older versions can post immediately. To check your totals privately, run npx aitokenmaxxing without sync.")
                .font(.geist(16)).foregroundStyle(Palette.fog)
                .multilineTextAlignment(.center)
            copyButton(primary: true)
            ShareLink(item: kSyncCommand) {
                Text("Send to my computer")
                    .font(.geist(16, .semibold))
                    .foregroundStyle(Palette.bone)
                    .frame(minHeight: 44)
            }
            Text("Already ran it? Pull down to refresh.")
                .font(.geist(14)).foregroundStyle(Palette.dim)
        }
        .padding(.vertical, 32)
        .padding(.horizontal, 22)
        .frame(maxWidth: .infinity)
        .glass(stroke: true)
    }

    private var retryWallet: some View {
        VStack(spacing: 16) {
            Text("Couldn’t Load Your Wallet")
                .font(.display(24, .bold)).foregroundStyle(Palette.bone)
            Text("Check your connection and try again.")
                .font(.geist(.body)).foregroundStyle(Palette.fog)
            Button { Task { await refreshWallet() } } label: {
                Text("Try again").primaryButton()
            }
        }
        .multilineTextAlignment(.center)
        .padding(.top, 56)
    }

    private func copyButton(primary: Bool) -> some View {
        Button {
            UIPasteboard.general.string = kSyncCommand
            copied = true
            Task {
                try? await Task.sleep(nanoseconds: 1_600_000_000)
                copied = false
            }
        } label: {
            if primary {
                Text(copied ? "Copied" : "Copy command").primaryButton()
            } else {
                Text(copied ? "Copied" : "Copy command")
                    .font(.geist(16, .semibold))
                    .foregroundStyle(Palette.bone)
                    .frame(minHeight: 44)
            }
        }
        .contentTransition(.opacity)
    }

    private func share(_ part: Int, of whole: Int) -> String {
        guard whole > 0 else { return "" }
        let p = Double(part) / Double(whole) * 100
        if p > 0 && p < 1 { return "<1%" }
        return "\(Int(p.rounded()))%"
    }
}

// MARK: - Daily wallet

/// One calendar day for the wallet: every synced record for that day, merged.
struct WalletDay: Identifiable, Hashable {
    let id: String // yyyy-MM-dd
    let date: Date
    let tokens: Int
    /// Biggest first.
    let models: [UsageRow]

    /// The last 7 calendar days, oldest first, ending today. Days with nothing synced are zero.
    static func week(from records: [UsageDay], now: Date = .now) -> [WalletDay] {
        let byDay = Dictionary(grouping: records, by: \.day)
        return (0..<7).reversed().compactMap { back in
            let key = DayKey.back(back, from: now)
            guard let date = DayKey.date(key) else { return nil }
            let list = byDay[key] ?? []
            var models: [String: Int] = [:]
            for record in list {
                for m in record.models where m.tokens > 0 {
                    let name = m.name.trimmingCharacters(in: .whitespacesAndNewlines)
                    models[name.isEmpty ? "Unknown model" : name, default: 0] += m.tokens
                }
            }
            let rows = models.map { UsageRow(name: $0.key, tokens: $0.value) }
                .sorted { $0.tokens != $1.tokens ? $0.tokens > $1.tokens : $0.name < $1.name }
            return WalletDay(id: key, date: date, tokens: list.reduce(0) { $0 + max(0, $1.tokens) }, models: rows)
        }
    }

    /// The day's total; never less than what its models add up to.
    var total: Int { max(tokens, models.reduce(0) { $0 + $1.tokens }) }

    /// Show every named balance. Account for tokens beyond the CLI's model limit,
    /// including small remainders that disappear when rounded to a percentage.
    var passes: [WalletPass] {
        let total = self.total
        guard total > 0 else { return [] }
        var rows = models.map { (name: $0.name, tokens: $0.tokens) }
        let remainder = total - models.reduce(0) { $0 + $1.tokens }
        if remainder > 0 {
            if let i = rows.firstIndex(where: { $0.name == "Other models" }) {
                rows[i].tokens += remainder
            } else {
                rows.append((name: models.isEmpty ? "All models" : "Other models", tokens: remainder))
            }
        }

        var used: Set<WalletTone> = []
        var spare = WalletTone.extras.makeIterator()
        let toned: [WalletPass] = rows.map { row in
            let tone: WalletTone
            if row.name == "Other models" || row.name == "All models" {
                tone = .other
            } else if let family = WalletTone.family(row.name), !used.contains(family) {
                tone = family
            } else {
                tone = spare.next() ?? .other
            }
            used.insert(tone)
            return WalletPass(id: row.name, tokens: row.tokens, share: Double(row.tokens) / Double(total), tone: tone)
        }
        return toned.sorted { $0.tokens != $1.tokens ? $0.tokens < $1.tokens : $0.id > $1.id }
    }
}

/// One model's card in the wallet.
struct WalletPass: Identifiable, Hashable {
    let id: String // the model's name
    let tokens: Int
    let share: Double // of the day, 0...1
    let tone: WalletTone
    var name: String { id }
}

/// Sizes from the approved design, which steps down at 440pt and 365pt wide. Labels and card
/// heights grow with Dynamic Type; the big total shrinks to fit instead.
struct WalletMetrics {
    var lip: CGFloat = 68, radius: CGFloat = 23, face: CGFloat = 214, pad: CGFloat = 21
    var title: CGFloat = 33, name: CGFloat = 20, amount: CGFloat = 22, amountExact: CGFloat = 18
    var total: CGFloat = 60, totalExact: CGFloat = 48, caption: CGFloat = 16
    var data: CGFloat = 16, dataLift: CGFloat = 94, percent: CGFloat = 44, artTop: CGFloat = 0.20
    var padH: CGFloat = 20, padTop: CGFloat = 24, padBottom: CGFloat = 13, cardRadius: CGFloat = 36
    var totalTop: CGFloat = 22, totalBottom: CGFloat = 26
    var daysTop: CGFloat = 18, daysInset: CGFloat = -2, foot: CGFloat = 14, footButton: CGFloat = 15
    var control: CGFloat = 15, weekday: CGFloat = 13, dayNumber: CGFloat = 17, dot: CGFloat = 36, dayHeight: CGFloat = 62

    init(width: CGFloat, text: CGFloat = 1) {
        if width <= 440 {
            padH = 16; padTop = 17; padBottom = 10; lip = 64; pad = 18; face = 204; cardRadius = 28
            totalTop = 18; totalBottom = 23; artTop = 0.23
        }
        if width <= 365 {
            padH = 10; pad = 15; lip = 59; face = 185; radius = 20; title = 29; name = 18; amount = 20
            amountExact = 16; total = 51; totalExact = 41; data = 15; dataLift = 83; percent = 38
            daysTop = 11; daysInset = -9; foot = 13
        }
        guard text != 1 else { return }
        for path in [\WalletMetrics.lip, \.face, \.dataLift, \.title, \.name, \.amount, \.amountExact, \.caption,
                     \.data, \.percent, \.foot, \.footButton, \.control, \.weekday, \.dayNumber, \.dot, \.dayHeight] {
            self[keyPath: path] *= text
        }
    }

    static func textScale(_ size: DynamicTypeSize) -> CGFloat {
        switch size {
        case .xSmall: return 0.9
        case .small: return 0.94
        case .medium: return 0.97
        case .large: return 1
        case .xLarge: return 1.06
        case .xxLarge: return 1.12
        case .xxxLarge: return 1.18
        default: return 1.3 // accessibility sizes
        }
    }
}

private enum WalletMotion {
    static let toggle = Animation.timingCurve(0.22, 0.82, 0.18, 1, duration: 0.46)
    static func curve(_ duration: Double) -> Animation { .timingCurve(0.22, 0.82, 0.18, 1, duration: duration) }
    static let shift = UnitCurve.bezier(startControlPoint: UnitPoint(x: 0.2, y: 0.7),
                                        endControlPoint: UnitPoint(x: 0.25, y: 1))
}

private func fullCount(_ n: Int) -> String { n.formatted(.number) }

private func percentLabel(_ share: Double) -> String {
    let p = share * 100
    if p > 0 && p < 1 { return "<1%" }
    return "\(Int(p.rounded()))%"
}

/// The owner's daily token wallet: pick a day, see each model's tokens as a stack of cards, open one
/// for its share of the day, then share a picture of it or invite a friend. Nothing is sent without
/// the person choosing where in the share sheet.
struct DailyWallet: View {
    let records: [UsageDay]
    let handle: String?
    let inviteURL: URL

    @Environment(\.colorScheme) private var appScheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var walletScheme: ColorScheme?
    private var scheme: ColorScheme { walletScheme ?? appScheme }
    @AppStorage("burnt.wallet.exact") private var exact = false

    @State private var selected: String?
    @State private var openName: String?
    @State private var openChosen = false
    @State private var shift = 0
    @State private var direction: CGFloat = 0
    @State private var width: CGFloat = 361
    @State private var lastSwipe = Date.distantPast
    @State private var tapped = 0
    @State private var sharing: WalletShare?

    var body: some View {
        let week = WalletDay.week(from: records)
        let index = dayIndex(week)
        let day = week[index]
        let passes = day.passes
        let open = openID(passes)
        let metrics = WalletMetrics(width: width, text: WalletMetrics.textScale(typeSize))

        VStack(spacing: 14) {
            WalletFace(
                week: week, index: index, passes: passes, open: open, exact: exact, metrics: metrics,
                width: width, title: "Daily Wallet",
                footer: day.date.formatted(.dateTime.month(.abbreviated).day().year()),
                shift: shift, direction: direction, motion: !reduceMotion,
                actions: WalletFace.Actions(
                    day: { choose($0, in: week) },
                    toggleExact: { exact.toggle() },
                    togglePass: { id in toggle(id, passes: passes) },
                    collapse: { setOpen(nil) },
                    swipe: { dx in
                        lastSwipe = .now
                        choose(index + (dx < 0 ? 1 : -1), in: week)
                    },
                    theme: { walletScheme = scheme == .dark ? .light : .dark },
                    themeLabel: scheme == .dark ? "Light mode" : "Dark mode"
                )
            )
            .frame(minWidth: 0, maxWidth: 436)
            .environment(\.colorScheme, scheme)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }

            VStack(spacing: 10) {
                Button {
                    sharing = snapshot(week: week, index: index, passes: passes, open: open, handle: handle)
                } label: {
                    Text("Share wallet").primaryButton(enabled: !passes.isEmpty)
                }
                .disabled(passes.isEmpty)
                .accessibilityHint("Shows the picture first. Nothing is sent until you pick where.")

                ShareLink(
                    item: inviteURL,
                    subject: Text("Join me on aitokenmaxxing"),
                    message: Text(inviteMessage(day: day, index: index, passes: passes))
                ) {
                    Text("Invite a friend")
                        .font(.geist(16, .semibold))
                        .foregroundStyle(Palette.bone)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .controlGlass(in: Capsule())
                        .contentShape(Rectangle())
                }
                .accessibilityHint("Opens the share sheet with your invite link")
            }
            .frame(maxWidth: 436)
            .sheet(item: $sharing) { share in
                WalletShareSheet(share: share, inviteURL: inviteURL)
            }
        }
        .frame(maxWidth: .infinity)
        .sensoryFeedback(.selection, trigger: selected)
        .sensoryFeedback(.impact(weight: .light), trigger: tapped)
    }

    // MARK: State

    /// The chosen day, or today, or the latest day this week with tokens when today has none yet.
    private func dayIndex(_ week: [WalletDay]) -> Int {
        if let selected, let i = week.firstIndex(where: { $0.id == selected }) { return i }
        if let today = week.last, today.tokens > 0 { return week.count - 1 }
        return week.lastIndex(where: { $0.tokens > 0 }) ?? week.count - 1
    }

    /// The open card: the one picked (if that model was used this day), else the biggest.
    private func openID(_ passes: [WalletPass]) -> String? {
        if openChosen {
            guard let openName else { return nil }
            if passes.contains(where: { $0.id == openName }) { return openName }
        }
        return passes.last?.id
    }

    private func choose(_ i: Int, in week: [WalletDay]) {
        let current = dayIndex(week)
        guard week.indices.contains(i), i != current else { return }
        direction = i > current ? 1 : -1
        if reduceMotion {
            selected = week[i].id
        } else {
            withAnimation(WalletMotion.toggle) { selected = week[i].id }
        }
        shift += 1
        let day = week[i]
        let spoken: String = "\(fullCount(day.total)) tokens used \(WalletFace.when(day, index: i, count: week.count))"
        AccessibilityNotification.Announcement(spoken).post()
    }

    private func toggle(_ id: String, passes: [WalletPass]) {
        // A horizontal swipe across the cards changes the day; don't also open the card it ended on.
        DispatchQueue.main.async {
            guard Date.now.timeIntervalSince(lastSwipe) > 0.28 else { return }
            setOpen(openID(passes) == id ? nil : id)
        }
    }

    private func setOpen(_ id: String?) {
        openChosen = true
        tapped += 1
        if reduceMotion {
            openName = id
        } else {
            withAnimation(WalletMotion.toggle) { openName = id }
        }
    }

    // MARK: Sharing

    private func inviteMessage(day: WalletDay, index: Int, passes: [WalletPass]) -> String {
        var lines = ["What’s your top model today?"]
        if let top = passes.max(by: { $0.tokens < $1.tokens }), top.name != "All models", top.name != "Other models" {
            switch WalletFace.when(day, index: index, count: 7) {
            case "today": lines.append("Mine is \(top.name).")
            case "yesterday": lines.append("Yesterday mine was \(top.name).")
            case let other: lines.append("\(other.prefix(1).uppercased() + other.dropFirst()) mine was \(top.name).")
            }
        }
        lines.append("Compare with me on aitokenmaxxing.")
        return lines.joined(separator: " ")
    }

    /// A picture of the wallet as it looks now. Only model names and token counts, plus the public
    /// handle: no cost, sessions, computers or tools.
    @MainActor
    private func snapshot(week: [WalletDay], index: Int, passes: [WalletPass], open: String?, handle: String?) -> WalletShare? {
        guard !passes.isEmpty else { return nil }
        let day = week[index]
        let cardWidth: CGFloat = 390
        let card = WalletFace(
            week: week, index: index, passes: passes, open: open ?? passes.last?.id, exact: exact,
            metrics: WalletMetrics(width: cardWidth), width: cardWidth, title: "Daily Wallet",
            footer: day.date.formatted(.dateTime.month(.abbreviated).day().year()), shift: 0, direction: 0, motion: false,
            actions: nil, badge: handle.flatMap { $0.isEmpty ? nil : "@\($0)" } ?? "aitokenmaxxing"
        )
        .frame(width: cardWidth)
        .padding(24)
        .background(Palette.ink)
        .environment(\.colorScheme, scheme)
        .transaction { $0.animation = nil }

        let renderer = ImageRenderer(content: card)
        renderer.scale = 3
        guard let image = renderer.uiImage else { return nil }
        let when = WalletFace.when(day, index: index, count: week.count)
        let summary = "Daily wallet, \(fullCount(day.total)) tokens used \(when). "
            + passes.reversed().map { "\($0.name) \(fullCount($0.tokens))" }.joined(separator: ", ")
        return WalletShare(
            image: image,
            inviteMessage: inviteMessage(day: day, index: index, passes: passes),
            summary: summary
        )
    }
}

/// The wallet card itself. Interactive in the usage screen; static (no actions) for the shared picture.
struct WalletFace: View {
    struct Actions {
        var day: (Int) -> Void
        var toggleExact: () -> Void
        var togglePass: (String) -> Void
        var collapse: () -> Void
        var swipe: (CGFloat) -> Void
        var theme: () -> Void
        var themeLabel: String
    }

    let week: [WalletDay]
    let index: Int
    let passes: [WalletPass]
    let open: String?
    let exact: Bool
    let metrics: WalletMetrics
    let width: CGFloat
    let title: String
    let footer: String
    let shift: Int
    let direction: CGFloat
    let motion: Bool
    let actions: Actions?
    var badge: String?
    @Environment(\.accessibilityReduceTransparency) private var solid
    @Environment(\.colorScheme) private var scheme
    @Namespace private var daySelection

    private var m: WalletMetrics { metrics }
    private var day: WalletDay { week[index] }
    private var when: String { Self.when(day, index: index, count: week.count) }

    static func when(_ day: WalletDay, index: Int, count: Int) -> String {
        if index == count - 1 { return "today" }
        if index == count - 2 { return "yesterday" }
        return "on " + day.date.formatted(.dateTime.weekday(.wide))
    }

    private func count(_ n: Int) -> String { exact ? fullCount(n) : compact(n) }

    var body: some View {
        VStack(spacing: 0) {
            top
            days
                .padding(.top, m.daysTop)
                .padding(.horizontal, m.daysInset)
            total
            pile
            foot.padding(.top, 12)
        }
        .padding(.horizontal, m.padH)
        .padding(.top, m.padTop)
        .padding(.bottom, m.padBottom)
        .foregroundStyle(WalletInk.ink)
        .background {
            let panel = RoundedRectangle(cornerRadius: m.cardRadius, style: .continuous)
            if actions == nil || solid {
                panel.fill(WalletInk.paper)
                    .shadow(color: WalletInk.lift, radius: 18, y: 12)
                    .overlay { panel.strokeBorder(WalletInk.ring) }
            } else {
                panel.fill(.thinMaterial)
                    .shadow(color: WalletInk.lift, radius: 16, y: 8)
                    .overlay { panel.fill(WalletInk.paper.opacity(0.94)) }
                    .overlay { panel.strokeBorder(scheme == .dark ? .white.opacity(0.14) : WalletInk.ring) }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Daily token wallet")
    }

    // MARK: Top and days

    private var top: some View {
        HStack(spacing: 8) {
            Text(title)
                .font(.geist(m.title, .semibold))
                .tracking(-0.055 * m.title)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .accessibilityAddTraits(.isHeader)
                .layoutPriority(actions == nil ? 0 : 1)
            Spacer(minLength: 8)
            if let actions {
                Button(action: actions.theme) {
                    let symbol = scheme == .dark ? "sun.max.fill" : "moon.fill"
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 5) {
                            Image(systemName: symbol)
                            Text(actions.themeLabel).tracking(-0.02 * m.control)
                        }
                        .fixedSize()
                        .padding(.horizontal, 11)
                        Image(systemName: symbol).frame(width: 44)
                    }
                    .font(.geist(m.control, .medium))
                    .accessibilityLabel(actions.themeLabel)
                    .frame(minHeight: 44)
                    .controlGlass(in: Capsule(), interactive: false)
                    .contentShape(Capsule())
                }
                .buttonStyle(WalletPressStyle(motion: motion, scale: 0.97))
                .accessibilityHint("Changes the wallet’s appearance")
            } else if let badge {
                Text(badge)
                    .font(.geist(m.control, .medium))
                    .tracking(-0.02 * m.control)
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 44)
                    .background(WalletInk.well, in: Capsule())
            }
        }
        .padding(.horizontal, 4)
    }

    private var days: some View {
        HStack(spacing: 0) {
            ForEach(Array(week.enumerated()), id: \.element.id) { i, d in
                let on = i == index
                tappable(actions.map { a -> () -> Void in { a.day(i) } }) {
                    VStack(spacing: 3) {
                        Text(d.date.formatted(.dateTime.weekday(.abbreviated)))
                            .font(.geist(m.weekday, .medium))
                            .tracking(-0.01 * m.weekday)
                            .foregroundStyle(on ? WalletInk.ink : WalletInk.quiet)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                        Text("\(Calendar.current.component(.day, from: d.date))")
                            .font(.geist(m.dayNumber, .semibold))
                            .monospacedDigit()
                            .foregroundStyle(on ? WalletInk.paper : WalletInk.ink)
                            .frame(width: m.dot, height: m.dot)
                            .background {
                                if on {
                                    if actions == nil {
                                        Circle().fill(WalletInk.ink)
                                    } else {
                                        Circle().fill(WalletInk.ink)
                                            .matchedGeometryEffect(id: "date", in: daySelection)
                                    }
                                }
                            }
                    }
                    .frame(maxWidth: .infinity, minHeight: m.dayHeight)
                    .contentShape(Rectangle())
                    .animation(motion ? WalletMotion.curve(0.2) : nil, value: on)
                }
                .accessibilityLabel((i == week.count - 1 ? "Today, " : "")
                                    + d.date.formatted(.dateTime.weekday(.wide).month(.wide).day()))
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Day of the week")
    }

    // MARK: Total

    private var total: some View {
        tappable(actions?.toggleExact) {
            VStack(spacing: 5) {
                Text(count(day.total))
                    .font(.geist(exact ? m.totalExact : m.total, .semibold))
                    .tracking(-0.075 * (exact ? m.totalExact : m.total))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.4)
                    .frame(height: m.total * 1.18)
                    .modifier(DayShift(trigger: shift, direction: direction, index: 0, enabled: motion))
                Text(day.total > 0 || index != week.count - 1 ? "tokens used \(when)" : "Nothing synced today yet")
                    .font(.geist(m.caption, .medium))
                    .tracking(-0.025 * m.caption)
                    .foregroundStyle(WalletInk.quiet)
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, m.totalTop)
            .padding(.bottom, m.totalBottom)
            .contentShape(Rectangle())
        }
        .accessibilityLabel("\(fullCount(day.total)) tokens used \(when)")
        .accessibilityHint("Double tap for \(exact ? "rounded" : "exact") counts. Swipe up or down to change the day.")
        .accessibilityAdjustableAction { step in
            switch step {
            case .increment: actions?.day(index + 1)
            case .decrement: actions?.day(index - 1)
            @unknown default: break
            }
        }
    }

    // MARK: Cards

    @ViewBuilder private var pile: some View {
        if passes.isEmpty {
            Text(index == week.count - 1 ? "Run \(kSyncCommand) to fill today's wallet." : "No tokens synced \(when).")
                .font(.geist(m.caption, .medium))
                .tracking(-0.025 * m.caption)
                .foregroundStyle(WalletInk.quiet)
                .multilineTextAlignment(.center)
                .padding(.horizontal, m.pad)
                .frame(maxWidth: .infinity, minHeight: m.lip * 1.6)
                .background(WalletInk.well, in: RoundedRectangle(cornerRadius: m.radius, style: .continuous))
                .contentShape(Rectangle())
                .simultaneousGesture(swipe)
        } else {
            let cardWidth = max(1, width - 2 * m.padH)
            VStack(spacing: -m.radius) {
                ForEach(Array(passes.enumerated()), id: \.element.id) { i, pass in
                    WalletPassView(
                        pass: pass, isOpen: pass.id == open, isFirst: i == 0, isLast: i == passes.count - 1,
                        metrics: m, width: cardWidth, amount: count(pass.tokens), exact: exact, when: when,
                        shift: shift, direction: direction, order: i + 1, motion: motion,
                        action: actions.map { a -> () -> Void in { a.togglePass(pass.id) } }
                    )
                }
            }
            .simultaneousGesture(swipe)
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Tokens used by model")
            .accessibilityAction(.escape) { actions?.collapse() }
            .accessibilityAction(named: "Next day") { actions?.day(index + 1) }
            .accessibilityAction(named: "Previous day") { actions?.day(index - 1) }
        }
    }

    /// Swipe the cards sideways to step through the days, like the design.
    private var swipe: some Gesture {
        DragGesture(minimumDistance: 24).onEnded { value in
            let dx = value.translation.width, dy = value.translation.height
            guard let actions, abs(dx) > max(42, abs(dy) * 1.5) else { return }
            actions.swipe(dx)
        }
    }

    /// A plain button in the usage screen; just the label in the shared picture.
    @ViewBuilder private func tappable<L: View>(_ action: (() -> Void)?, @ViewBuilder label: () -> L) -> some View {
        if let action {
            Button(action: action, label: label).buttonStyle(.plain)
        } else {
            label()
        }
    }

    // MARK: Footer

    private var foot: some View {
        ViewThatFits(in: .horizontal) {
            footerItems(stacked: false)
            footerItems(stacked: true)
        }
        .padding(.horizontal, 4)
    }

    private func footerItems(stacked: Bool) -> some View {
        let layout = stacked ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
        return layout {
            Text(footer)
                .font(.geist(m.foot, .medium))
                .tracking(-0.022 * m.foot)
                .foregroundStyle(WalletInk.quiet)
                .lineLimit(2)
                .minimumScaleFactor(0.85)
            if !stacked { Spacer(minLength: 8) }
            if let actions {
                Button(action: actions.toggleExact) {
                    Text(exact ? "Round counts" : "Show exact counts")
                        .font(.geist(m.footButton, .semibold))
                        .tracking(-0.022 * m.footButton)
                        .lineLimit(1)
                        .minimumScaleFactor(0.9)
                        .padding(.horizontal, 11)
                        .frame(maxWidth: stacked ? .infinity : nil, minHeight: 44)
                        .controlGlass(in: Capsule(), interactive: false)
                        .contentShape(Rectangle())
                }
                .buttonStyle(WalletPressStyle(motion: motion, scale: 0.97))
            } else {
                Text("aitokenmaxxing")
                    .font(.geist(m.footButton, .semibold))
                    .tracking(-0.022 * m.footButton)
                    .frame(maxWidth: stacked ? .infinity : nil, minHeight: 44)
            }
        }
    }
}

/// One model's card: a lip with its name and tokens, opening to its share of the day and fold art.
struct WalletPassView: View {
    let pass: WalletPass
    let isOpen: Bool
    let isFirst: Bool
    let isLast: Bool
    let metrics: WalletMetrics
    let width: CGFloat
    let amount: String
    let exact: Bool
    let when: String
    let shift: Int
    let direction: CGFloat
    let order: Int
    let motion: Bool
    let action: (() -> Void)?
    @Environment(\.accessibilityReduceTransparency) private var solid

    private var m: WalletMetrics { metrics }
    private var height: CGFloat { (isOpen ? m.face : m.lip) + (isLast ? 0 : m.radius) }
    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: m.radius, style: .continuous) }
    // No backdrop is available in the exported ImageRenderer picture.
    private var frosted: Bool { action != nil && !solid }

    var body: some View {
        Group {
            if let action {
                Button(action: action) { card }
                    .buttonStyle(WalletPressStyle(motion: motion, scale: 0.988))
            } else {
                card
            }
        }
        .accessibilityLabel("\(pass.name), \(fullCount(pass.tokens)) tokens \(when)"
                                + (isOpen ? ", \(percentLabel(pass.share)) of daily usage" : ""))
        .accessibilityValue(isOpen ? "Open" : "")
        .accessibilityHint(isOpen ? "Double tap to close" : "Double tap for its share of the day")
    }

    private var card: some View {
        let ink = pass.tone.inkColor
        let artWidth = width * 0.6
        let artX = width - artWidth + width * (isFirst ? 0.05 : 0.08)
        return ZStack(alignment: .topLeading) {
            FoldArt(tone: pass.tone, share: pass.share, width: artWidth, motion: motion)
                .rotationEffect(.degrees(isOpen ? 0 : 8), anchor: UnitPoint(x: 0.6, y: 0.6))
                .offset(y: isOpen ? 0 : 27)
                .animation(motion ? WalletMotion.curve(isOpen ? 0.5 : 0.4).delay(isOpen ? 0.015 : 0) : nil, value: isOpen)
                .opacity(isOpen ? 1 : 0)
                .animation(motion ? .easeOut(duration: isOpen ? 0.25 : 0.16).delay(isOpen ? 0.06 : 0) : nil, value: isOpen)
                .offset(x: artX, y: m.face * m.artTop)
                .allowsHitTesting(false)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 0) {
                Text(percentLabel(pass.share))
                    .font(.geist(m.percent, .semibold))
                    .tracking(-0.07 * m.percent)
                    .monospacedDigit()
                    .padding(.bottom, 4)
                    .modifier(DayShift(trigger: shift, direction: direction, index: order * 2, enabled: motion))
                Text("of daily usage")
                    .font(.geist(m.data, .medium))
                    .tracking(-0.03 * m.data)
            }
            .foregroundStyle(ink)
            .offset(y: isOpen ? 0 : 14)
            .animation(motion ? WalletMotion.curve(isOpen ? 0.5 : 0.28).delay(isOpen ? 0.015 : 0) : nil, value: isOpen)
            .opacity(isOpen ? 1 : 0)
            .animation(motion ? .easeOut(duration: isOpen ? 0.25 : 0.14).delay(isOpen ? 0.06 : 0) : nil, value: isOpen)
            .offset(x: m.pad, y: m.face - m.dataLift)
            .accessibilityHidden(true)

            HStack(spacing: 6) {
                Text(pass.name)
                    .font(.geist(m.name, .semibold))
                    .tracking(-0.045 * m.name)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .minimumScaleFactor(0.75)
                Spacer(minLength: 6)
                Text(amount)
                    .font(.geist(exact ? m.amountExact : m.amount, .semibold))
                    .tracking(-0.06 * (exact ? m.amountExact : m.amount))
                    .monospacedDigit()
                    .lineLimit(1)
                    .fixedSize()
                    .layoutPriority(1)
                    .modifier(DayShift(trigger: shift, direction: direction, index: order * 2 - 1, enabled: motion))
            }
            .foregroundStyle(ink)
            .padding(.horizontal, m.pad)
            .frame(width: width, height: m.lip)
        }
        .frame(width: width, height: height, alignment: .topLeading)
        .clipShape(shape)
        .overlay {
            if !frosted {
                shape.strokeBorder(
                    LinearGradient(stops: [.init(color: .white.opacity(0.27), location: 0),
                                           .init(color: .white.opacity(0), location: min(0.06, 6 / max(height, 1)))],
                                   startPoint: .top, endPoint: .bottom),
                    lineWidth: 1
                )
                .allowsHitTesting(false)
            }
        }
        .background {
            shape.fill(frosted ? AnyShapeStyle(.ultraThinMaterial) : AnyShapeStyle(pass.tone.paperColor))
                .shadow(color: .black.opacity(0.095), radius: 4.5, y: -2)
                .shadow(color: isLast ? WalletInk.ground : .clear, radius: 9, y: 8)
                .overlay { if frosted { passTint } }
                .allowsHitTesting(false)
        }
        .contentShape(shape)
    }

    private var passTint: some View {
        // Only the inset edge catches light. Keep the ink and folds above the material.
        let edge = LinearGradient(
            colors: [.white.opacity(0.9), .white.opacity(0.12), .white.opacity(0.5)],
            startPoint: .topLeading, endPoint: .bottomTrailing
        )
        return shape.fill(pass.tone.paperColor.opacity(0.98)
            .shadow(.inner(color: .white.opacity(0.36), radius: 5, y: 2)))
            .overlay { shape.strokeBorder(edge, lineWidth: 1) }
    }
}

/// Press feedback: a slight squeeze, as in the design.
struct WalletPressStyle: ButtonStyle {
    var motion: Bool
    var scale: CGFloat
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && motion ? scale : 1)
            .opacity(configuration.isPressed && !motion ? 0.72 : 1)
            .animation(motion ? WalletMotion.curve(0.3) : nil, value: configuration.isPressed)
    }
}

/// Numbers slide in from the direction of the new day, one after another (the design's day change).
private struct DayShift: ViewModifier {
    struct Frame { var opacity: Double = 1; var y: CGFloat = 0 }
    let trigger: Int
    let direction: CGFloat
    let index: Int
    let enabled: Bool

    func body(content: Content) -> some View {
        content.keyframeAnimator(initialValue: Frame(), trigger: trigger) { view, frame in
            view.opacity(frame.opacity).offset(y: frame.y)
        } keyframes: { _ in
            let wait = 0.012 * Double(index)
            let from: CGFloat = enabled ? direction * 10 : 0
            KeyframeTrack(\.opacity) {
                LinearKeyframe(enabled ? 0.15 : 1, duration: 0.001)
                LinearKeyframe(enabled ? 0.15 : 1, duration: wait)
                LinearKeyframe(1, duration: enabled ? 0.245 : 0.001, timingCurve: WalletMotion.shift)
            }
            KeyframeTrack(\.y) {
                LinearKeyframe(from, duration: 0.001)
                LinearKeyframe(from, duration: wait)
                LinearKeyframe(0, duration: enabled ? 0.245 : 0.001, timingCurve: WalletMotion.shift)
            }
        }
    }
}

// MARK: Fold art

/// Each model's folded-paper construction, drawn from individual planes (ported from the design's SVG).
/// The planes light up in proportion to the model's share of the day; the rest sit in shade.
struct FoldArt: View {
    let tone: WalletTone
    let share: Double
    let width: CGFloat
    var motion = true

    var body: some View {
        let layers = FoldLayer.layers(for: tone)
        let lit = Int((Double(layers.count) * min(max(share, 0), 1)).rounded())
        let scale = width / 245
        ZStack(alignment: .topLeading) {
            ForEach(layers) { layer in
                let faint = layer.id < layers.count - lit
                ZStack(alignment: .topLeading) {
                    layer.path.fill(layer.shadow).offset(layer.back)
                    layer.path.fill(faint ? layer.shade : layer.face)
                        .animation(motion ? .easeInOut(duration: 0.24).delay(Double(layer.id) * 0.007) : nil, value: faint)
                    layer.path.stroke(layer.edge, lineWidth: 1.15)
                }
            }
        }
        .frame(width: 245, height: 225, alignment: .topLeading)
        .scaleEffect(scale, anchor: .topLeading)
        .frame(width: width, height: 225 * scale, alignment: .topLeading)
        .drawingGroup()
    }
}

struct FoldLayer: Identifiable {
    let id: Int
    let path: Path
    let back: CGSize
    let face: Color
    let shade: Color
    let shadow: Color
    let edge: Color

    @MainActor private static var cache: [WalletTone: [FoldLayer]] = [:]

    @MainActor static func layers(for tone: WalletTone) -> [FoldLayer] {
        if let hit = cache[tone] { return hit }
        let made = build(tone)
        cache[tone] = made
        return made
    }

    private static func build(_ tone: WalletTone) -> [FoldLayer] {
        let i = tone.shape
        let turns = [22, 21, 18, 25][i]
        let pi = Double.pi
        return (0..<turns).map { n in
            let t = Double(n) / Double(turns - 1)
            let points: [CGPoint]
            let corner: Double
            switch i {
            case 3:
                let a = -2.97 + 2.45 * t
                func pt(_ x: Double, _ y: Double) -> CGPoint {
                    CGPoint(x: 150 + x * cos(a) - y * sin(a), y: 157 + x * sin(a) + y * cos(a))
                }
                points = [pt(14, -6), pt(107 + 16 * t, -29), pt(135 + 9 * t, 0), pt(89, 17), pt(12, 6)]
                corner = 0.075
            case 2:
                let a = 0.15 + 1.68 * t
                points = (0..<4).map { k in
                    let u = a + Double(k) * pi / 2
                    return CGPoint(x: 122 + 94 * cos(u), y: 155 - 91 * t + 43 * sin(u))
                }
                corner = 0.2
            case 1:
                let a = 0.15 + pi * 1.28 * t
                let cx = 132 + 57 * cos(a), cy = 114 + 42 * sin(a)
                let rad = 50 + 25 * t
                points = (0..<32).map { k in
                    let u = 2 * Double(k) * pi / 32
                    return CGPoint(x: cx + rad * (cos(u) * cos(a) - 0.32 * sin(u) * sin(a)),
                                   y: cy + rad * (cos(u) * sin(a) + 0.32 * sin(u) * cos(a)) * 0.9)
                }
                corner = 0.45
            default:
                let a = t * 1.2
                points = (0..<6).map { k in
                    let u = a + Double(k) * pi / 3
                    return CGPoint(x: 70 + 105 * t + 38 * cos(u), y: 144 - 72 * t + 68 * sin(u) - 18 * cos(u))
                }
                corner = 0.055
            }
            let light = (1 + cos(pi * 2 * t + 0.95)) * 0.5
            return FoldLayer(
                id: n,
                path: rounded(points, corner),
                back: i == 3 ? CGSize(width: -2.3, height: 2.1) : CGSize(width: 0, height: 3.3),
                face: blend(tone.mid, tone.high, 0.5 * light + 0.17),
                shade: blend(tone.low, tone.mid, 0.61 + 0.28 * light),
                shadow: blend(tone.low, tone.mid, 0.55 * t),
                edge: blend(tone.mid, tone.high, 0.58 + 0.37 * light)
            )
        }
    }

    /// A closed polygon whose corners are cut into quadratic curves, `k` of the way along each side.
    private static func rounded(_ pts: [CGPoint], _ k: Double) -> Path {
        func mix(_ a: CGPoint, _ b: CGPoint) -> CGPoint {
            CGPoint(x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k)
        }
        var path = Path()
        let n = pts.count
        for j in 0..<n {
            let pre = mix(pts[j], pts[(j + n - 1) % n]), post = mix(pts[j], pts[(j + 1) % n])
            if j == 0 { path.move(to: pre) } else { path.addLine(to: pre) }
            path.addQuadCurve(to: post, control: pts[j])
        }
        path.closeSubpath()
        return path
    }

    private static func blend(_ a: UInt, _ b: UInt, _ f: Double) -> Color {
        func channel(_ hex: UInt, _ shift: UInt) -> Double { Double((hex >> shift) & 0xFF) }
        func mixed(_ shift: UInt) -> UInt {
            UInt((channel(a, shift) + (channel(b, shift) - channel(a, shift)) * f).rounded())
        }
        return Color(hex: (mixed(16) << 16) | (mixed(8) << 8) | mixed(0))
    }
}

// MARK: Share sheet

struct WalletShare: Identifiable {
    let id = UUID()
    let image: UIImage
    let inviteMessage: String
    /// What VoiceOver reads for the picture.
    let summary: String
}

/// Shows exactly what will be shared before the system share sheet opens. Nothing is sent from here.
struct WalletShareSheet: View {
    let share: WalletShare
    let inviteURL: URL
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let picture = Image(uiImage: share.image)
        ZStack {
            AuroraBackground()
            ScrollView {
                VStack(spacing: 18) {
                    HStack {
                        Spacer()
                        Button { dismiss() } label: {
                            Image(systemName: "xmark")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundStyle(Palette.bone)
                                .frame(width: 34, height: 34)
                                .controlGlass(in: Circle())
                                .frame(width: 44, height: 44)
                                .contentShape(Rectangle())
                        }
                        .accessibilityLabel("Close")
                    }

                    VStack(spacing: 8) {
                        Text("What’s Your Top Model Today?")
                            .font(.display(27, .bold))
                            .foregroundStyle(Palette.bone)
                            .accessibilityAddTraits(.isHeader)
                        Text("The picture shows your public handle, models and tokens. Your invite link stays separate.")
                            .font(.geist(16))
                            .foregroundStyle(Palette.fog)
                    }
                    .multilineTextAlignment(.center)

                    picture
                        .resizable()
                        .scaledToFit()
                        .frame(maxWidth: 436)
                        .accessibilityLabel(share.summary)

                    ShareLink(
                        item: picture,
                        subject: Text("My day on aitokenmaxxing"),
                        preview: SharePreview("My day on aitokenmaxxing", image: picture)
                    ) {
                        Text("Share picture").primaryButton()
                    }
                    .frame(maxWidth: 436)

                    ShareLink(
                        item: inviteURL,
                        subject: Text("Join me on aitokenmaxxing"),
                        message: Text(share.inviteMessage)
                    ) {
                        Text("Invite a friend")
                            .font(.geist(16, .semibold))
                            .foregroundStyle(Palette.bone)
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .controlGlass(in: Capsule())
                            .contentShape(Rectangle())
                    }
                    .frame(maxWidth: 436)
                }
                .padding(18)
                .padding(.bottom, 24)
                .frame(maxWidth: .infinity)
            }
        }
        .presentationDragIndicator(.visible)
    }
}

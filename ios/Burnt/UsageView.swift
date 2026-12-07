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
    var onSignIn: () -> Void = {}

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
                    if !model.isAuthenticated && !model.loadingAccount {
                        signedOut
                    } else if model.usage.isEmpty && (model.loadingUsage || !model.usageLoaded) {
                        ProgressView().tint(Palette.bone).padding(.top, 60)
                    } else if model.usage.isEmpty {
                        gettingStarted
                    } else {
                        let trends = UsageTrends(days: model.usage, rank: model.usageRank)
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
            .refreshable { await model.loadUsage() }
            #if DEBUG
            // Screenshots: BURNT_SCROLL=models|daily|weekly|activity|insights scrolls to that section.
            .task(id: model.usageLoaded) {
                guard let target = ProcessInfo.processInfo.environment["BURNT_SCROLL"], model.usageLoaded else { return }
                try? await Task.sleep(nanoseconds: 600_000_000)
                proxy.scrollTo(target, anchor: .top)
            }
            #endif
        }
        .onChange(of: scenePhase) { _, phase in
            // Ran the command on the computer, then picked up the phone: show the new numbers.
            if phase == .active { Task { await model.loadUsage() } }
        }
        .sensoryFeedback(.success, trigger: copied) { _, now in now }
    }

    private var summary: UsageSummary { UsageSummary(inRange) }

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
        .glass(radius: 999)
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

    private var signedOut: some View {
        VStack(spacing: 20) {
            TokenMark(size: 64)
            VStack(spacing: 8) {
                Text("Track Your Tokens").font(.display(26, .bold)).foregroundStyle(Palette.bone)
                Text("Sign in to see your AI token usage from every tool and computer you use.")
                    .font(.geist(16)).foregroundStyle(Palette.fog)
                    .multilineTextAlignment(.center)
            }
            Button("Sign in", action: onSignIn).primaryButton()
        }
        .padding(.vertical, 32)
        .padding(.horizontal, 22)
        .frame(maxWidth: .infinity)
        .glass(stroke: true)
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

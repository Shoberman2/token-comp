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
                    rangePicker
                    totals
                    chart
                    if !summary.tools.isEmpty { toolsCard }
                    if !summary.models.isEmpty { modelsCard }
                    facts
                    syncFooter
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 130)
        }
        .refreshable { await model.loadUsage() }
        .onChange(of: scenePhase) { _, phase in
            // Ran the command on the computer, then picked up the phone: show the new numbers.
            if phase == .active { Task { await model.loadUsage() } }
        }
        .sensoryFeedback(.success, trigger: copied) { _, now in now }
    }

    private var summary: UsageSummary { UsageSummary(inRange) }

    // MARK: Sections

    private var header: some View {
        HStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Usage").font(.display(26, .bold)).foregroundStyle(Palette.bone)
                Text("Every AI coding tool, every computer").font(.subheadline).foregroundStyle(Palette.fog)
            }
            Spacer()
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
                        .font(.system(size: 14, weight: .semibold))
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
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(Palette.fog)
            Text(costLine(s))
                .font(.system(size: 16))
                .foregroundStyle(Palette.fog)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 26)
        .padding(.horizontal, 18)
        .glass(stroke: true)
    }

    private func costLine(_ s: UsageSummary) -> String {
        if s.tokens == 0 { return range == .today ? "Nothing synced for today yet" : "Nothing synced in this range" }
        var parts = ["\(usd(s.cost)) at API prices"]
        if s.sessions > 0 { parts.append("\(s.sessions) session\(s.sessions == 1 ? "" : "s")") }
        return parts.joined(separator: " · ")
    }

    private struct Bar: Identifiable {
        let id: String
        let date: Date
        let tokens: Int
        let highlighted: Bool
    }

    private var chart: some View {
        let byDay = Dictionary(model.usage.map { ($0.day, $0.tokens) }, uniquingKeysWith: +)
        let start = range.span.map { DayKey.back($0 - 1) }
        let bars: [Bar] = (0..<30).reversed().compactMap { back in
            let key = DayKey.back(back)
            guard let date = DayKey.date(key) else { return nil }
            return Bar(id: key, date: date, tokens: byDay[key] ?? 0, highlighted: start.map { key >= $0 } ?? true)
        }
        return VStack(alignment: .leading, spacing: 12) {
            Text("Last 30 Days").font(.display(17, .bold)).foregroundStyle(Palette.bone)
            Chart(bars) { bar in
                BarMark(
                    x: .value("Day", bar.date, unit: .day),
                    y: .value("Tokens", bar.tokens)
                )
                .foregroundStyle(bar.highlighted ? Palette.bone : Palette.smoke)
                .cornerRadius(3)
            }
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 3)) { value in
                    AxisValueLabel {
                        if let v = value.as(Double.self) {
                            Text(compact(v)).font(.system(size: 12)).foregroundStyle(Palette.dim)
                        }
                    }
                }
            }
            .chartXAxis {
                // Four dates a week apart, the last one six days back, so no label is cut off at
                // the chart's right edge.
                AxisMarks(values: [27, 20, 13, 6].compactMap { DayKey.date(DayKey.back($0)) }) { value in
                    AxisValueLabel {
                        if let d = value.as(Date.self) {
                            Text(d.formatted(.dateTime.month(.abbreviated).day()))
                                .font(.system(size: 12)).foregroundStyle(Palette.dim)
                        }
                    }
                }
            }
            .frame(height: 160)
            .animation(.snappy, value: range)
        }
        .padding(18)
        .glass(stroke: true)
    }

    private var toolsCard: some View {
        let s = summary
        let top = max(1, s.tools.first?.tokens ?? 1)
        return VStack(alignment: .leading, spacing: 16) {
            Text("By Tool").font(.display(17, .bold)).foregroundStyle(Palette.bone)
            ForEach(s.tools, id: \.name) { tool in
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(tool.name).font(.system(size: 16, weight: .semibold)).foregroundStyle(Palette.bone)
                        Spacer()
                        Text(compact(tool.tokens)).font(.system(size: 16, weight: .semibold)).monospacedDigit()
                            .foregroundStyle(Palette.bone)
                        Text(share(tool.tokens, of: s.tokens)).font(.system(size: 14)).monospacedDigit()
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
        .padding(18)
        .glass(stroke: true)
    }

    private var modelsCard: some View {
        let s = summary
        return VStack(alignment: .leading, spacing: 14) {
            Text("By Model").font(.display(17, .bold)).foregroundStyle(Palette.bone)
            ForEach(s.models.prefix(6), id: \.name) { m in
                HStack {
                    Text(m.name).font(.system(size: 16)).foregroundStyle(Palette.bone).lineLimit(1)
                    Spacer()
                    Text(compact(m.tokens)).font(.system(size: 16, weight: .semibold)).monospacedDigit()
                        .foregroundStyle(Palette.bone)
                    Text((m.cost ?? 0) > 0 ? usd(m.cost ?? 0) : "")
                        .font(.system(size: 14)).monospacedDigit().foregroundStyle(Palette.dim)
                        .frame(width: 70, alignment: .trailing)
                }
            }
        }
        .padding(18)
        .glass(stroke: true)
    }

    private var facts: some View {
        let s = summary
        let best = model.usage.max { $0.tokens < $1.tokens }
        var rows: [(String, String)] = []
        if let share = s.cacheShare { rows.append(("Read from cache", "\(Int((share * 100).rounded()))%")) }
        rows.append(("Streak", streakText))
        if let best { rows.append(("Biggest day", "\(compact(best.tokens)) on \(DayKey.label(best.day))")) }
        if s.computers > 1 { rows.append(("Computers", "\(s.computers)")) }
        return VStack(alignment: .leading, spacing: 18) {
            ForEach(rows, id: \.0) { label, value in
                VStack(alignment: .leading, spacing: 3) {
                    Text(label).font(.system(size: 13, weight: .medium)).foregroundStyle(Palette.dim)
                    Text(value).font(.system(size: 17, weight: .semibold)).foregroundStyle(Palette.bone)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .glass(stroke: true)
    }

    private var streakText: String {
        let days = Set(model.usage.filter { $0.tokens > 0 }.map(\.day))
        var back = days.contains(DayKey.back(0)) ? 0 : 1
        var count = 0
        while days.contains(DayKey.back(back)) {
            count += 1
            back += 1
        }
        return count == 1 ? "1 day" : "\(count) days"
    }

    private var syncFooter: some View {
        let last = model.usage.map(\.lastActivityAt).max()
        return VStack(spacing: 10) {
            if let last, !timeAgo(last).isEmpty {
                Text("Last activity \(timeAgo(last)) ago")
                    .font(.system(size: 14)).foregroundStyle(Palette.dim)
            }
            Text("Run \(Text(kSyncCommand).font(.system(size: 15, design: .monospaced)).foregroundStyle(Palette.bone)) on your computer to update.")
                .font(.system(size: 15)).foregroundStyle(Palette.fog)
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
                Text("Run this once on your computer. It reads Claude Code, Codex, Gemini CLI, OpenCode, Copilot and 11 more AI coding tools, and your daily usage shows up here.")
                    .font(.system(size: 16)).foregroundStyle(Palette.fog)
                    .multilineTextAlignment(.center)
            }
            Text(kSyncCommand)
                .font(.system(size: 17, weight: .medium, design: .monospaced))
                .foregroundStyle(Palette.bone)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .background(Palette.panel2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .textSelection(.enabled)
            copyButton(primary: true)
            ShareLink(item: kSyncCommand) {
                Text("Send to my computer")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(Palette.bone)
                    .frame(minHeight: 44)
            }
            Text("Already ran it? Pull down to refresh.")
                .font(.system(size: 14)).foregroundStyle(Palette.dim)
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
                    .font(.system(size: 16)).foregroundStyle(Palette.fog)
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
                    .font(.system(size: 16, weight: .semibold))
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

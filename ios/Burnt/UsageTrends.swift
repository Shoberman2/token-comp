import Charts
import SwiftUI

/// Where someone's last 30 days rank among everyone who syncs (from /api/usage; nil until 5 people sync).
struct PeerRank: Codable, Hashable {
    /// Share of the other people they burned more than, 0...1.
    let value: Double
    let people: Int
}

/// What only synced data can tell: how usage moves over time, and stats across every synced day.
/// Built on the phone from the days /api/usage returns (up to a year).
struct UsageTrends {
    struct Point: Identifiable, Hashable {
        let id: String // yyyy-MM-dd of the day, or of a week's first day
        let date: Date
        let tokens: Int
    }

    struct Fact: Identifiable {
        var id: String { label }
        let label: String
        let value: String
        let note: String
    }

    /// The last 30 days, oldest first.
    var daily: [Point] = []
    /// Tokens a day across the last 30 days, or since the first synced day when that is more recent.
    var dailyAverage: Double = 0
    /// The first synced day when it falls inside the last 30 days (the average covers only since then).
    var averageSince: String?
    /// Against the 30 days before, only when syncing covered all of them.
    var change30: Double?
    /// Weeks from the first synced week, at most 12, oldest first. The last is this week so far.
    var weekly: [Point] = []
    /// 20 weeks of days for the activity map, starting on the first day of a week, ending today.
    var heat: [Point] = []
    var facts: [Fact] = []

    private static let novelTokens = 120_000.0 // about 90,000 words at 0.75 words a token
    static let heatWeeks = 20

    init(days: [UsageDay], rank: PeerRank?, now: Date = .now) {
        let cal = Calendar.current
        let tokens = Dictionary(days.map { ($0.day, $0.tokens) }, uniquingKeysWith: +)
        let active = days.filter { $0.tokens > 0 }.sorted { $0.day < $1.day }
        let todayKey = DayKey.key(now)
        guard let first = active.first, let firstDate = DayKey.date(first.day),
              let today = DayKey.date(todayKey) else { return }

        func daysBetween(_ a: Date, _ b: Date) -> Int { cal.dateComponents([.day], from: a, to: b).day ?? 0 }
        func weekStart(_ d: Date) -> Date { cal.dateInterval(of: .weekOfYear, for: d)?.start ?? cal.startOfDay(for: d) }
        let span = max(1, daysBetween(firstDate, today) + 1) // calendar days since the first synced day

        // Last 30 days, and the 30 before.
        daily = (0..<30).reversed().compactMap { back in
            let key = DayKey.back(back, from: now)
            return DayKey.date(key).map { Point(id: key, date: $0, tokens: tokens[key] ?? 0) }
        }
        let sum30 = daily.reduce(0) { $0 + $1.tokens }
        dailyAverage = Double(sum30) / Double(min(30, span))
        if span < 30 { averageSince = first.day }
        let prevStart = DayKey.back(59, from: now), prevEnd = DayKey.back(30, from: now)
        let prev30 = active.filter { $0.day >= prevStart && $0.day <= prevEnd }.reduce(0) { $0 + $1.tokens }
        if first.day <= prevStart, prev30 > 0 { change30 = Double(sum30) / Double(prev30) - 1 }

        // Week by week, from the first synced week.
        var byWeek: [String: Int] = [:]
        for d in active {
            if let date = DayKey.date(d.day) { byWeek[DayKey.key(weekStart(date)), default: 0] += d.tokens }
        }
        let thisWeek = weekStart(now)
        let firstWeek = weekStart(firstDate)
        weekly = (0..<12).reversed().compactMap { back in
            guard let start = cal.date(byAdding: .weekOfYear, value: -back, to: thisWeek), start >= firstWeek else { return nil }
            let key = DayKey.key(start)
            return Point(id: key, date: start, tokens: byWeek[key] ?? 0)
        }

        // Activity map.
        if var day = cal.date(byAdding: .weekOfYear, value: -(Self.heatWeeks - 1), to: thisWeek) {
            while day <= today {
                let key = DayKey.key(day)
                heat.append(Point(id: key, date: day, tokens: tokens[key] ?? 0))
                guard let next = cal.date(byAdding: .day, value: 1, to: day) else { break }
                day = next
            }
        }

        // Stats across every synced day.
        let total = active.reduce(0) { $0 + $1.tokens }
        let cost = active.reduce(0.0) { $0 + $1.cost }
        let sessions = active.reduce(0) { $0 + $1.sessions }
        var cached = 0.0, weighed = 0.0, fresh = 0.0
        for d in active {
            guard let share = d.cacheShare else { continue }
            cached += share * Double(d.tokens)
            weighed += Double(d.tokens)
            fresh += (1 - share) * Double(d.tokens)
        }

        var facts: [Fact] = []
        if weighed > 0 {
            let share = cached / weighed
            facts.append(Fact(label: "Served from cache", value: Self.pct(share, 1), note: "of every token read"))
            facts.append(Fact(
                label: "Fresh tokens",
                value: compact(fresh),
                note: fresh >= Self.novelTokens
                    ? "About \(Int((fresh / Self.novelTokens).rounded()).formatted()) novels of text"
                    : "New text in and out"
            ))
        }

        // Busiest weekday, once there are two weeks to compare.
        if span >= 14 {
            var sums = [Int](repeating: 0, count: 8), counts = [Int](repeating: 0, count: 8)
            for back in 0..<span {
                guard let date = cal.date(byAdding: .day, value: -back, to: today) else { continue }
                let weekday = cal.component(.weekday, from: date)
                sums[weekday] += tokens[DayKey.key(date)] ?? 0
                counts[weekday] += 1
            }
            let overall = Double(total) / Double(span)
            let best = (1...7).max { a, b in
                Double(sums[a]) / Double(max(1, counts[a])) < Double(sums[b]) / Double(max(1, counts[b]))
            }
            if let best, overall > 0 {
                let avg = Double(sums[best]) / Double(max(1, counts[best]))
                let above = avg / overall - 1
                facts.append(Fact(
                    label: "Busiest day",
                    value: cal.weekdaySymbols[best - 1],
                    note: above > 0.02 ? "\(Self.pct(above)) above an average day" : "About the same every day"
                ))
            }
        }

        if sessions > 0 {
            facts.append(Fact(label: "Per session", value: compact(Double(total) / Double(sessions)), note: "Across \(sessions.formatted()) sessions"))
        }

        // Streaks: the current one (counting from today or yesterday) and the longest.
        let activeDays = Set(active.map(\.day))
        var back = activeDays.contains(todayKey) ? 0 : 1
        var current = 0
        while activeDays.contains(DayKey.back(back, from: now)) { current += 1; back += 1 }
        var longest = 0, run = 0
        var previous: Date?
        for d in active {
            guard let date = DayKey.date(d.day) else { continue }
            run = previous.map { daysBetween($0, date) == 1 } == true ? run + 1 : 1
            longest = max(longest, run)
            previous = date
        }
        facts.append(Fact(label: "Streak", value: Self.days(current), note: "Longest: \(Self.days(longest))"))

        if let best = active.max(by: { $0.tokens < $1.tokens }) {
            facts.append(Fact(label: "Biggest day", value: compact(best.tokens), note: DayKey.label(best.day)))
        }

        // This month, and the pace it is on.
        if let monthStart = cal.dateInterval(of: .month, for: now)?.start,
           let daysInMonth = cal.range(of: .day, in: .month, for: now)?.count {
            let monthKey = DayKey.key(monthStart)
            let soFar = active.filter { $0.day >= monthKey }.reduce(0) { $0 + $1.tokens }
            let from = max(monthStart, firstDate)
            let elapsed = daysBetween(from, today) + 1
            let left = daysInMonth - cal.component(.day, from: now)
            if soFar > 0 {
                let note = elapsed >= 3
                    ? "On pace for \(compact(Double(soFar) + Double(soFar) / Double(elapsed) * Double(left)))"
                    : "So far"
                facts.append(Fact(label: monthStart.formatted(.dateTime.month(.wide)), value: compact(soFar), note: note))
            }
        }

        if total > 0, cost > 0 {
            facts.append(Fact(label: "Per million tokens", value: usd(cost / Double(total) * 1_000_000), note: "Blended, at API prices"))
        }

        // The model doing most of the work lately, and how that moved.
        let weekKey = DayKey.back(6, from: now)
        let recent = Self.modelShares(active.filter { $0.day >= weekKey })
        if let top = recent.first {
            var note = "\(Self.pct(top.share)) of the last 7 days"
            let before = Self.modelShares(active.filter { $0.day < weekKey && $0.day >= DayKey.back(36, from: now) })
            if let prior = before.first(where: { $0.name == top.name })?.share ?? (before.isEmpty ? nil : 0) {
                let moved = (top.share - prior) * 100
                if abs(moved) >= 5 { note += ", \(moved > 0 ? "up" : "down") \(Int(abs(moved).rounded())) pts" }
            }
            facts.append(Fact(label: "Top model lately", value: top.name, note: note))
        }

        if let computers = active.map(\.computers).max(), computers > 1 {
            facts.append(Fact(label: "Computers", value: "\(computers)", note: "Syncing to this account"))
        }

        if let rank {
            facts.append(Fact(
                label: "Against everyone",
                value: "Top \(max(1, Int(((1 - rank.value) * 100).rounded())))%",
                note: "Of \(rank.people.formatted()) people, last 30 days"
            ))
        }
        self.facts = facts
    }

    private static func modelShares(_ days: [UsageDay]) -> [(name: String, share: Double)] {
        var totals: [String: Int] = [:]
        for d in days { for m in d.models { totals[m.name, default: 0] += m.tokens } }
        let sum = totals.values.reduce(0, +)
        guard sum > 0 else { return [] }
        return totals.map { ($0.key, Double($0.value) / Double(sum)) }.sorted { $0.1 > $1.1 }
    }

    static func pct(_ share: Double, _ digits: Int = 0) -> String {
        let floor = 1 / pow(10, Double(digits))
        if share > 0 && share * 100 < floor { return "<\(digits == 0 ? "1" : String(floor))%" }
        return String(format: "%.\(digits)f%%", share * 100)
    }

    private static func days(_ n: Int) -> String { n == 1 ? "1 day" : "\(n) days" }
}

// MARK: - Views

/// Daily tokens for the last 30 days. Touch a bar to read its day.
struct DailyTrendCard: View {
    let trends: UsageTrends
    /// Days before this key are dimmed (outside the range picked above).
    let highlightFrom: String?
    @State private var selected: Date?

    private var picked: UsageTrends.Point? {
        guard let selected else { return nil }
        return trends.daily.first { Calendar.current.isDate($0.date, inSameDayAs: selected) }
    }

    private var line: String {
        if let p = picked { return "\(DayKey.label(p.id)) · \(compact(p.tokens)) tokens" }
        var s = "Avg \(compact(trends.dailyAverage)) a day"
        if let since = trends.averageSince { s += " since \(DayKey.label(since))" }
        if let c = trends.change30 { s += ", \(c >= 0 ? "up" : "down") \(UsageTrends.pct(abs(c))) on the 30 days before" }
        return s
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Last 30 Days").font(.display(17, .bold)).foregroundStyle(Palette.bone)
                Text(line).font(.geist(14)).foregroundStyle(Palette.fog).monospacedDigit()
                    .contentTransition(.numericText())
            }
            Chart {
                ForEach(trends.daily) { p in
                    BarMark(x: .value("Day", p.date, unit: .day), y: .value("Tokens", p.tokens))
                        .foregroundStyle(highlightFrom.map { p.id >= $0 } ?? true ? Palette.bone : Palette.smoke)
                        .cornerRadius(3)
                        .opacity(picked == nil || picked == p ? 1 : 0.35)
                }
            }
            .chartXSelection(value: $selected)
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 3)) { value in
                    AxisValueLabel {
                        if let v = value.as(Double.self) {
                            Text(compact(v)).font(.geist(12)).foregroundStyle(Palette.dim)
                        }
                    }
                }
            }
            .chartXAxis {
                // Four dates a week apart, the last one six days back, so no label is cut off.
                AxisMarks(values: [27, 20, 13, 6].compactMap { DayKey.date(DayKey.back($0)) }) { value in
                    AxisValueLabel {
                        if let d = value.as(Date.self) {
                            Text(d.formatted(.dateTime.month(.abbreviated).day()))
                                .font(.geist(12)).foregroundStyle(Palette.dim)
                        }
                    }
                }
            }
            .frame(height: 160)
            .sensoryFeedback(.selection, trigger: picked?.id)
        }
        .padding(18)
        .glass(stroke: true)
    }
}

/// Tokens per week since syncing started (up to 12 weeks). Touch a bar to read its week.
struct WeeklyTrendCard: View {
    let weeks: [UsageTrends.Point]
    @State private var selected: Date?

    private var picked: UsageTrends.Point? {
        guard let selected else { return nil }
        return weeks.last { $0.date <= selected }
    }

    private func day(_ p: UsageTrends.Point) -> String { p.date.formatted(.dateTime.month(.abbreviated).day()) }

    private var line: String {
        let current = weeks.last
        if let p = picked {
            return p.id == current?.id ? "This week so far · \(compact(p.tokens)) tokens" : "Week of \(day(p)) · \(compact(p.tokens)) tokens"
        }
        guard let best = weeks.max(by: { $0.tokens < $1.tokens }), let current else { return "" }
        if best.id == current.id { return "This week is your biggest yet: \(compact(current.tokens)) so far" }
        return "Best week \(compact(best.tokens)), \(day(best)) · This week \(compact(current.tokens)) so far"
    }

    /// At least 8 weeks wide, so a few weeks of history still draw as normal bars.
    private var domain: ClosedRange<Date> {
        let cal = Calendar.current
        let last = weeks.last?.date ?? .now
        let end = cal.date(byAdding: .weekOfYear, value: 1, to: last) ?? last
        let earliest = cal.date(byAdding: .weekOfYear, value: -7, to: last) ?? last
        return min(weeks.first?.date ?? earliest, earliest)...end
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Week by Week").font(.display(17, .bold)).foregroundStyle(Palette.bone)
                Text(line).font(.geist(14)).foregroundStyle(Palette.fog).monospacedDigit()
            }
            Chart {
                ForEach(weeks) { p in
                    BarMark(x: .value("Week", p.date, unit: .weekOfYear), y: .value("Tokens", p.tokens), width: .ratio(0.7))
                        .foregroundStyle(Palette.bone)
                        .cornerRadius(4)
                        .opacity(picked == nil || picked == p ? 1 : 0.35)
                }
            }
            .chartXSelection(value: $selected)
            .chartXScale(domain: domain)
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 3)) { value in
                    AxisValueLabel {
                        if let v = value.as(Double.self) {
                            Text(compact(v)).font(.geist(12)).foregroundStyle(Palette.dim)
                        }
                    }
                }
            }
            .chartXAxis {
                // Every third week, counted back from last week, so no label runs off the right edge.
                AxisMarks(values: (weeks.count == 1 ? [0] : Array(stride(from: weeks.count - 2, through: 0, by: -3)).reversed()).map { weeks[$0].date }) { value in
                    AxisValueLabel {
                        if let d = value.as(Date.self) {
                            Text(d.formatted(.dateTime.month(.abbreviated).day()))
                                .font(.geist(12)).foregroundStyle(Palette.dim)
                        }
                    }
                }
            }
            .frame(height: 150)
            .sensoryFeedback(.selection, trigger: picked?.id)
        }
        .padding(18)
        .glass(stroke: true)
    }
}

/// One square per day for the last 20 weeks, darker for bigger days (split into quarters of the
/// days synced).
struct ActivityMapCard: View {
    let heat: [UsageTrends.Point]

    private static let levels: [Double] = [0, 0.2, 0.4, 0.65, 1]

    var body: some View {
        let values = heat.map(\.tokens).filter { $0 > 0 }.sorted()
        func q(_ p: Double) -> Int { values.isEmpty ? 0 : values[min(values.count - 1, Int(p * Double(values.count)))] }
        let cuts = [q(0.25), q(0.5), q(0.75)]
        func level(_ t: Int) -> Int { t <= 0 ? 0 : t <= cuts[0] ? 1 : t <= cuts[1] ? 2 : t <= cuts[2] ? 3 : 4 }
        let columns = stride(from: 0, to: heat.count, by: 7).map { Array(heat[$0..<min($0 + 7, heat.count)]) }

        return VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Last \(UsageTrends.heatWeeks) Weeks").font(.display(17, .bold)).foregroundStyle(Palette.bone)
                Text("\(values.count) of \(heat.count) days synced").font(.geist(14)).foregroundStyle(Palette.fog)
            }
            HStack(alignment: .top, spacing: 3) {
                ForEach(columns.indices, id: \.self) { c in
                    VStack(spacing: 3) {
                        ForEach(0..<7, id: \.self) { r in
                            let cell = r < columns[c].count ? columns[c][r] : nil
                            RoundedRectangle(cornerRadius: 2.5, style: .continuous)
                                .fill(cell.map { level($0.tokens) == 0 ? Palette.panel2 : Palette.bone.opacity(Self.levels[level($0.tokens)]) } ?? .clear)
                                .aspectRatio(1, contentMode: .fit)
                        }
                    }
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Activity over the last \(UsageTrends.heatWeeks) weeks: \(values.count) days synced")
            HStack(spacing: 5) {
                Spacer()
                Text("Less").font(.geist(12)).foregroundStyle(Palette.dim)
                ForEach(Self.levels.indices, id: \.self) { i in
                    RoundedRectangle(cornerRadius: 2.5, style: .continuous)
                        .fill(i == 0 ? Palette.panel2 : Palette.bone.opacity(Self.levels[i]))
                        .frame(width: 11, height: 11)
                }
                Text("More").font(.geist(12)).foregroundStyle(Palette.dim)
            }
            .accessibilityHidden(true)
        }
        .padding(18)
        .glass(stroke: true)
    }
}

/// Stats across every synced day, two to a row.
struct InsightsCard: View {
    let facts: [UsageTrends.Fact]

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Insights").font(.display(17, .bold)).foregroundStyle(Palette.bone)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 16, alignment: .topLeading), GridItem(.flexible(), alignment: .topLeading)], alignment: .leading, spacing: 20) {
                ForEach(facts) { f in
                    VStack(alignment: .leading, spacing: 3) {
                        Text(f.label).font(.geist(13, .medium)).foregroundStyle(Palette.dim)
                        Text(f.value).font(.display(20, .bold)).foregroundStyle(Palette.bone)
                            .lineLimit(2).minimumScaleFactor(0.8).monospacedDigit()
                        Text(f.note).font(.geist(13)).foregroundStyle(Palette.fog)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .glass(stroke: true)
    }
}

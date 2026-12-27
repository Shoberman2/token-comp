import Foundation

struct Burn: Codable, Identifiable, Hashable {
    let id: String
    var userId: String? = nil
    let handle: String
    let displayName: String
    let avatar: String
    let avatarUrl: String?
    let tokens: Int
    let cost: Double?
    let model: String?
    let imageUrl: String
    let caption: String?
    let createdAt: String
}

struct RankEntry: Codable, Identifiable, Hashable {
    var id: String { handle }
    let rank: Int
    let handle: String
    let displayName: String
    let avatar: String
    let totalTokens: Int
    let posts: Int
    let topBurn: Int
    let imageUrl: String
    let model: String?
    let streak: Int
    let lastBurnAt: String
}

struct Me: Codable {
    let handle: String
    let displayName: String?
    let avatarUrl: String?
    let streak: Int
    let postedToday: Bool
    let posts: Int
    let totalTokens: Int
    let bestDayTokens: Int
    let bestDayDate: String?
}

struct UserProfile: Codable, Identifiable {
    let id: String?
    let handle: String
    let displayName: String
    let company: String?
    let avatarUrl: String?
    let bio: String?
    let website: String?
    let defaultModel: String?
    let joinCode: String?
    let streak: Int
    let postedToday: Bool
    let posts: Int
    let totalTokens: Int
    let bestBurn: Int
    let bestDayTokens: Int
    let bestDayDate: String?
    let followers: Int
    let following: Int
    let rank: Int?
    let burns: [Burn]
}

struct Stats: Codable {
    let burned: Int
    let posts: Int
    let burners: Int
}

struct LeaderboardResponse: Codable {
    let range: String
    let entries: [RankEntry]
}

struct FeedResponse: Codable {
    let burns: [Burn]
    /// True when nobody you follow has posted, so these are everyone's posts.
    var discover: Bool? = nil
}

struct BlockedPerson: Decodable, Identifiable {
    let id: String
    let handle: String
    let displayName: String
}

struct ProfileResponse: Codable {
    let profile: UserProfile?
    var isFollowing: Bool? = nil
}

/// Someone the signed-in person doesn't follow yet.
struct Suggestion: Codable, Identifiable, Hashable {
    var id: String { handle }
    let handle: String
    let displayName: String
    let avatarUrl: String?
    let totalTokens: Int
    let posts: Int
}

/// Someone the signed-in person follows, or who follows them.
struct Friend: Codable, Identifiable, Hashable {
    var id: String { handle }
    let handle: String
    let displayName: String
    let avatarUrl: String?
}

struct FriendLists: Codable, Hashable {
    let following: [Friend]
    let followers: [Friend]
}

/// A friend who asked the signed-in person to sync today.
struct Nudge: Codable, Hashable {
    let handle: String
    let displayName: String
}

struct ModelsResponse: Codable {
    let models: [String]
}

struct AuthSession: Codable, Sendable {
    let accessToken: String
    let refreshToken: String
    let expiresAt: Int?
}

struct AuthResponse: Codable {
    let session: AuthSession?
    let requiresEmailConfirmation: Bool?
}

struct AvatarResponse: Codable {
    let avatarUrl: String
}

enum Timeframe: String, CaseIterable, Identifiable {
    case day, week, month, all
    var id: String { rawValue }
    var label: String {
        switch self {
        case .day: return "Today"
        case .week: return "This Week"
        case .month: return "This Month"
        case .all: return "All-Time"
        }
    }
    /// The site counts back from now, not from midnight or Monday.
    var during: String {
        switch self {
        case .day: return "in the last 24 hours"
        case .week: return "in the last 7 days"
        case .month: return "in the last 30 days"
        case .all: return "anything"
        }
    }
}

let kModels = [
    "Claude Fable 5.2", "Claude Opus 5.5", "Claude Sonnet 5.5", "Claude Haiku 5.5", "Claude Code",
    "GPT-6.2 Sol", "GPT-6.2 Astra", "GPT-6.1 Terra", "Codex",
    "Gemini 4 Neon", "Gemini 3.8 Flash", "Grok 4.7", "Cursor", "DeepSeek V4.1", "Kimi K3.1 Pro",
    // Earlier models
    "Claude Opus 4.8", "Claude Sonnet 5", "Claude Haiku 4.5",
    "GPT-5", "GPT-5 mini", "GPT-4.1", "GPT-4o", "o3", "o4-mini",
    "Gemini 3 Pro", "Gemini 3 Flash", "Grok 4", "Llama 4", "DeepSeek V3", "Other",
]

// MARK: - Formatting (mirrors the web app)

func compact(_ n: Int) -> String { compact(Double(n)) }
func compact(_ n: Double) -> String {
    let abs = Swift.abs(n)
    func trim(_ v: Double) -> String {
        let s = String(format: "%.1f", v)
        return s.hasSuffix(".0") ? String(s.dropLast(2)) : s
    }
    if abs >= 1e12 { return trim(n / 1e12) + "T" }
    if abs >= 1e9 { return trim(n / 1e9) + "B" }
    if abs >= 1e6 { return trim(n / 1e6) + "M" }
    if abs >= 1e3 { return trim(n / 1e3) + "K" }
    return String(Int(n.rounded()))
}

func usd(_ n: Double) -> String {
    if n >= 1000 { return "$" + compact(n) }
    let s = String(format: "%.2f", n)
    return "$" + (s.hasSuffix(".00") ? String(s.dropLast(3)) : s)
}

func estimateCost(_ tokens: Int) -> Double { Double(tokens) / 1_000_000 * 6 }

func timeAgo(_ iso: String) -> String {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let date = f.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
    guard let date else { return "" }
    let s = max(1, Int(Date().timeIntervalSince(date)))
    if s < 60 { return "\(s)s" }
    let m = s / 60
    if m < 60 { return "\(m)m" }
    let h = m / 60
    if h < 24 { return "\(h)h" }
    let d = h / 24
    if d < 7 { return "\(d)d" }
    let w = d / 7
    if w < 5 { return "\(w)w" }
    return "\(d / 30)mo"
}

// MARK: - Connecting a computer

struct PairCode: Codable, Hashable {
    let id: String
    let code: String
}

struct PairStatus: Codable {
    let expired: Bool
    let computer: String?
    let posted: Bool
}

// MARK: - Usage (synced from `npx aitokenmaxxing sync`)

struct UsageRow: Codable, Hashable {
    let name: String
    let tokens: Int
    var cost: Double? = nil
}

/// Splits a day into its models, biggest first, so they always add up to its total. Counts per
/// model arrive separately from the total and cover only the top models: whatever they leave out
/// becomes one more row, and whatever they claim beyond the total is cut. The website draws the
/// same day the same way (web/lib/wallet.ts).
func splitDay(_ total: Int, _ models: [UsageRow]) -> [UsageRow] {
    var left = max(0, total)
    var rows: [UsageRow] = []
    for model in models.sorted(by: { $0.tokens != $1.tokens ? $0.tokens > $1.tokens : $0.name < $1.name })
    where model.tokens > 0 && left > 0 {
        let kept = min(model.tokens, left)
        rows.append(UsageRow(name: model.name, tokens: kept))
        left -= kept
    }
    guard left > 0 else { return rows }
    if let i = rows.firstIndex(where: { $0.name == "Other models" }) {
        rows[i] = UsageRow(name: "Other models", tokens: rows[i].tokens + left)
    } else {
        rows.append(UsageRow(name: rows.isEmpty ? "All models" : "Other models", tokens: left))
    }
    return rows
}

struct UsageDay: Codable, Identifiable, Hashable {
    let id: String
    let day: String          // yyyy-MM-dd, the computer's local day
    let tokens: Int
    let cost: Double
    let tools: [UsageRow]
    let models: [UsageRow]
    let cacheShare: Double?
    let sessions: Int
    let computers: Int
    let lastActivityAt: String
}

struct UsageResponse: Codable {
    let days: [UsageDay]
    /// Missing from older servers, and null until 5 people sync.
    let rank: PeerRank?
}

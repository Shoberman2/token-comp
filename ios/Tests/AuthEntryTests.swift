// Local regression check from the project root. The doubles below live outside the app target.
// xcrun swiftc -j 1 ios/Burnt/{Models,Store}.swift ios/Tests/AuthEntryTests.swift -o /tmp/check-app-entry && /tmp/check-app-entry
import Foundation

@main @MainActor
enum AuthEntryTests {
    static func main() async throws {
        let model = AppModel()
        await model.loadAccount()
        await model.loadProduct()
        precondition(!model.isAuthenticated && !model.loadingAccount && API.calls.isEmpty)

        // Confirmation by email isn't a session.
        try await model.signUp(email: "test@example.invalid", password: "fixture", handle: "test",
                               displayName: "", company: "")
        precondition(!model.isAuthenticated && model.authNotice != nil)
        try await model.signIn(email: "test@example.invalid", password: "fixture")
        precondition(model.isAuthenticated && model.authNotice == nil)
        await model.loadProduct()
        precondition(model.usage.count == 1 && model.stats != nil)
        precondition(API.calls.contains("feed") && API.calls.contains("board"))

        // Following shows at once, reloads the feed, and is taken back when the server refuses.
        precondition(model.suggestions.map(\.handle) == ["ana"] && model.nudges.map(\.handle) == ["ben"])
        API.calls = []
        try await model.setFollow(handle: "ana", on: true)
        precondition(model.followChanges["ana"] == true && API.calls == ["follow ana true", "feed"])
        precondition(model.suggestions.count == 1, "The list must hold still until it is refreshed")
        API.refuseFollow = true
        try? await model.setFollow(handle: "ana", on: false)
        precondition(model.followChanges["ana"] == true && !model.loadingFeed)
        try? await model.setFollow(handle: "cara", on: true)
        precondition(model.followChanges["cara"] == nil)
        API.refuseFollow = false
        let ana = try await model.person(handle: "ana")
        precondition(ana.isFollowing && model.followChanges["ana"] == nil, "A fresh answer replaces the local one")
        try await model.setFollow(handle: "ana", on: true)

        // Simulate a delayed response arriving after sign-out and a new login.
        API.holdUsage = true
        let pending = Task { await model.loadUsage() }
        while API.pendingUsage == nil { await Task.yield() }
        model.signOut()
        precondition(!model.isAuthenticated && model.usage.isEmpty && model.stats == nil)
        precondition(model.suggestions.isEmpty && model.nudges.isEmpty && model.followChanges.isEmpty)
        try await model.signInWithGitHub()
        model.sessionDidEnd() // A delayed notification from the prior session.
        API.pendingUsage?.resume()
        await pending.value
        precondition(model.isAuthenticated && model.usage.isEmpty && !model.loadingUsage)

        // A stored credential alone must never grant entry.
        let returning = AppModel()
        API.offline = true
        API.calls = []
        await returning.loadAccount()
        await returning.loadProduct()
        precondition(!returning.isAuthenticated && returning.hasStoredSession && API.calls == ["profile"])
        API.offline = false
        await returning.loadAccount()
        precondition(returning.isAuthenticated)
        SessionStore.saved = nil
        returning.sessionDidEnd()
        precondition(!returning.isAuthenticated && !returning.hasStoredSession && returning.authNotice != nil)
        API.calls = []
        await returning.loadProduct()
        await returning.refreshAll()
        precondition(API.calls.isEmpty)
        try await returning.signInWithApple(idToken: "fixture", nonce: "fixture", fullName: nil)
        precondition(returning.isAuthenticated)
        try await returning.deleteAccount()
        precondition(!returning.isAuthenticated && returning.authNotice != nil)
        print("PASS following, signed-out launch, confirmation, email, GitHub, Apple, restoration, offline retry, expiration, sign-out, late response and deletion")
    }
}

// Local dependencies for the real AppModel. No keychain, network or provider UI.
typealias PeerRank = Int
struct ProfileUpdate {}

@MainActor enum SessionStore {
    static var saved: String?
    static func load() -> String? { saved }
    static func save(_ value: String) throws { saved = value }
}

@MainActor struct GitHubSignIn {
    static let shared = GitHubSignIn()
    func signIn() async throws -> String { "fixture" }
}

@MainActor enum API {
    static var calls: [String] = []
    static var offline = false
    static var holdUsage = false
    static var pendingUsage: CheckedContinuation<Void, Never>?

    static func signUp(email: String, password: String, handle: String, displayName: String, company: String) async throws -> Bool { true }
    static func signIn(email: String, password: String) async throws { try SessionStore.save("email") }
    static func signInWithApple(idToken: String, nonce: String, fullName: String?) async throws { try SessionStore.save("apple") }
    static func signOut() { SessionStore.saved = nil }
    static func deleteAccount() async throws {}

    static func profile() async throws -> UserProfile {
        calls.append("profile")
        if offline { throw URLError(.notConnectedToInternet) }
        return UserProfile(id: "test", handle: "test", displayName: "Test", company: nil, avatarUrl: nil,
                           bio: nil, website: nil, defaultModel: nil, joinCode: nil, streak: 0, postedToday: false,
                           posts: 0, totalTokens: 0, bestBurn: 0, bestDayTokens: 0, bestDayDate: nil,
                           followers: 0, following: 0, rank: nil, burns: [])
    }

    static func usage() async throws -> UsageResponse {
        calls.append("usage")
        if holdUsage { await withCheckedContinuation { pendingUsage = $0 } }
        let row = UsageDay(id: "day", day: "2026-12-21", tokens: 100, cost: 0, tools: [], models: [],
                           cacheShare: nil, sessions: 1, computers: 1, lastActivityAt: "")
        return UsageResponse(days: [row], rank: nil)
    }

    static func me() async throws -> Me {
        Me(handle: "test", displayName: nil, avatarUrl: nil, streak: 0, postedToday: false,
           posts: 0, totalTokens: 0, bestDayTokens: 0, bestDayDate: nil)
    }
    static func stats() async throws -> Stats { Stats(burned: 0, posts: 0, burners: 0) }
    static func models() async throws -> [String] { calls.append("models"); return [] }
    static func leaderboard(_ range: Timeframe) async throws -> [RankEntry] { calls.append("board"); return [] }
    static func feed() async throws -> [Burn] { calls.append("feed"); return [] }
    static var refuseFollow = false
    static func setFollow(handle: String, on: Bool) async throws {
        calls.append("follow \(handle) \(on)")
        if refuseFollow { throw URLError(.badServerResponse) }
    }
    static func person(handle: String) async throws -> (profile: UserProfile, isFollowing: Bool) { (try await profile(), true) }
    static func suggestions() async throws -> [Suggestion] {
        [Suggestion(handle: "ana", displayName: "Ana", avatarUrl: nil, totalTokens: 0, posts: 0)]
    }
    static func nudges() async throws -> [Nudge] { [Nudge(handle: "ben", displayName: "Ben")] }
    static func updateProfile(_ update: ProfileUpdate) async throws -> UserProfile { try await profile() }
    static func uploadAvatar(_ data: Data) async throws -> String { "" }
    static func setBlock(userId: String, blocked: Bool) async throws {}
}

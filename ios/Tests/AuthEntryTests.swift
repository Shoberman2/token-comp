// Local regression check from the project root. The doubles below live outside the app target.
// xcrun swiftc -j 1 ios/Burnt/{Models,Pairing,Store}.swift ios/Tests/AuthEntryTests.swift -o /tmp/check-app-entry && /tmp/check-app-entry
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

        // A refresh from before the computer posted answers last. The new wallet stays.
        API.holdUsage = true
        API.noUsage = true
        let slow = Task { await model.loadUsage() }
        while API.pendingUsage == nil { await Task.yield() }
        API.holdUsage = false
        API.noUsage = false
        await model.loadUsage()
        API.pendingUsage?.resume()
        API.pendingUsage = nil
        await slow.value
        precondition(model.usage.count == 1 && !model.usageFailed, "An older answer must not empty the wallet")

        // Two reads at once, and the first one fails. The second one's answer takes the error away.
        API.holdUsage = true
        let good = Task { await model.loadUsage() }
        while API.pendingUsage == nil { await Task.yield() }
        model.usageFailed = true
        API.holdUsage = false
        API.pendingUsage?.resume()
        API.pendingUsage = nil
        await good.value
        precondition(!model.usageFailed, "Usage that loaded must not show an error")

        // Every button reads one place: people to follow start unfollowed, friends followed.
        precondition(model.suggestions.map(\.handle) == ["ana"] && model.nudges.map(\.handle) == ["ben"])
        precondition(model.follows == ["ana": false, "dan": true] && model.friends?.following.map(\.handle) == ["dan"])

        // Following shows at once and stays when the profile is read again.
        try await model.setFollow(handle: "ana", on: true)
        precondition(model.follows["ana"] == true && model.followsPending.isEmpty)
        precondition(model.friends?.following.map(\.handle).sorted() == ["ana", "dan"])
        precondition(model.suggestions.count == 1, "The list must hold still until it is refreshed")
        _ = try await model.person(handle: "ana")
        precondition(model.follows["ana"] == true)

        // A refusal takes the change back.
        API.refuseFollow = true
        try? await model.setFollow(handle: "ana", on: false)
        try? await model.setFollow(handle: "cara", on: true)
        precondition(model.follows["ana"] == true && model.follows["cara"] == nil && model.followsPending.isEmpty)
        API.refuseFollow = false

        // A second tap waits for the first, and answers from before the change are ignored.
        try await model.setFollow(handle: "ana", on: false)
        API.holdPerson = true
        let early = Task { try await model.person(handle: "ana") }
        while API.pendingPerson == nil { await Task.yield() }
        API.holdFollow = true
        let saving = Task { try await model.setFollow(handle: "ana", on: true) }
        while API.pendingFollow == nil { await Task.yield() }
        precondition(model.follows["ana"] == true && model.followsPending == ["ana"])
        try await model.setFollow(handle: "ana", on: false)
        precondition(model.follows["ana"] == true && API.following.contains("ana") == false)
        API.holdFollow = false
        API.pendingFollow?.resume()
        try await saving.value
        API.holdPerson = false
        API.pendingPerson?.resume()
        _ = try await early.value
        precondition(model.follows["ana"] == true && API.following.contains("ana"))

        // Unfollowing drops their posts even when the feed can't reload.
        await model.loadFeed()
        precondition(model.feed.map(\.handle) == ["ana"] && !model.feedIsEveryone)
        API.feedOffline = true
        API.friendsOffline = true
        try await model.setFollow(handle: "ana", on: false)
        precondition(model.feed.isEmpty && !model.loadingFeed)
        // The saved change shows in the friends list even when that can't reload either.
        precondition(model.friends?.following.map(\.handle) == ["dan"] && model.friendsFailed)
        try await model.setFollow(handle: "ana", on: true)
        precondition(model.friends?.following.map(\.handle) == ["ana", "dan"])
        API.feedOffline = false
        API.friendsOffline = false
        await model.loadFeed()
        precondition(!model.friendsFailed && model.feed.count == 1)

        // A block clears someone everywhere, also from answers asked for before it.
        API.holdFriends = true
        let refresh = Task { await model.loadFeed() }
        while API.pendingFriends == nil { await Task.yield() }
        try await model.block(userId: "ana-id", handle: "ana")
        API.holdFriends = false
        API.pendingFriends?.resume()
        await refresh.value
        precondition(model.feed.isEmpty && model.suggestions.isEmpty && model.follows["ana"] == nil)
        precondition(model.friends?.following.map(\.handle) == ["dan"])
        API.following = ["dan"]
        await model.loadFeed()
        precondition(model.feedIsEveryone && !model.friendsFailed)

        // Blocked while their follow is still saving: neither its success nor its failure brings them back.
        for refused in [false, true] {
            _ = try await model.person(handle: "eve") // Seen before, so there is a name to put back.
            API.holdFollow = true
            API.pendingFollow = nil
            let following = Task { try await model.setFollow(handle: "eve", on: true) }
            while API.pendingFollow == nil { await Task.yield() }
            try await model.block(userId: "eve-id", handle: "eve")
            API.holdFollow = false
            API.friendsOffline = true
            API.refuseFollow = refused
            API.pendingFollow?.resume()
            let updated = try? await following.value
            precondition(updated == (refused ? nil : false))
            precondition(model.follows["eve"] == nil && !model.followsPending.contains("eve"))
            precondition(model.friends?.following.map(\.handle) == ["dan"])
            API.refuseFollow = false
            API.friendsOffline = false
            API.following = ["dan"]
        }

        // So does a follow still being saved, which must not ask for profiles for the next account.
        API.holdFollow = true
        API.pendingFollow = nil
        let leaving = Task { try await model.setFollow(handle: "dan", on: false) }
        while API.pendingFollow == nil { await Task.yield() }

        // A block still being saved when the account changes says nothing to the next one.
        API.holdBlock = true
        let blocking = Task { try await model.block(userId: "x", handle: "ben") }
        while API.pendingBlock == nil { await Task.yield() }

        // One nudge a friend a day.
        precondition(!model.nudgedToday("dan"))
        try await model.nudge(handle: "dan")
        precondition(model.nudgedToday("dan") && !model.nudgedToday("ana"))

        // A profile asked for by the previous account says nothing about this one.
        API.pendingPerson = nil
        API.holdPerson = true
        let stale = Task { try await model.person(handle: "dan") }
        while API.pendingPerson == nil { await Task.yield() }

        // Simulate a delayed response arriving after sign-out and a new login.
        API.holdUsage = true
        let pending = Task { await model.loadUsage() }
        while API.pendingUsage == nil { await Task.yield() }
        model.signOut()
        precondition(!model.isAuthenticated && model.usage.isEmpty && model.stats == nil)
        precondition(model.suggestions.isEmpty && model.nudges.isEmpty && model.follows.isEmpty && model.friends == nil && !model.nudgedToday("dan"))
        API.holdPerson = false // Answers at once, so a request that shouldn't happen fails here.
        let anonymous = try? await model.person(handle: "dan")
        precondition(anonymous == nil, "Signed out, nobody's profile is asked for")
        try await model.signInWithGitHub()
        model.sessionDidEnd() // A delayed notification from the prior session.
        API.pendingUsage?.resume()
        await pending.value
        precondition(model.isAuthenticated && model.usage.isEmpty && !model.loadingUsage)
        API.holdPerson = false
        API.pendingPerson?.resume()
        let late = try? await stale.value
        precondition(late == nil && model.follows.isEmpty)
        API.holdBlock = false
        API.pendingBlock?.resume()
        try await blocking.value
        precondition(model.moderationNotice == nil)
        API.holdFollow = false
        API.pendingFollow?.resume()
        let left = try await leaving.value
        precondition(!left && model.follows.isEmpty && model.followsPending.isEmpty && model.feed.isEmpty)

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
    static var noUsage = false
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
        let none = noUsage
        if holdUsage { await withCheckedContinuation { pendingUsage = $0 } }
        let row = UsageDay(id: "day", day: "2026-12-21", tokens: 100, cost: 0, tools: [], models: [],
                           cacheShare: nil, sessions: 1, computers: 1, lastActivityAt: "")
        return UsageResponse(days: none ? [] : [row], rank: nil)
    }

    static func newPairCode() async throws -> PairCode { PairCode(id: "1", code: "fixture") }
    static func pairStatus(id: String) async throws -> PairStatus { PairStatus(expired: false, computer: nil, posted: false) }
    static func me() async throws -> Me {
        Me(handle: "test", displayName: nil, avatarUrl: nil, streak: 0, postedToday: false,
           posts: 0, totalTokens: 0, bestDayTokens: 0, bestDayDate: nil)
    }
    static func stats() async throws -> Stats { Stats(burned: 0, posts: 0, burners: 0) }
    static func models() async throws -> [String] { calls.append("models"); return [] }
    static func leaderboard(_ range: Timeframe) async throws -> [RankEntry] { calls.append("board"); return [] }
    static func feed() async throws -> FeedResponse {
        calls.append("feed")
        if feedOffline { throw URLError(.notConnectedToInternet) }
        let posts = following.contains("ana") ? [Burn(id: "1", userId: "ana-id", handle: "ana", displayName: "Ana", avatar: "", avatarUrl: nil, tokens: 1,
                                                 cost: nil, model: nil, imageUrl: "", caption: nil, createdAt: "")] : []
        return FeedResponse(burns: posts, discover: posts.isEmpty)
    }
    static var refuseFollow = false
    static var feedOffline = false
    static var holdFollow = false
    static var holdPerson = false
    static var pendingFollow: CheckedContinuation<Void, Never>?
    static var pendingPerson: CheckedContinuation<Void, Never>?
    static var following = ["dan"]
    static func setFollow(handle: String, on: Bool) async throws {
        if holdFollow { await withCheckedContinuation { pendingFollow = $0 } }
        if refuseFollow { throw URLError(.badServerResponse) }
        following.removeAll { $0 == handle }
        if on { following.append(handle) }
    }
    static func person(handle: String) async throws -> (profile: UserProfile, isFollowing: Bool) {
        let answer = (try await profile(), following.contains(handle))
        if holdPerson { await withCheckedContinuation { pendingPerson = $0 } }
        return answer
    }
    static var friendsOffline = false
    static var holdFriends = false
    static var pendingFriends: CheckedContinuation<Void, Never>?
    static func friends() async throws -> FriendLists {
        if friendsOffline { throw URLError(.notConnectedToInternet) }
        let following = following
        if holdFriends { await withCheckedContinuation { pendingFriends = $0 } }
        return FriendLists(following: following.map { Friend(handle: $0, displayName: $0, avatarUrl: nil) }, followers: [])
    }
    static func nudge(handle: String) async throws {}
    static func suggestions() async throws -> [Suggestion] {
        [Suggestion(handle: "ana", displayName: "Ana", avatarUrl: nil, totalTokens: 0, posts: 0)]
    }
    static func nudges() async throws -> [Nudge] { [Nudge(handle: "ben", displayName: "Ben")] }
    static func updateProfile(_ update: ProfileUpdate) async throws -> UserProfile { try await profile() }
    static func uploadAvatar(_ data: Data) async throws -> String { "" }
    static var holdBlock = false
    static var pendingBlock: CheckedContinuation<Void, Never>?
    static func setBlock(userId: String, blocked: Bool) async throws {
        if holdBlock { await withCheckedContinuation { pendingBlock = $0 } }
    }
}

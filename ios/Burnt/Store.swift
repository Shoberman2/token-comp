import SwiftUI
import Observation

@MainActor
@Observable
final class AppModel {
    var range: Timeframe = .day
    var entries: [RankEntry] = []
    var feed: [Burn] = []
    var suggestions: [Suggestion] = []
    var nudges: [Nudge] = []
    /// Follows changed in this session, until the server is asked again.
    private(set) var followChanges: [String: Bool] = [:]
    var stats: Stats?
    var me: Me?
    var profile: UserProfile?
    var models: [String] = kModels
    var usage: [UsageDay] = []
    var usageLoaded = false
    /// Where the last 30 days rank among everyone who syncs (nil until 5 people do).
    var usageRank: PeerRank?
    var loadingUsage = false
    var usageFailed = false
    // A saved session with a temporarily unavailable profile is not a guest.
    private(set) var hasStoredSession = SessionStore.load() != nil

    var loadingBoard = false
    var loadingFeed = false
    var loadingAccount = true
    var authBusy = false
    var loadError: String?
    var authNotice: String?
    var moderationNotice: String?
    private var feedRequest = 0
    private var boardRequest = 0


    private var accountGeneration = 0
    var isAuthenticated: Bool { hasStoredSession && profile != nil }

    /// The app shell owns this task. A signed-out launch never requests product data.
    func loadProduct() async {
        guard isAuthenticated else { return }
        let generation = accountGeneration
        await loadUsage()
        guard generation == accountGeneration else { return }
        await loadBoard()
        guard generation == accountGeneration else { return }
        await loadFeed()
        guard generation == accountGeneration else { return }
        if let remoteModels = try? await API.models(), !remoteModels.isEmpty, generation == accountGeneration {
            models = remoteModels
        }
    }

    func loadBoard() async {
        guard isAuthenticated else { return }
        boardRequest += 1
        let request = boardRequest
        loadingBoard = true
        defer { if request == boardRequest { loadingBoard = false } }
        do {
            async let entryRequest = API.leaderboard(range)
            async let statsRequest = API.stats()
            let nextEntries = try await entryRequest
            let nextStats = try await statsRequest
            guard request == boardRequest else { return }
            entries = nextEntries
            stats = nextStats
            loadError = nil
        } catch {
            if request == boardRequest { loadError = friendly(error) }
        }
    }

    func loadFeed() async {
        guard isAuthenticated else { return }
        feedRequest += 1
        let request = feedRequest
        loadingFeed = true
        defer { if request == feedRequest { loadingFeed = false } }
        do {
            let nextFeed = try await API.feed()
            guard request == feedRequest else { return }
            feed = nextFeed
            loadError = nil
        } catch {
            if request == feedRequest { loadError = friendly(error) }
        }
        await loadPeople()
    }

    /// People to follow and today's nudges. Extras beside the feed, so a failure leaves them as they were.
    private func loadPeople() async {
        let generation = accountGeneration
        async let people = try? API.suggestions()
        async let waiting = try? API.nudges()
        let (nextPeople, nextNudges) = await (people, waiting)
        guard generation == accountGeneration else { return }
        if let nextPeople {
            suggestions = nextPeople
            for person in nextPeople { followChanges[person.handle] = nil }
        }
        if let nextNudges { nudges = nextNudges }
    }

    /// Shows the change right away and takes it back if the server refuses. The list of people keeps
    /// its order until the next refresh, so a tile doesn't vanish under a finger.
    func setFollow(handle: String, on: Bool) async throws {
        let generation = accountGeneration
        let before = followChanges[handle]
        followChanges[handle] = on
        do {
            try await API.setFollow(handle: handle, on: on)
        } catch {
            if generation == accountGeneration { followChanges[handle] = before }
            throw error
        }
        guard generation == accountGeneration else { return }
        // The feed is made of the people you follow. A failed reload keeps the posts on screen.
        feedRequest += 1
        let request = feedRequest
        let nextFeed = try? await API.feed()
        guard request == feedRequest else { return }
        if let nextFeed { feed = nextFeed }
        loadingFeed = false
    }

    /// A fresh answer from the server replaces what was changed here.
    func person(handle: String) async throws -> (profile: UserProfile, isFollowing: Bool) {
        let person = try await API.person(handle: handle)
        followChanges[handle] = nil
        return person
    }

    /// The signed-in person's synced days, newest first.
    func loadUsage() async {
        guard isAuthenticated else { return }
        guard SessionStore.load() != nil else {
            sessionDidEnd()
            return
        }
        let generation = accountGeneration
        usageFailed = false
        loadingUsage = true
        defer { if generation == accountGeneration { loadingUsage = false } }
        do {
            #if DEBUG
            // QA in the Simulator: BURNT_DEBUG_USAGE={"days":[…]} shows those days instead of the
            // account's. Never compiled into TestFlight or App Store builds.
            if let raw = ProcessInfo.processInfo.environment["BURNT_DEBUG_USAGE"],
               let response = try? JSONDecoder().decode(UsageResponse.self, from: Data(raw.utf8)) {
                usage = response.days
                usageRank = response.rank
                usageLoaded = true
                return
            }
            #endif
            let response = try await API.usage()
            guard generation == accountGeneration else { return }
            usage = response.days
            usageRank = response.rank
            usageLoaded = true
        } catch {
            guard generation == accountGeneration else { return }
            if SessionStore.load() == nil {
                sessionDidEnd()
            } else {
                usageFailed = true
                loadError = friendly(error)
            }
        }
    }

    func loadAccount() async {
        let generation = accountGeneration
        loadingAccount = true
        defer { if generation == accountGeneration { loadingAccount = false } }
        guard SessionStore.load() != nil else {
            if hasStoredSession || profile != nil { clearAccount() }
            return
        }
        hasStoredSession = true

        do {
            let current = try await API.profile()
            guard generation == accountGeneration, SessionStore.load() != nil else { return }
            profile = current
            authNotice = nil
            let summary = try await API.me()
            guard generation == accountGeneration else { return }
            me = summary
        } catch {
            guard generation == accountGeneration else { return }
            if SessionStore.load() == nil {
                sessionDidEnd()
            } else {
                loadError = friendly(error)
            }
        }
    }

    func signInWithGitHub() async throws {
        let session = try await GitHubSignIn.shared.signIn()
        authBusy = true
        defer { authBusy = false }
        try SessionStore.save(session)
        await loadAccount()
    }

    func signInWithApple(idToken: String, nonce: String, fullName: String?) async throws {
        authBusy = true
        defer { authBusy = false }
        try await API.signInWithApple(idToken: idToken, nonce: nonce, fullName: fullName)
        await loadAccount()
    }

    func signIn(email: String, password: String) async throws {
        authBusy = true
        defer { authBusy = false }
        try await API.signIn(email: email, password: password)
        await loadAccount()
    }

    func signUp(
        email: String,
        password: String,
        handle: String,
        displayName: String,
        company: String
    ) async throws {
        authBusy = true
        defer { authBusy = false }
        let needsConfirmation = try await API.signUp(
            email: email,
            password: password,
            handle: handle,
            displayName: displayName,
            company: company
        )
        if needsConfirmation {
            authNotice = "Check your email to confirm the account, then sign in here."
        } else {
            await loadAccount()
        }
    }

    func saveProfile(_ update: ProfileUpdate) async throws {
        authBusy = true
        defer { authBusy = false }
        let generation = accountGeneration
        let updated = try await API.updateProfile(update)
        guard generation == accountGeneration else { return }
        profile = updated
        let summary = try? await API.me()
        guard generation == accountGeneration else { return }
        me = summary
    }

    func uploadAvatar(_ data: Data) async throws -> String {
        authBusy = true
        defer { authBusy = false }
        return try await API.uploadAvatar(data)
    }

    func signOut() {
        API.signOut()
        clearAccount()
    }

    func sessionDidEnd() {
        // A delayed notification from a previous account must not close a new session.
        guard hasStoredSession, SessionStore.load() == nil else { return }
        clearAccount()
        authNotice = "Your session expired. Please sign in again."
    }

    private func clearAccount() {
        accountGeneration += 1
        feedRequest += 1
        boardRequest += 1
        hasStoredSession = false
        profile = nil
        me = nil
        usage = []
        usageRank = nil
        usageLoaded = false
        usageFailed = false
        feed = []
        suggestions = []
        nudges = []
        followChanges = [:]
        entries = []
        stats = nil
        loadingAccount = false
        loadingUsage = false
        loadingBoard = false
        loadingFeed = false
        moderationNotice = nil
        authNotice = nil
        loadError = nil
    }

    func deleteAccount() async throws {
        authBusy = true
        defer { authBusy = false }
        try await API.deleteAccount()
        signOut()
        authNotice = "Your account was deleted."
    }

    func block(userId: String, handle: String) async throws {
        try await API.setBlock(userId: userId, blocked: true)
        feed.removeAll { $0.userId == userId }
        entries.removeAll { $0.handle == handle }
        suggestions.removeAll { $0.handle == handle }
        moderationNotice = "Blocked @\(handle)."
    }

    func refreshModeratedContent() async {
        async let feed: Void = loadFeed()
        async let board: Void = loadBoard()
        _ = await (feed, board)
    }

    func refreshAll() async {
        guard isAuthenticated else { return }
        let generation = accountGeneration
        await loadBoard()
        guard generation == accountGeneration else { return }
        await loadFeed()
        guard generation == accountGeneration else { return }
        await loadAccount()
        guard generation == accountGeneration else { return }
        await loadUsage()
    }

    private func friendly(_ error: Error) -> String {
        if (error as? URLError)?.code == .cannotConnectToHost
            || (error as? URLError)?.code == .cannotFindHost {
            return "Can’t reach aitokenmaxxing right now. Check your connection and try again."
        }
        return error.localizedDescription
    }
}

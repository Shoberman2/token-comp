import SwiftUI
import Observation

@MainActor
@Observable
final class AppModel {
    var range: Timeframe = .day
    var entries: [RankEntry] = []
    var feed: [Burn] = []
    var stats: Stats?
    var me: Me?
    var profile: UserProfile?
    var models: [String] = kModels
    var usage: [UsageDay] = []
    var usageLoaded = false
    /// Where the last 30 days rank among everyone who syncs (nil until 5 people do).
    var usageRank: PeerRank?
    var loadingUsage = false

    var loadingBoard = false
    var loadingFeed = false
    var loadingAccount = true
    var authBusy = false
    var loadError: String?
    var authNotice: String?
    var moderationNotice: String?
    private var feedRequest = 0
    private var boardRequest = 0


    var isAuthenticated: Bool { profile != nil }

    func bootstrap() async {
        await loadAccount()
        await loadUsage()
        await loadBoard()
        await loadFeed()
        if let remoteModels = try? await API.models(), !remoteModels.isEmpty {
            models = remoteModels
        }
    }

    func loadBoard() async {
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
    }

    /// The signed-in person's synced days, newest first.
    func loadUsage() async {
        guard SessionStore.load() != nil else {
            usage = []
            usageRank = nil
            usageLoaded = false
            return
        }
        loadingUsage = true
        defer { loadingUsage = false }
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
            usage = response.days
            usageRank = response.rank
            usageLoaded = true
        } catch {
            if SessionStore.load() == nil { usage = [] }
            loadError = friendly(error)
        }
    }

    func loadAccount() async {
        loadingAccount = true
        defer { loadingAccount = false }
        guard SessionStore.load() != nil else {
            profile = nil
            me = nil
            return
        }

        do {
            profile = try await API.profile()
            me = try await API.me()
            authNotice = nil
        } catch {
            if SessionStore.load() == nil {
                profile = nil
                me = nil
            }
            loadError = friendly(error)
        }
    }

    func signInWithGitHub() async throws {
        let session = try await GitHubSignIn.shared.signIn()
        authBusy = true
        defer { authBusy = false }
        try SessionStore.save(session)
        await loadAccount()
        await loadUsage()
        await loadFeed()
    }

    func signInWithApple(idToken: String, nonce: String, fullName: String?) async throws {
        authBusy = true
        defer { authBusy = false }
        try await API.signInWithApple(idToken: idToken, nonce: nonce, fullName: fullName)
        await loadAccount()
        await loadUsage()
        await loadFeed()
    }

    func signIn(email: String, password: String) async throws {
        authBusy = true
        defer { authBusy = false }
        try await API.signIn(email: email, password: password)
        await loadAccount()
        await loadUsage()
        await loadFeed()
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
            await loadUsage()
            await loadFeed()
        }
    }

    func saveProfile(_ update: ProfileUpdate) async throws {
        authBusy = true
        defer { authBusy = false }
        profile = try await API.updateProfile(update)
        me = try? await API.me()
    }

    func uploadAvatar(_ data: Data) async throws -> String {
        authBusy = true
        defer { authBusy = false }
        return try await API.uploadAvatar(data)
    }

    func signOut() {
        API.signOut()
        profile = nil
        me = nil
        usage = []
        usageRank = nil
        usageLoaded = false
        authNotice = nil
        Task { await loadFeed() }
    }

    func deleteAccount() async throws {
        authBusy = true
        defer { authBusy = false }
        try await API.deleteAccount()
        signOut()
        authNotice = "Your account was deleted."
        feed = []
        entries = []
        moderationNotice = nil
        await loadBoard()
    }

    func block(userId: String, handle: String) async throws {
        try await API.setBlock(userId: userId, blocked: true)
        feed.removeAll { $0.userId == userId }
        entries.removeAll { $0.handle == handle }
        moderationNotice = "Blocked @\(handle)."
    }

    func refreshModeratedContent() async {
        async let feed: Void = loadFeed()
        async let board: Void = loadBoard()
        _ = await (feed, board)
    }

    func refreshAll() async {
        await loadBoard()
        await loadFeed()
        await loadAccount()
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

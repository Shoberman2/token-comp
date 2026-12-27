import SwiftUI
import Observation

@MainActor
@Observable
final class AppModel {
    /// Ranks open on the week: nobody has posted yet early in most days.
    var range: Timeframe = .week
    var entries: [RankEntry] = []
    /// The last try for the ranks failed. `loadError` is shared with the feed, which may load fine after.
    var boardFailed = false
    var feed: [Burn] = []
    /// The feed shows everyone while the people you follow have no posts.
    private(set) var feedIsEveryone = false
    var suggestions: [Suggestion] = []
    var nudges: [Nudge] = []
    private(set) var friends: FriendLists?
    private(set) var friendsFailed = false
    /// Who the signed-in person follows, by handle. The one place every follow button reads.
    private(set) var follows: [String: Bool] = [:]
    /// Follows being saved. One change per person at a time, so the last tap wins.
    private(set) var followsPending: Set<String> = []
    /// Goes up when a follow changes here, so an answer asked for before that is ignored.
    private var followVersion: [String: Int] = [:]
    /// Goes up with every follow or block here. Lists asked for before that are out of date.
    private var peopleVersion = 0
    /// Names and pictures seen so far, to add someone to the friends list right away.
    private var known: [String: Friend] = [:]
    private var nudgedOn: [String: String] = [:]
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
    /// Here, not in the screen, so changing tabs keeps the command someone just copied.
    private(set) var pairing = Pairing()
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
    private var usageRequest = 0
    private var usageAnswered = 0
    private var friendsRequest = 0
    private var friendsAnswered = 0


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
            boardFailed = false
            loadError = nil
        } catch {
            if request == boardRequest {
                boardFailed = true
                loadError = friendly(error)
            }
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
            feed = nextFeed.burns
            feedIsEveryone = nextFeed.discover ?? false
            loadError = nil
        } catch {
            if request == feedRequest { loadError = friendly(error) }
        }
        await loadPeople()
    }

    /// People to follow, friends and today's nudges. Extras beside the feed, so a failure leaves
    /// them as they were.
    private func loadPeople() async {
        let generation = accountGeneration
        let versions = followVersion
        let version = peopleVersion
        async let people = try? API.suggestions()
        async let waiting = try? API.nudges()
        async let lists: Void = loadFriends()
        let (nextPeople, nextNudges, _) = await (people, waiting, lists)
        guard generation == accountGeneration, version == peopleVersion else { return }
        if let nextPeople {
            suggestions = nextPeople
            for person in nextPeople {
                learn(person.handle, false, asOf: versions)
                known[person.handle] = Friend(handle: person.handle, displayName: person.displayName, avatarUrl: person.avatarUrl)
            }
        }
        if let nextNudges { nudges = nextNudges }
    }

    /// Reads who you follow and who follows you. A failure keeps the lists already shown.
    func loadFriends() async {
        guard isAuthenticated else { return }
        let generation = accountGeneration
        let versions = followVersion
        let version = peopleVersion
        friendsRequest += 1
        let request = friendsRequest
        let next = try? await API.friends()
        guard generation == accountGeneration else { return }
        // A change made meanwhile asks again, and a newer answer may already be here.
        if let next, version == peopleVersion, request > friendsAnswered {
            friendsAnswered = request
            friends = next
            for person in next.following { learn(person.handle, true, asOf: versions) }
            friendsFailed = false
        } else if request == friendsRequest {
            friendsFailed = true
        }
    }

    /// Takes the server's word on a follow, unless it changed here after the question was asked.
    private func learn(_ handle: String, _ following: Bool, asOf versions: [String: Int]) {
        guard versions[handle] == followVersion[handle], !followsPending.contains(handle) else { return }
        follows[handle] = following
    }

    func person(handle: String) async throws -> UserProfile {
        // Asked for while signed out, the answer could reach whoever signs in next.
        guard isAuthenticated else { throw CancellationError() }
        let generation = accountGeneration
        let versions = followVersion
        let person = try await API.person(handle: handle)
        guard generation == accountGeneration else { throw CancellationError() }
        learn(handle, person.isFollowing, asOf: versions)
        known[handle] = Friend(handle: handle, displayName: person.profile.displayName, avatarUrl: person.profile.avatarUrl)
        return person.profile
    }

    /// Shows the change right away and takes it back if the server refuses. The list of people keeps
    /// its order until the next refresh, so a tile doesn't vanish under a finger. False when there is
    /// nothing left to update: the account changed, or the person was blocked while this was saving.
    @discardableResult
    func setFollow(handle: String, on: Bool) async throws -> Bool {
        guard isAuthenticated, !followsPending.contains(handle) else { return false }
        let generation = accountGeneration
        let version = followVersion[handle]
        let before = follows[handle]
        follows[handle] = on
        followsPending.insert(handle)
        do {
            try await API.setFollow(handle: handle, on: on)
        } catch {
            if generation == accountGeneration {
                followsPending.remove(handle)
                if version == followVersion[handle] { follows[handle] = before }
            }
            throw error
        }
        guard generation == accountGeneration else { return false }
        followsPending.remove(handle)
        guard version == followVersion[handle] else { return false }
        followVersion[handle, default: 0] += 1
        peopleVersion += 1

        // Saved: show it everywhere now, then let the server confirm.
        if !on { feed.removeAll { $0.handle == handle } }
        if let lists = friends {
            var following = lists.following.filter { $0.handle != handle }
            if on, let person = known[handle] { following.insert(person, at: 0) }
            friends = FriendLists(following: following, followers: lists.followers)
        }
        feedRequest += 1
        let request = feedRequest
        async let lists: Void = loadFriends()
        let nextFeed = try? await API.feed()
        await lists
        guard generation == accountGeneration else { return false }
        guard request == feedRequest else { return true }
        if let nextFeed {
            feed = nextFeed.burns
            feedIsEveryone = nextFeed.discover ?? false
        }
        loadingFeed = false
        return true
    }

    /// One nudge a friend a day, counted in UTC like the server does.
    func nudgedToday(_ handle: String) -> Bool { nudgedOn[handle] == Self.utcDay }
    private static var utcDay: String { Date.now.formatted(.iso8601.year().month().day()) }

    func nudge(handle: String) async throws {
        let generation = accountGeneration
        let day = Self.utcDay
        try await API.nudge(handle: handle)
        if generation == accountGeneration { nudgedOn[handle] = day }
    }

    /// The signed-in person's synced days, newest first.
    func loadUsage() async {
        guard isAuthenticated else { return }
        guard SessionStore.load() != nil else {
            sessionDidEnd()
            return
        }
        let generation = accountGeneration
        usageRequest += 1
        let request = usageRequest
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
            // An answer older than the one on screen may be from before the computer posted.
            guard generation == accountGeneration, request > usageAnswered else { return }
            usageAnswered = request
            usage = response.days
            usageRank = response.rank
            usageLoaded = true
            usageFailed = false
            if !usage.isEmpty { pairing = Pairing() }
        } catch {
            guard generation == accountGeneration, request > usageAnswered else { return }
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
        pairing = Pairing()
        feed = []
        suggestions = []
        nudges = []
        friends = nil
        friendsFailed = false
        known = [:]
        peopleVersion += 1
        feedIsEveryone = false
        follows = [:]
        followsPending = []
        followVersion = [:]
        nudgedOn = [:]
        entries = []
        boardFailed = false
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
        let generation = accountGeneration
        try await API.setBlock(userId: userId, blocked: true)
        guard generation == accountGeneration else { return }
        // Anything asked for before the block may still name them.
        feedRequest += 1
        boardRequest += 1
        loadingFeed = false
        loadingBoard = false
        peopleVersion += 1
        followVersion[handle, default: 0] += 1
        feed.removeAll { $0.userId == userId }
        entries.removeAll { $0.handle == handle }
        suggestions.removeAll { $0.handle == handle }
        nudges.removeAll { $0.handle == handle }
        // The server keeps the follow for if they are unblocked, so forget it here and ask again then.
        follows[handle] = nil
        if let lists = friends {
            friends = FriendLists(following: lists.following.filter { $0.handle != handle },
                                  followers: lists.followers.filter { $0.handle != handle })
        }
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

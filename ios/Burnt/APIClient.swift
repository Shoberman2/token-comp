import Foundation

enum AppConfig {
    static let websiteURL = URL(string: "https://www.aitokenmaxxing.co")!

    /// Override at runtime with the "burnt.baseURL" UserDefaults key.
    static var baseURL: URL {
        if let override = UserDefaults.standard.string(forKey: "burnt.baseURL"),
           let url = URL(string: override) {
            return url
        }
        #if targetEnvironment(simulator)
        return URL(string: "http://localhost:3111")!
        #else
        return URL(string: "https://burnt-delta.vercel.app")!
        #endif
    }
}

struct APIError: LocalizedError {
    let message: String
    var statusCode: Int?
    var errorDescription: String? { message }

    // The mobile endpoint also wraps upstream outages in HTTP 400. Only discard
    // credentials for an explicit rejection, never a timeout or an ambiguous error.
    var rejectsRefresh: Bool {
        if statusCode == 401 || statusCode == 403 { return true }
        guard statusCode == 400 else { return false }
        let detail = message.lowercased()
        let invalidToken = detail.contains("refresh token") &&
            ["invalid", "expired", "revoked", "not found", "already used", "required"].contains { detail.contains($0) }
        return invalidToken || detail.contains("session has expired") || detail.contains("sign in again")
    }
}

struct NewBurn {
    var image: Data
    var imageType: String
    var tokens: Int
    var model: String
    var caption: String
    var cost: Double?
}

struct ProfileUpdate: Encodable {
    var handle: String
    var displayName: String
    var company: String
    var avatarUrl: String
    var bio: String
    var website: String
    var defaultModel: String
}

private struct AuthRequest: Encodable {
    var action: String
    var email: String?
    var password: String?
    var handle: String?
    var displayName: String?
    var company: String?
    var joinCode: String?
    var refreshToken: String?
    var idToken: String? = nil
    var nonce: String? = nil
    var fullName: String? = nil
}

private struct APIMessage: Decodable {
    let error: String?
}

enum API {
    private static let session = URLSession(configuration: .default)

    static func leaderboard(_ range: Timeframe) async throws -> [RankEntry] {
        let data = try await get(
            "api/leaderboard",
            queryItems: [URLQueryItem(name: "range", value: range.rawValue)],
            authorized: SessionStore.load() != nil
        )
        return try decode(LeaderboardResponse.self, from: data).entries
    }

    static func feed() async throws -> FeedResponse {
        let data = try await get("api/feed", authorized: SessionStore.load() != nil)
        return try decode(FeedResponse.self, from: data)
    }

    static func stats() async throws -> Stats {
        try decode(Stats.self, from: await get("api/stats"))
    }

    static func models() async throws -> [String] {
        try decode(ModelsResponse.self, from: await get("api/models")).models
    }

    static func usage() async throws -> UsageResponse {
        try decode(UsageResponse.self, from: await get("api/usage", authorized: true))
    }

    /// The code in the command that connects a computer to this account.
    static func newPairCode() async throws -> PairCode {
        try decode(PairCode.self, from: await sendJSON("api/sync/pair", method: "POST", value: [String: String](), authorized: true))
    }

    static func pairStatus(id: String) async throws -> PairStatus {
        try decode(PairStatus.self, from: await get("api/sync/pair", queryItems: [URLQueryItem(name: "id", value: id)], authorized: true))
    }

    static func me() async throws -> Me {
        try decode(Me.self, from: await get("api/me", authorized: true))
    }

    static func profile(handle: String? = nil) async throws -> UserProfile {
        let query = handle.map { [URLQueryItem(name: "handle", value: $0)] } ?? []
        let data = try await get("api/profile", queryItems: query, authorized: handle == nil || SessionStore.load() != nil)
        let response = try decode(ProfileResponse.self, from: data)
        guard let profile = response.profile else {
            throw APIError(message: "Your profile is not ready yet.")
        }
        return profile
    }

    /// Someone else's profile, and whether the signed-in person follows them.
    static func person(handle: String) async throws -> (profile: UserProfile, isFollowing: Bool) {
        let data = try await get(
            "api/profile", queryItems: [URLQueryItem(name: "handle", value: handle)],
            authorized: SessionStore.load() != nil
        )
        let response = try decode(ProfileResponse.self, from: data)
        guard let profile = response.profile else { throw APIError(message: "Profile not found.") }
        return (profile, response.isFollowing ?? false)
    }

    static func suggestions() async throws -> [Suggestion] {
        struct Response: Decodable { let suggestions: [Suggestion] }
        return try decode(Response.self, from: await get("api/discover", authorized: true)).suggestions
    }

    static func friends() async throws -> FriendLists {
        try decode(FriendLists.self, from: await get("api/follow", authorized: true))
    }

    static func setFollow(handle: String, on: Bool) async throws {
        struct Body: Encodable { let following: String; let on: Bool }
        _ = try await sendJSON("api/follow", method: "POST", value: Body(following: handle, on: on), authorized: true)
    }

    static func nudges() async throws -> [Nudge] {
        struct Response: Decodable { let nudges: [Nudge] }
        return try decode(Response.self, from: await get("api/nudges", authorized: true)).nudges
    }

    static func nudge(handle: String) async throws {
        _ = try await sendJSON("api/nudges", method: "POST", value: ["handle": handle], authorized: true)
    }

    static func updateProfile(_ update: ProfileUpdate) async throws -> UserProfile {
        let data = try await sendJSON("api/profile", method: "PATCH", value: update, authorized: true)
        let response = try decode(ProfileResponse.self, from: data)
        guard let profile = response.profile else {
            throw APIError(message: "The server did not return your profile.")
        }
        return profile
    }

    static func deleteAccount() async throws {
        var request = URLRequest(url: url("api/account"))
        request.httpMethod = "DELETE"
        _ = try await perform(request, authorized: true)
    }

    static func blockedPeople() async throws -> [BlockedPerson] {
        struct Response: Decodable { let blocks: [BlockedPerson] }
        let data = try await get("api/blocks", authorized: true)
        return try decode(Response.self, from: data).blocks
    }

    static func setBlock(userId: String, blocked: Bool) async throws {
        _ = try await sendJSON(
            "api/blocks", method: blocked ? "POST" : "DELETE",
            value: ["userId": userId], authorized: true
        )
    }

    static func report(burnId: String?, userId: String, reason: String) async throws {
        let target = burnId.map { ["burnId": $0] } ?? ["userId": userId]
        _ = try await sendJSON(
            "api/reports", method: "POST",
            value: target.merging(["reason": reason]) { _, reason in reason }, authorized: true
        )
    }

    static func signIn(email: String, password: String) async throws {
        let response = try await authenticate(AuthRequest(
            action: "sign-in", email: email, password: password,
            handle: nil, displayName: nil, company: nil, joinCode: nil, refreshToken: nil
        ))
        guard let authSession = response.session else {
            throw APIError(message: "The server did not return a session.")
        }
        try SessionStore.save(authSession)
    }

    static func signUp(
        email: String,
        password: String,
        handle: String,
        displayName: String,
        company: String
    ) async throws -> Bool {
        let response = try await authenticate(AuthRequest(
            action: "sign-up", email: email, password: password,
            handle: handle, displayName: displayName, company: company,
            joinCode: nil, refreshToken: nil
        ))
        if let authSession = response.session {
            try SessionStore.save(authSession)
        }
        return response.requiresEmailConfirmation == true
    }

    static func signInWithApple(idToken: String, nonce: String, fullName: String?) async throws {
        let response = try await authenticate(AuthRequest(
            action: "apple", email: nil, password: nil,
            handle: nil, displayName: nil, company: nil, joinCode: nil, refreshToken: nil,
            idToken: idToken, nonce: nonce, fullName: fullName
        ))
        guard let authSession = response.session else {
            throw APIError(message: "The server did not return a session.")
        }
        try SessionStore.save(authSession)
    }

    static func signOut() {
        SessionStore.clear()
    }

    @discardableResult
    static func post(_ burn: NewBurn) async throws -> Burn {
        let boundary = "Boundary-\(UUID().uuidString)"
        var request = URLRequest(url: url("api/burns"))
        request.httpMethod = "POST"
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")

        var body = Data()
        body.appendFormField("tokens", value: String(burn.tokens), boundary: boundary)
        body.appendFormField("model", value: burn.model, boundary: boundary)
        if !burn.caption.isEmpty {
            body.appendFormField("caption", value: burn.caption, boundary: boundary)
        }
        if let cost = burn.cost {
            body.appendFormField("cost", value: String(cost), boundary: boundary)
        }
        body.appendFile(
            name: "image",
            filename: burn.imageType.contains("png") ? "burn.png" : "burn.jpg",
            mimeType: burn.imageType,
            data: burn.image,
            boundary: boundary
        )
        body.append("--\(boundary)--\r\n")
        request.httpBody = body

        struct Wrapper: Decodable { let burn: Burn }
        return try decode(Wrapper.self, from: await perform(request, authorized: true)) .burn
    }

    static func uploadAvatar(_ image: Data, mimeType: String = "image/jpeg") async throws -> String {
        let boundary = "Boundary-\(UUID().uuidString)"
        var request = URLRequest(url: url("api/avatar"))
        request.httpMethod = "POST"
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var body = Data()
        body.appendFile(
            name: "image", filename: "avatar.jpg", mimeType: mimeType,
            data: image, boundary: boundary
        )
        body.append("--\(boundary)--\r\n")
        request.httpBody = body
        return try decode(AvatarResponse.self, from: await perform(request, authorized: true)).avatarUrl
    }

    private static func authenticate(_ value: AuthRequest) async throws -> AuthResponse {
        let data = try await sendJSON("api/auth/mobile", method: "POST", value: value, authorized: false)
        return try decode(AuthResponse.self, from: data)
    }

    @MainActor private static var renewing: [String: Task<Void, Error>] = [:]
    @MainActor private static var renewed: (from: String, to: String)?

    /// Reads that expire together share one renewal, and one that arrives late uses its result.
    private static func refreshSession(_ refreshToken: String) async throws {
        let renewal: Task<Void, Error>? = await MainActor.run {
            if let renewed, renewed.from == refreshToken, SessionStore.load()?.refreshToken == renewed.to { return nil }
            if let running = renewing[refreshToken] { return running }
            let task = Task { @MainActor in
                defer { renewing[refreshToken] = nil }
                try await renewSession(refreshToken)
            }
            renewing[refreshToken] = task
            return task
        }
        try await renewal?.value
    }

    private static func renewSession(_ refreshToken: String) async throws {
        let response = try await authenticate(AuthRequest(
            action: "refresh", email: nil, password: nil, handle: nil,
            displayName: nil, company: nil, joinCode: nil, refreshToken: refreshToken
        ))
        guard let authSession = response.session else {
            throw APIError(message: "Your session has expired. Please sign in again.", statusCode: 401)
        }
        // A refresh that finished after sign-out cannot re-open the app on the next launch.
        try await MainActor.run {
            guard SessionStore.load()?.refreshToken == refreshToken else { throw CancellationError() }
            try SessionStore.save(authSession)
            renewed = (from: refreshToken, to: authSession.refreshToken)
        }
    }

    private static func get(
        _ path: String,
        queryItems: [URLQueryItem] = [],
        authorized: Bool = false
    ) async throws -> Data {
        var components = URLComponents(url: url(path), resolvingAgainstBaseURL: false)!
        if !queryItems.isEmpty { components.queryItems = queryItems }
        return try await perform(URLRequest(url: components.url!), authorized: authorized)
    }

    private static func sendJSON<T: Encodable>(
        _ path: String,
        method: String,
        value: T,
        authorized: Bool
    ) async throws -> Data {
        var request = URLRequest(url: url(path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(value)
        return try await perform(request, authorized: authorized)
    }

    private static func perform(
        _ original: URLRequest,
        authorized: Bool,
        retryAfterRefresh: Bool = true
    ) async throws -> Data {
        var request = original
        let authSession = SessionStore.load()
        if authorized {
            guard let authSession else {
                throw APIError(message: "Sign in to continue.")
            }
            request.setValue("Bearer \(authSession.accessToken)", forHTTPHeaderField: "Authorization")
        }

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw APIError(message: "No response from the server.")
        }

        if http.statusCode == 401, authorized, retryAfterRefresh, let refreshToken = authSession?.refreshToken {
            do {
                try await refreshSession(refreshToken)
            } catch let error as APIError where error.rejectsRefresh {
                await MainActor.run {
                    if SessionStore.load()?.refreshToken == refreshToken { SessionStore.clear() }
                }
                throw error
            }
            return try await perform(original, authorized: true, retryAfterRefresh: false)
        }
        if http.statusCode == 401, authorized, let authSession {
            await MainActor.run {
                if SessionStore.load()?.accessToken == authSession.accessToken { SessionStore.clear() }
            }
        }

        guard (200..<300).contains(http.statusCode) else {
            let message = (try? JSONDecoder().decode(APIMessage.self, from: data).error)
            throw APIError(message: message ?? "Server error (\(http.statusCode)).", statusCode: http.statusCode)
        }
        return data
    }

    private static func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(type, from: data)
        } catch {
            throw APIError(message: "The server returned an unreadable response.")
        }
    }

    private static func url(_ path: String) -> URL {
        AppConfig.baseURL.appending(path: path)
    }
}

private extension Data {
    mutating func append(_ string: String) {
        if let data = string.data(using: .utf8) { append(data) }
    }

    mutating func appendFormField(_ name: String, value: String, boundary: String) {
        append("--\(boundary)\r\n")
        append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n")
        append("\(value)\r\n")
    }

    mutating func appendFile(
        name: String,
        filename: String,
        mimeType: String,
        data: Data,
        boundary: String
    ) {
        append("--\(boundary)\r\n")
        append("Content-Disposition: form-data; name=\"\(name)\"; filename=\"\(filename)\"\r\n")
        append("Content-Type: \(mimeType)\r\n\r\n")
        append(data)
        append("\r\n")
    }
}

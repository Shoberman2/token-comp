// What the app sends to follow and nudge people, and how it reads the answers. From the repo root:
// xcrun swiftc -j 1 ios/Burnt/{Models,APIClient}.swift ios/Tests/PeopleTests.swift -o /tmp/check-people && /tmp/check-people
import Foundation

typealias PeerRank = Int

enum SessionStore {
    static var saved: AuthSession? = AuthSession(accessToken: "token", refreshToken: "next", expiresAt: nil)
    static func load() -> AuthSession? { saved }
    static func save(_ session: AuthSession) throws { saved = session }
    static func clear() { saved = nil }
}

// Only this test target shadows URLSession, so no request can leave this process.
struct URLSession {
    private let wrapped: Foundation.URLSession
    init(configuration: URLSessionConfiguration) {
        configuration.protocolClasses = [PeopleFixture.self]
        wrapped = Foundation.URLSession(configuration: configuration)
    }

    func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        PeopleFixture.sent = request
        return try await wrapped.data(for: request)
    }
}

private final class PeopleFixture: URLProtocol {
    static var sent: URLRequest?
    static var status = 200
    static var body = ""

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}
    override func startLoading() {
        let response = HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(Self.body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main struct PeopleTests {
    static func answer(_ status: Int = 200, _ body: String) { (PeopleFixture.status, PeopleFixture.body) = (status, body) }

    /// The method, path and JSON of the last request, which must carry the session.
    static func last() -> (String, String, NSDictionary) {
        let request = PeopleFixture.sent!
        precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer token")
        let json = request.httpBody.flatMap { try? JSONSerialization.jsonObject(with: $0) as? NSDictionary } ?? [:]
        return (request.httpMethod!, request.url!.path + (request.url!.query.map { "?" + $0 } ?? ""), json)
    }

    static func main() async throws {
        UserDefaults.standard.setVolatileDomain(["burnt.baseURL": "http://127.0.0.1:1"], forName: UserDefaults.argumentDomain)

        answer(#"{"ok":true,"following":true}"#)
        for on in [true, false] {
            try await API.setFollow(handle: "ana", on: on)
            precondition(last() == ("POST", "/api/follow", ["following": "ana", "on": on]))
        }

        answer(#"{"ok":true,"already":true}"#)
        try await API.nudge(handle: "ana")
        precondition(last() == ("POST", "/api/nudges", ["handle": "ana"]))
        answer(403, #"{"error":"You can only nudge people you follow."}"#)
        do {
            try await API.nudge(handle: "ana")
            preconditionFailure("A refused nudge must fail")
        } catch {
            precondition(error.localizedDescription == "You can only nudge people you follow.")
        }

        answer(#"{"nudges":[{"handle":"ben","displayName":"Ben"}]}"#)
        let nudges = try await API.nudges()
        precondition(nudges == [Nudge(handle: "ben", displayName: "Ben")])

        // As the live site answers: no picture, and totals beyond 32 bits.
        answer(#"{"suggestions":[{"handle":"ana","displayName":"Ana","totalTokens":6677039076,"posts":8,"avatarUrl":null}]}"#)
        let people = try await API.suggestions()
        precondition(people == [Suggestion(handle: "ana", displayName: "Ana", avatarUrl: nil, totalTokens: 6_677_039_076, posts: 8)])

        answer(#"{"following":[{"handle":"ana","displayName":"Ana","avatarUrl":null}],"followers":[]}"#)
        let friends = try await API.friends()
        precondition(friends.following.map(\.handle) == ["ana"] && friends.followers.isEmpty)
        precondition(last() == ("GET", "/api/follow", [:]))

        let profile = #""profile":{"handle":"ana","displayName":"Ana","streak":0,"postedToday":false,"posts":0,"totalTokens":0,"bestBurn":0,"bestDayTokens":0,"followers":1,"following":2,"burns":[]}"#
        for (extra, expected) in [(#","isFollowing":true"#, true), (#","isFollowing":false"#, false), ("", false)] {
            answer("{\(profile)\(extra)}")
            let person = try await API.person(handle: "ana")
            precondition(person.isFollowing == expected && person.profile.followers == 1)
            precondition(last() == ("GET", "/api/profile?handle=ana", [:]))
        }
        print("PASS follow, unfollow, nudge, refused nudge, nudges, people to follow, friends and profiles")
    }

    static func answer(_ body: String) { answer(200, body) }
}

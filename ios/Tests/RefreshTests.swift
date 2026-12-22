// Run independently of AuthEntryTests, from the repo root.
// xcrun swiftc -j 1 ios/Burnt/{Models,APIClient}.swift ios/Tests/RefreshTests.swift -o /tmp/check-refresh && /tmp/check-refresh
import Foundation

typealias PeerRank = Int

enum SessionStore {
    static var saved: AuthSession?
    static func load() -> AuthSession? { saved }
    static func save(_ session: AuthSession) throws { saved = session }
    static func clear() { saved = nil }
}

// Only this test target shadows URLSession. Install the fixture before creating the
// private session used by APIClient so no request can leave this process.
struct URLSession {
    private let wrapped: Foundation.URLSession
    init(configuration: URLSessionConfiguration) {
        configuration.protocolClasses = [RefreshFixture.self]
        wrapped = Foundation.URLSession(configuration: configuration)
    }

    func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        try await wrapped.data(for: request)
    }
}

private final class RefreshFixture: URLProtocol {
    enum Result { case offline, timeout, cancelled, busy, upstream, rejected, restored, revoked }
    static var result: Result = .offline

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let url = request.url!
        if url.path == "/api/auth/mobile" {
            switch Self.result {
            case .offline: client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
            case .timeout: client?.urlProtocol(self, didFailWithError: URLError(.timedOut))
            case .cancelled: client?.urlProtocol(self, didFailWithError: URLError(.cancelled))
            case .busy: reply(503, #"{"error":"Try again"}"#)
            case .upstream: reply(400, #"{"error":"fetch failed"}"#)
            case .rejected: reply(400, #"{"error":"Invalid Refresh Token: Refresh Token Not Found"}"#)
            case .restored, .revoked:
                reply(200, #"{"session":{"accessToken":"new","refreshToken":"next"}}"#)
            }
        } else if request.value(forHTTPHeaderField: "Authorization") == "Bearer new", Self.result == .restored {
            reply(200, #"{"days":[]}"#)
        } else {
            reply(401, #"{"error":"Sign in again"}"#)
        }
    }

    private func reply(_ status: Int, _ body: String) {
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main struct RefreshTests {
    static func main() async {
        UserDefaults.standard.setVolatileDomain(["burnt.baseURL": "http://127.0.0.1:1"], forName: UserDefaults.argumentDomain)
        precondition(AppConfig.baseURL.host == "127.0.0.1")
        for result in [RefreshFixture.Result.offline, .timeout, .cancelled, .busy, .upstream, .rejected, .restored, .revoked] {
            RefreshFixture.result = result
            SessionStore.saved = AuthSession(accessToken: "old", refreshToken: "first", expiresAt: nil)
            let response = try? await API.usage()
            let expected = result == .restored ? "new" : (result == .rejected || result == .revoked ? nil : "old")
            precondition((response != nil) == (result == .restored) && SessionStore.saved?.accessToken == expected,
                         "Unexpected refresh result for \(result)")
            print("PASS", result)
        }

        // Launch loads the account and the wallet together, so both can find the session expired.
        RefreshFixture.result = .restored
        SessionStore.saved = AuthSession(accessToken: "old", refreshToken: "first", expiresAt: nil)
        async let one = try? API.usage()
        async let two = try? API.usage()
        async let three = try? API.usage()
        let answers = await [one, two, three]
        precondition(answers.allSatisfy { $0 != nil } && SessionStore.saved?.accessToken == "new",
                     "Reads that renew the session together must all finish")
        print("PASS together")
    }
}

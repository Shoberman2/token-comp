import AuthenticationServices
import CryptoKit
import Foundation
import UIKit

/// "Continue with GitHub": opens the website's GitHub sign-in in a private browser
/// sheet and receives the session back on the burnt:// scheme.
@MainActor
final class GitHubSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = GitHubSignIn()
    private var session: ASWebAuthenticationSession?

    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .flatMap(\.windows)
                .first(where: \.isKeyWindow) ?? ASPresentationAnchor()
        }
    }

    func signIn() async throws -> AuthSession {
        let start = AppConfig.baseURL.appending(path: "auth/mobile/github")
        let callback: URL = try await withCheckedThrowingContinuation { continuation in
            let webSession = ASWebAuthenticationSession(url: start, callbackURLScheme: "burnt") { url, error in
                if let url {
                    continuation.resume(returning: url)
                } else if let error = error as? ASWebAuthenticationSessionError, error.code == .canceledLogin {
                    continuation.resume(throwing: CancellationError())
                } else {
                    continuation.resume(throwing: error ?? APIError(message: "GitHub sign-in failed."))
                }
            }
            webSession.presentationContextProvider = self
            // Nothing from this sign-in stays in Safari's cookies.
            webSession.prefersEphemeralWebBrowserSession = true
            session = webSession
            webSession.start()
        }
        session = nil

        var values: [String: String] = [:]
        URLComponents(string: "burnt://x?" + (callback.fragment ?? ""))?.queryItems?.forEach {
            values[$0.name] = $0.value
        }
        if let message = values["error"], !message.isEmpty { throw APIError(message: message) }
        guard let access = values["access_token"], let refresh = values["refresh_token"] else {
            throw APIError(message: "GitHub sign-in did not return a session.")
        }
        return AuthSession(accessToken: access, refreshToken: refresh, expiresAt: Int(values["expires_at"] ?? ""))
    }
}

/// The nonce pair Sign in with Apple needs: Apple gets the hash, the server the raw value.
enum AppleNonce {
    static func random(length: Int = 32) -> String {
        let charset = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._")
        var bytes = [UInt8](repeating: 0, count: length)
        if SecRandomCopyBytes(kSecRandomDefault, length, &bytes) != errSecSuccess {
            return UUID().uuidString + UUID().uuidString
        }
        return String(bytes.map { charset[Int($0) % charset.count] })
    }

    static func sha256(_ input: String) -> String {
        SHA256.hash(data: Data(input.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}

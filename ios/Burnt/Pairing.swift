import Foundation
import Observation

/// Connecting a computer: the command to paste there, and how that is going. The app's side of the
/// website's connect screen (web/components/PairComputer.tsx), with the same times.
@MainActor @Observable
final class Pairing {
    private(set) var code: PairCode?
    /// The computer that ran the command. Nothing is posted yet.
    private(set) var computer: String?
    private(set) var problem: String?
    /// Goes up when someone uses the screen, which starts `watch` over.
    private(set) var round = 0

    @ObservationIgnored private var made = Date.distantPast
    @ObservationIgnored private var usedAt = Date.distantPast
    @ObservationIgnored private let now: () -> Date
    @ObservationIgnored private let pause: (TimeInterval) async -> Void

    init(now: @escaping () -> Date = { .now },
         pause: @escaping (TimeInterval) async -> Void = { try? await Task.sleep(for: .seconds($0)) }) {
        self.now = now
        self.pause = pause
    }

    var command: String? { code.map { "npx -y aitokenmaxxing@latest \($0.code)" } }

    /// A code lasts an hour. It stops being offered a little earlier, unless someone took it late:
    /// they are about to run it, so then it stays for the whole hour.
    private var isOld: Bool {
        let age = now().timeIntervalSince(made)
        return age > 60 * 60 || (age > 55 * 60 && usedAt.timeIntervalSince(made) < 50 * 60)
    }

    /// The command to copy or send. Nil when it is too old, and then a new one is on its way.
    func take() -> String? {
        round += 1
        guard !isOld else { return nil }
        usedAt = now()
        return command
    }

    func startOver() {
        code = nil
        computer = nil
        round += 1
    }

    /// Runs while the screen is open. True once the computer has posted.
    func watch() async -> Bool {
        let hereUntil = now() + 15 * 60
        problem = nil
        while !Task.isCancelled {
            guard let code else {
                guard await makeCode() else { return false }
                await pause(2.5)
                continue
            }
            let status = try? await API.pairStatus(id: code.id)
            guard !Task.isCancelled else { return false }
            if let status {
                if status.posted { return true }
                computer = status.expired ? nil : status.computer
            }
            // The answer comes first: the code may have been used while the app was closed.
            let here = now() < hereUntil
            if computer == nil, status?.expired == true || isOld {
                if !here {
                    self.code = nil
                    problem = "That command has expired."
                    return false
                }
                if status != nil {
                    self.code = nil
                    continue
                }
            }
            await pause(here ? 2.5 : 60)
        }
        return false
    }

    private func makeCode() async -> Bool {
        let asked = now() // before asking, so the app never counts longer than the server
        do {
            let next = try await API.newPairCode()
            guard !Task.isCancelled else { return false }
            (code, made, usedAt) = (next, asked, .distantPast)
            return true
        } catch {
            guard !Task.isCancelled else { return false }
            problem = error is URLError
                ? "Couldn’t make your command. Check your connection."
                : error.localizedDescription
            return false
        }
    }
}

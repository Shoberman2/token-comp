// Run from the repo root.
// xcrun swiftc -j 1 ios/Burnt/{Models,Pairing}.swift ios/Tests/PairingTests.swift -o /tmp/check-pairing && /tmp/check-pairing
import Foundation

typealias PeerRank = Int

struct APIError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

/// The server: a code works for an hour, and can be used and posted from by one computer.
@MainActor enum API {
    static var clock = Date(timeIntervalSince1970: 0)
    static var made: [(code: PairCode, at: Date)] = []
    static var computer: [String: String] = [:]
    static var posted: Set<String> = []
    static var offline = false
    static var refusal: String?
    static var asked = 0

    static func reset() {
        (clock, made, computer, posted) = (Date(timeIntervalSince1970: 0), [], [:], [])
        (offline, refusal, asked) = (false, nil, 0)
    }

    static func newPairCode() async throws -> PairCode {
        if offline { throw URLError(.notConnectedToInternet) }
        if let refusal { throw APIError(message: refusal) }
        let code = PairCode(id: "\(made.count + 1)", code: "CODE\(made.count + 1)")
        made.append((code, clock))
        return code
    }

    static func pairStatus(id: String) async throws -> PairStatus {
        asked += 1
        if offline { throw URLError(.notConnectedToInternet) }
        let old = clock.timeIntervalSince(made[Int(id)! - 1].at) > 3600
        return PairStatus(expired: old && computer[id] == nil, computer: computer[id], posted: posted.contains(id))
    }
}

@main @MainActor
enum PairingTests {
    /// Time only passes in the pauses, and `at` says what happens when.
    static func pairing(_ at: @escaping (TimeInterval, Pairing) -> Void) -> Pairing {
        var pairing: Pairing!
        pairing = Pairing(now: { API.clock }, pause: { seconds in
            API.clock += seconds
            at(API.clock.timeIntervalSince1970, pairing)
            await Task.yield()
        })
        return pairing
    }

    static func main() async {
        // The computer runs the command, then posts.
        API.reset()
        var seen: [String?] = []
        var p = pairing { t, p in
            seen.append(p.computer)
            if t >= 10 { API.computer["1"] = "Studio" }
            if t >= 20 { API.posted = ["1"] }
        }
        precondition(p.command == nil)
        let done = await p.watch()
        precondition(done && p.computer == "Studio" && seen.contains("Studio") && seen.first == .some(nil))
        precondition(p.command == "npx -y aitokenmaxxing@latest CODE1" && API.made.count == 1)
        print("PASS connected, then posted")

        // Nobody touches it for an hour: the last word is a button, not an endless supply of codes.
        API.reset()
        p = pairing { _, _ in }
        let idle = await p.watch()
        precondition(!idle && p.command == nil && p.problem == "That command has expired." && API.made.count == 1)
        precondition(API.asked < 420, "It asks less often once nobody seems to be there")
        p.startOver()
        let again = Task { await p.watch() }
        while p.command == nil { await Task.yield() }
        precondition(p.command?.hasSuffix("CODE2") == true && p.problem == nil)
        again.cancel()
        _ = await again.value
        print("PASS an hour alone")

        // Copied, then away for two hours. Used in the meantime: it says so. Not used: a new command.
        for used in [true, false] {
            API.reset()
            var stop: Task<Bool, Never>?
            p = pairing { t, _ in if t >= 10 { stop?.cancel() } }
            stop = Task { await p.watch() }
            _ = await stop!.value
            precondition(p.take()?.hasSuffix("CODE1") == true)
            API.clock += 7200
            if used { API.computer["1"] = "Studio"; API.posted = ["1"] }
            stop = nil
            let back = Task { await p.watch() }
            if used {
                let posted = await back.value
                precondition(posted && API.made.count == 1)
            } else {
                while API.made.count < 2 || p.command?.hasSuffix("CODE2") != true { await Task.yield() }
                back.cancel()
                _ = await back.value
            }
        }
        print("PASS back after two hours")

        // Too old to hand out at 56 minutes, unless it was taken at 52. Asleep, so nothing else ran.
        for (taken, works) in [(nil, false), (10.0, false), (52.0, true)] as [(Double?, Bool)] {
            API.reset()
            var stop: Task<Bool, Never>?
            p = pairing { _, _ in stop?.cancel() }
            stop = Task { await p.watch() }
            _ = await stop!.value
            if let taken { API.clock = Date(timeIntervalSince1970: taken * 60); precondition(p.take() != nil) }
            API.clock = Date(timeIntervalSince1970: 56 * 60)
            let round = p.round
            precondition((p.take() != nil) == works && p.round == round + 1, "Taken at \(taken ?? 0)")
        }
        print("PASS old commands")

        // Offline: it says so, keeps a command it already has, and recovers when the screen opens again.
        API.reset()
        API.offline = true
        p = pairing { _, _ in }
        var result = await p.watch()
        precondition(!result && p.problem?.contains("connection") == true && p.command == nil)
        API.offline = false
        var polls = 0
        p = pairing { _, _ in
            polls += 1
            API.offline = (2...6).contains(polls)
            if polls == 9 { API.posted = ["1"] }
        }
        result = await p.watch()
        precondition(result && p.problem == nil && API.made.count == 1)
        API.reset()
        API.refusal = "Too many codes. Try again in an hour."
        p = pairing { _, _ in }
        result = await p.watch()
        precondition(!result && p.problem == API.refusal)
        print("PASS offline and refused")
    }
}

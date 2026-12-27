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
    /// Usage from a computer that ran another command.
    static var usageElsewhere = false
    static var offline = false
    static var refusal: String?
    static var asked = 0

    static func reset() {
        (clock, made, computer, posted) = (Date(timeIntervalSince1970: 0), [], [:], [])
        (offline, refusal, asked, usageElsewhere) = (false, nil, 0, false)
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

    static func usage() async throws -> UsageResponse {
        asked += 1
        if offline { throw URLError(.notConnectedToInternet) }
        guard usageElsewhere || !posted.isEmpty else { return UsageResponse(days: [], rank: nil) }
        return UsageResponse(days: [UsageDay(id: "1", day: "2026-12-27", tokens: 1, cost: 0, tools: [], models: [], cacheShare: nil,
                                             sessions: 1, computers: 1, lastActivityAt: "")], rank: nil)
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
        precondition(API.asked < 700, "It asks less often once nobody seems to be there")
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

        // At 56 minutes a new command takes its place, unless it was taken at 52. Asleep, so nothing else ran.
        for (taken, stays) in [(nil, false), (10.0, false), (52.0, true)] as [(Double?, Bool)] {
            API.reset()
            var stop: Task<Bool, Never>?
            p = pairing { _, _ in stop?.cancel() }
            stop = Task { await p.watch() }
            _ = await stop!.value
            if let taken { API.clock = Date(timeIntervalSince1970: taken * 60); precondition(p.take() != nil) }
            API.clock = Date(timeIntervalSince1970: 56 * 60)
            stop = Task { await p.watch() }
            _ = await stop!.value
            precondition(p.command?.hasSuffix(stays ? "CODE1" : "CODE2") == true, "Taken at \(taken ?? 0)")
        }
        print("PASS old commands")

        // Copied early, left open, and run while the server still takes it.
        API.reset()
        p = pairing { t, p in
            if t == 10 { _ = p.take() }
            if t > 56 * 60 { precondition(p.command == nil && p.problem != nil) }
            if t > 57 * 60 { API.posted = ["1"] }
        }
        let justInTime = await p.watch()
        precondition(justInTime && API.clock.timeIntervalSince1970 < 60 * 60)
        print("PASS run in its last minutes")

        // Taken at 52 minutes, then again seconds before the hour: the tap brings a new one.
        API.reset()
        var closing: Task<Bool, Never>?
        p = pairing { _, _ in closing?.cancel() }
        closing = Task { await p.watch() }
        _ = await closing!.value
        API.clock = Date(timeIntervalSince1970: 52 * 60)
        precondition(p.take() != nil)
        API.clock = Date(timeIntervalSince1970: 60 * 60 - 5)
        precondition(p.command != nil && p.take() == nil)
        closing = Task { await p.watch() }
        _ = await closing!.value
        precondition(p.take()?.hasSuffix("CODE2") == true)
        print("PASS taken twice")

        // Posted just before the code gets old, and the answer that would have said so is lost.
        API.reset()
        p = pairing { t, p in
            if t >= 54 * 60 { API.computer["1"] = "Studio"; API.posted = ["1"] }
            API.offline = (54 * 60 ..< 58 * 60).contains(t)
            if t > 57 * 60, API.offline { precondition(p.command == nil && p.problem != nil, "Too old to offer, not given up on") }
        }
        let late = await p.watch()
        precondition(late && API.made.count == 1)
        print("PASS a lost answer")

        // Back after an hour without a connection: the old command is gone, a new one comes with the connection.
        API.reset()
        var asleep: Task<Bool, Never>?
        p = pairing { t, p in
            if t < 60 { asleep?.cancel() } else {
                precondition(p.command?.hasSuffix("CODE1") != true, "An expired command is never on offer")
                if t > 7220 { API.offline = false }
                if p.command != nil { asleep?.cancel() }
            }
        }
        asleep = Task { await p.watch() }
        _ = await asleep!.value
        API.clock = Date(timeIntervalSince1970: 7200)
        API.offline = true
        asleep = Task { await p.watch() }
        _ = await asleep!.value
        precondition(p.command?.hasSuffix("CODE2") == true && p.problem == nil)
        print("PASS back without a connection")

        // iOS closed the app after the copy, so it watches a new code while the first one posts.
        API.reset()
        p = pairing { t, _ in if t >= 30 { API.usageElsewhere = true } }
        let other = await p.watch()
        precondition(other && API.clock.timeIntervalSince1970 < 60)
        print("PASS an earlier command")

        // Connected, then left alone with the question open. It stops asking.
        API.reset()
        p = pairing { t, _ in if t >= 10 { API.computer["1"] = "Studio" } }
        let open = await p.watch()
        precondition(!open && p.computer == "Studio" && API.clock.timeIntervalSince1970 < 7300 && API.made.count == 1)
        print("PASS connected and left alone")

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
        precondition(!result && p.problem == API.refusal && p.command == nil)
        // No new command to be had, while one copied earlier does its work.
        API.reset()
        API.refusal = "Too many codes. Try again in an hour."
        p = pairing { t, _ in if t >= 30 { API.usageElsewhere = true } }
        result = await p.watch()
        precondition(result && API.made.isEmpty)
        // The connection comes back by itself.
        API.reset()
        API.offline = true
        p = pairing { t, _ in
            if t >= 30 { API.offline = false }
            if t >= 60 { API.posted = ["1"] }
        }
        result = await p.watch()
        precondition(result && API.made.count == 1)
        print("PASS offline and refused")
    }
}

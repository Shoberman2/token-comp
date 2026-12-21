// Run from the repo root.
// xcrun swiftc -j 1 ios/Burnt/Models.swift ios/Tests/WalletTests.swift -o /tmp/check-wallet && /tmp/check-wallet
import Foundation

typealias PeerRank = Int

@main
struct WalletTests {
    static func main() {
        func split(_ total: Int, _ models: [(String, Int)]) -> [String] {
            let rows = splitDay(total, models.map { UsageRow(name: $0.0, tokens: $0.1) })
            precondition(rows.reduce(0) { $0 + $1.tokens } == max(0, total), "The cards must add up to the day's total")
            precondition(rows.allSatisfy { $0.tokens > 0 }, "No empty cards")
            return rows.map { "\($0.name) \($0.tokens)" }
        }
        precondition(split(100, [("A", 80), ("B", 50)]) == ["A 80", "B 20"])
        precondition(split(100, [("A", 60), ("B", 30), ("C", 15), ("D", 10)]) == ["A 60", "B 30", "C 10"])
        precondition(split(100, [("B", 20), ("A", 50)]) == ["A 50", "B 20", "Other models 30"])
        precondition(split(100, [("A", 50), ("Other models", 20)]) == ["A 50", "Other models 50"])
        precondition(split(100, []) == ["All models 100"])
        precondition(split(100, [("A", 0)]) == ["All models 100"])
        precondition(split(0, [("A", 5)]).isEmpty)
        for _ in 0..<5_000 {
            _ = split(.random(in: 0...400), (0..<Int.random(in: 0...8)).map { ("m\($0)", .random(in: 0...150)) })
        }
        print("PASS wallet cards always add up to the synced total")
    }
}

import SwiftUI
import UIKit

/// The one thing to do first: paste a command on a computer. The command knows the account, so the
/// wallet fills by itself once that computer posts. The website's connect screen looks the same.
struct ConnectView: View {
    let pairing: Pairing
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var copied = false
    @State private var helping = false
    @State private var sending: Sending?

    private struct Sending: Identifiable {
        let id: String
    }

    private static let review = "in your terminal or confirm with your coding agent."

    var body: some View {
        VStack(spacing: 0) {
            Text(pairing.computer == nil ? "Connect Your Computer" : "Check Your Terminal")
                .font(.custom(Geist.name(.semibold), size: 40, relativeTo: .largeTitle))
                .tracking(-2)
                .foregroundStyle(Palette.bone)
                .lineLimit(typeSize.isAccessibilitySize ? 2 : 1)
                .minimumScaleFactor(0.5)
                .accessibilityAddTraits(.isHeader)
            lead
                .font(.geist(.body))
                .foregroundStyle(Palette.fog)
                .padding(.top, 10)
            ConnectWallet(lifted: pairing.computer != nil) { pocket }
                .padding(.top, 26)
            if pairing.computer == nil { details.padding(.top, 24) }
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: 436)
        .sheet(item: $sending) { command in
            ShareSheet(text: command.id)
                .presentationDetents([.medium, .large])
                .ignoresSafeArea()
        }
        .animation(reduceMotion ? nil : .smooth(duration: 0.4), value: pairing.computer)
        .sensoryFeedback(.success, trigger: copied) { _, now in now }
        .sensoryFeedback(.success, trigger: pairing.computer) { _, now in now != nil }
        .onChange(of: pairing.computer) { _, computer in
            guard let computer else { return }
            AccessibilityNotification.Announcement("\(computer) is connected. Nothing posts until you press Enter \(Self.review)").post()
        }
    }

    private var lead: Text {
        if let computer = pairing.computer {
            return Text("\(Text(computer).font(.geist(.body, .semibold)).foregroundStyle(Palette.bone)) is connected. Reading your logs can take a few minutes the first time.")
        }
        return Text("Paste this into your computer’s terminal and press Enter. Claude Code, Codex and other coding agents can run it too.")
    }

    // MARK: In the pocket

    @ViewBuilder private var pocket: some View {
        if pairing.computer != nil {
            Text("Nothing posts until you press \(Text("Enter").font(.geist(.title3, .bold))) \(Self.review)")
                .font(.geist(.title3, .medium))
            quietButton("Get a new command") { pairing.startOver() }
        } else if let problem = pairing.problem {
            Text(problem).font(.geist(.title3, .medium))
            Button { pairing.startOver() } label: { mainLabel("Get a new command") }
                .buttonStyle(WalletPressStyle(motion: !reduceMotion, scale: 0.98))
        } else {
            Group {
                if let command = pairing.command {
                    Text(command)
                        .font(.custom(Geist.monoName(.medium), size: 17, relativeTo: .body))
                        .tracking(-0.4)
                        .textSelection(.enabled)
                } else {
                    Text("Making your command…").font(.geist(.body)).foregroundStyle(ConnectWallet<EmptyView>.quiet)
                }
            }
            .frame(minHeight: 48)
            Button(action: copy) { mainLabel(copied ? "Copied" : "Copy command") }
                .buttonStyle(WalletPressStyle(motion: !reduceMotion, scale: 0.98))
                .disabled(pairing.command == nil)
            quietButton("Send to my computer") { sending = pairing.take().map(Sending.init) }
                .disabled(pairing.command == nil)
                .accessibilityHint("Opens the share sheet with the command")
        }
    }

    private func copy() {
        guard let command = pairing.take() else { return }
        UIPasteboard.general.string = command
        copied = true
        Task {
            try? await Task.sleep(for: .seconds(1.6))
            copied = false
        }
    }

    private func mainLabel(_ text: String) -> some View {
        Text(text)
            .font(.geist(.body, .semibold))
            .foregroundStyle(Color(hex: 0x101014))
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(.white, in: Capsule())
            .contentTransition(.opacity)
    }

    private func quietButton(_ text: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { quietLabel(text) }
    }

    private func quietLabel(_ text: String) -> some View {
        Text(text)
            .font(.geist(.callout, .semibold))
            .foregroundStyle(ConnectWallet<EmptyView>.quiet)
            .frame(maxWidth: .infinity, minHeight: 44)
            .contentShape(Rectangle())
    }

    // MARK: Below

    private var details: some View {
        VStack(spacing: 6) {
            Text("It reads 25 coding tools and sends daily token totals, models used and estimated costs. Never prompts, code, file names or project names.")
            Button {
                withAnimation(reduceMotion ? nil : .smooth(duration: 0.25)) { helping.toggle() }
            } label: {
                HStack(spacing: 8) {
                    Text("npx not found?").font(.geist(.callout, .semibold))
                    Image(systemName: helping ? "minus" : "plus").font(.system(size: 13, weight: .semibold))
                }
                .foregroundStyle(Palette.bone)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .accessibilityValue(helping ? "Open" : "Closed")
            if helping {
                Text("Install [Node.js](https://nodejs.org/en/download), open a new terminal and paste the command again.")
                    .tint(Palette.bone)
                    .transition(.opacity)
            }
        }
        .font(.geist(.callout))
        .foregroundStyle(Palette.fog)
    }
}

/// The system share sheet. ShareLink would keep the command from when it was drawn, which may have expired.
private struct ShareSheet: UIViewControllerRepresentable {
    let text: String
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [text], applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// The wallet while it is being filled: tools the command reads, one per color, with the next step in
/// its pocket. The cards come further out when the computer connects.
struct ConnectWallet<Content: View>: View {
    let lifted: Bool
    @ViewBuilder let content: Content
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .body) private var scaledLip: CGFloat = 42
    @State private var out = false

    static var quiet: Color { Color(hex: 0xB4B4BC) }
    /// The cards are only decoration, so at large text sizes the room goes to the command.
    private var lip: CGFloat { min(scaledLip, 50) }
    private let overlap: CGFloat = 28
    private let cards: [(name: String, tone: WalletTone)] =
        [("Grok Build", .grok), ("Gemini CLI", .gemini), ("Codex", .gpt), ("Claude Code", .claude)]

    var body: some View {
        VStack(spacing: -overlap) {
            VStack(spacing: -overlap) {
                ForEach(Array(cards.enumerated()), id: \.offset) { i, card in
                    let last = i == cards.count - 1
                    Text(card.name)
                        .font(.geist(.headline, .semibold))
                        .tracking(-0.6)
                        .foregroundStyle(card.tone.inkColor)
                        .padding(.horizontal, 20)
                        .frame(maxWidth: .infinity, minHeight: lip, alignment: .leading)
                        // The last card is longer than it shows, so the notch always has it behind.
                        .padding(.bottom, last ? overlap + 40 : overlap)
                        .background {
                            UnevenRoundedRectangle(topLeadingRadius: 24, topTrailingRadius: 24, style: .continuous)
                                .fill(card.tone.paperColor)
                                .shadow(color: .black.opacity(0.13), radius: 7, y: -4)
                        }
                        .padding(.bottom, last ? -40 : 0)
                        .offset(y: out ? (lifted ? -14 * (0.55 + 0.15 * Double(i)) : 0) : lip)
                        .animation(reduceMotion ? nil : .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.8).delay(Double(i) * 0.06), value: out)
                        .animation(reduceMotion ? nil : .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.7).delay(Double(i) * 0.05), value: lifted)
                }
            }
            .padding(.horizontal, 10)
            .accessibilityHidden(true)
            .dynamicTypeSize(...DynamicTypeSize.xLarge)

            VStack(spacing: 12) { content }
                .foregroundStyle(Color(hex: 0xFAFAFA))
                .padding(.horizontal, 18)
                .padding(.top, 40)
                .padding(.bottom, 14)
                .frame(maxWidth: .infinity)
                .background {
                    Pocket().fill(Color(light: 0x101014, dark: 0x222228))
                        .shadow(color: .black.opacity(0.24), radius: 9, y: -4)
                }
        }
        .onAppear { out = true }
    }

    /// Cut with a thumb notch at the top.
    private struct Pocket: Shape {
        func path(in r: CGRect) -> Path {
            Path(roundedRect: r, cornerRadius: 28, style: .continuous)
                .subtracting(Path(ellipseIn: CGRect(x: r.midX - 24, y: r.minY - 24, width: 48, height: 48)))
        }
    }
}

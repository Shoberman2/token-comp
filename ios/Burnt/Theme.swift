import SwiftUI
import UIKit

/// Adaptive palette — mirrors the web app's dark/light theme tokens.
enum Palette {
    static let ink = Color(light: 0xF6F6F7, dark: 0x09090B)
    static let ink2 = Color(light: 0xFFFFFF, dark: 0x0D0D10)
    static let panel = Color(light: 0xFFFFFF, dark: 0x131316)
    static let panel2 = Color(light: 0xEDEDF0, dark: 0x17171B)
    static let ash = Color(light: 0xE6E6EA, dark: 0x1C1C21)
    static let smoke = Color(light: 0xD5D5DB, dark: 0x2A2A31)
    static let fog = Color(light: 0x55555C, dark: 0x8B8B93)
    static let dim = Color(light: 0x8B8B93, dark: 0x5B5B61)
    static let bone = Color(light: 0x101014, dark: 0xFAFAFA)
    static let line = Color(light: 0x09090B, dark: 0xFFFFFF, lightAlpha: 0.12, darkAlpha: 0.10)
}

extension LinearGradient {
    /// Metallic treatment for big numbers — silver in dark mode, gunmetal in light.
    static let silver = LinearGradient(
        colors: [
            Color(light: 0x17171B, dark: 0xFFFFFF),
            Color(light: 0x3F3F47, dark: 0xC9C9D1),
            Color(light: 0x71717A, dark: 0x86868F),
        ],
        startPoint: .top, endPoint: .bottom
    )
}

extension Color {
    init(hex: UInt, alpha: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: alpha
        )
    }

    /// A color that resolves per the system appearance.
    init(light: UInt, dark: UInt, lightAlpha: Double = 1, darkAlpha: Double = 1) {
        self.init(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            let alpha = traits.userInterfaceStyle == .dark ? darkAlpha : lightAlpha
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: alpha
            )
        })
    }
}

/// Minimal ambient light background.
struct AuroraBackground: View {
    var body: some View {
        ZStack {
            Palette.ink
            RadialGradient(colors: [Color.white.opacity(0.06), .clear],
                           center: .top, startRadius: 0, endRadius: 460)
        }
        .ignoresSafeArea()
    }
}

/// Flat panel surface matching the web `.glass`.
struct GlassCard: ViewModifier {
    var radius: CGFloat = 20
    var stroke: Bool = false
    func body(content: Content) -> some View {
        content
            .background(Palette.panel)
            .overlay(
                RoundedRectangle(cornerRadius: radius, style: .continuous)
                    .strokeBorder(Palette.line, lineWidth: 1)
            )
            .overlay(
                stroke
                    ? RoundedRectangle(cornerRadius: radius, style: .continuous)
                        .strokeBorder(Color.white.opacity(0.06), lineWidth: 1)
                        .blur(radius: 0.5)
                    : nil
            )
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
    }
}

extension View {
    func glass(radius: CGFloat = 20, stroke: Bool = false) -> some View {
        modifier(GlassCard(radius: radius, stroke: stroke))
    }

    /// Fills text (or any shape) with the silver gradient.
    func silverFill() -> some View {
        self.overlay(LinearGradient.silver).mask(self)
    }
}

/// Geist, the same font as the website. The files are bundled in Fonts/ and listed under
/// UIAppFonts in Info.plist (SIL Open Font License, Fonts/OFL.txt).
enum Geist {
    static func name(_ weight: Font.Weight) -> String {
        switch weight {
        case .black, .heavy: return "Geist-Black"
        case .bold: return "Geist-Bold"
        case .semibold: return "Geist-SemiBold"
        case .medium: return "Geist-Medium"
        default: return "Geist-Regular"
        }
    }

    static func monoName(_ weight: Font.Weight) -> String {
        weight == .regular ? "GeistMono-Regular" : "GeistMono-Medium"
    }

    /// Point sizes of the system text styles at the default text size, so a style keeps its size
    /// and still grows with Dynamic Type.
    static func size(_ style: Font.TextStyle) -> CGFloat {
        switch style {
        case .largeTitle: return 34
        case .title: return 28
        case .title2: return 22
        case .title3: return 20
        case .headline, .body: return 17
        case .callout: return 16
        case .subheadline: return 15
        case .footnote: return 13
        case .caption: return 12
        case .caption2: return 11
        default: return 17
        }
    }

    static func uiFont(_ size: CGFloat, _ weight: Font.Weight) -> UIFont {
        UIFont(name: name(weight), size: size) ?? .systemFont(ofSize: size)
    }
}

extension Font {
    /// Headlines and big numbers.
    static func display(_ size: CGFloat, _ weight: Font.Weight = .bold) -> Font {
        geist(size, weight)
    }

    /// Fixed size, like `.system(size:weight:)`.
    static func geist(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .custom(Geist.name(weight), fixedSize: size)
    }

    /// A text style (`.subheadline`, `.caption`…) that follows Dynamic Type, like `.subheadline`.
    static func geist(_ style: Font.TextStyle, _ weight: Font.Weight = .regular) -> Font {
        .custom(Geist.name(weight), size: Geist.size(style), relativeTo: style)
    }

    /// Commands and code.
    static func geistMono(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .custom(Geist.monoName(weight), fixedSize: size)
    }
}

// MARK: - Daily wallet

/// The daily wallet's own surface: a white card in light, near-black in dark (approved wallet design).
enum WalletInk {
    static let paper = Color(light: 0xFFFFFF, dark: 0x0E0E10)
    static let ink = Color(light: 0x101014, dark: 0xF5F5F3)
    static let quiet = Color(light: 0x626269, dark: 0xB4B4B8)
    static let well = Color(light: 0xF1F1F3, dark: 0x242428)
    static let ground = Color(light: 0x0F1016, dark: 0x000000, lightAlpha: 0.13, darkAlpha: 0.32)
    static let ring = Color(hex: 0x6C6D72, alpha: 0.16)
    static let lift = Color(hex: 0x141418, alpha: 0.08)
}

/// One model card's paper, text and fold-art colors. The same in light and dark, like the design.
struct WalletTone: Hashable {
    let paper: UInt
    let ink: UInt
    let high: UInt
    let low: UInt
    let mid: UInt
    /// Which folded-paper construction the card draws (0 prism, 1 swirl, 2 twist, 3 fan).
    let shape: Int

    static let grok = WalletTone(paper: 0x242528, ink: 0xFAFAFA, high: 0xF5F5F5, low: 0x050607, mid: 0x747779, shape: 0)
    static let gemini = WalletTone(paper: 0xA7D5FF, ink: 0x0B2339, high: 0xEEFAFF, low: 0x065598, mid: 0x489DE6, shape: 1)
    static let gpt = WalletTone(paper: 0xA3E6CA, ink: 0x0B3028, high: 0xEDFFF3, low: 0x084F45, mid: 0x21AB83, shape: 2)
    static let claude = WalletTone(paper: 0xFF926D, ink: 0x33190F, high: 0xFFDFB0, low: 0x982A0D, mid: 0xF15724, shape: 3)
    /// "Other models" and anything unattributed.
    static let other = WalletTone(paper: 0xE6E2D9, ink: 0x26241F, high: 0xFCFBF8, low: 0x6B665B, mid: 0xB3AC9E, shape: 0)
    /// Models outside the four families, and a second model from a family already shown.
    static let extras = [
        WalletTone(paper: 0xCDBDFF, ink: 0x22124A, high: 0xF5F0FF, low: 0x4A2BA8, mid: 0x8E6CF2, shape: 3),
        WalletTone(paper: 0xFFD978, ink: 0x342604, high: 0xFFF6D6, low: 0x8C5A00, mid: 0xE5A01A, shape: 1),
        WalletTone(paper: 0xFFB3D4, ink: 0x3B0F26, high: 0xFFF0F7, low: 0xA1225D, mid: 0xEC5B9B, shape: 2),
    ]

    static func family(_ name: String) -> WalletTone? {
        let n = name.lowercased()
        if ["claude", "opus", "sonnet", "haiku", "fable"].contains(where: { n.contains($0) }) { return .claude }
        if n.contains("gpt") || n.contains("codex") || n.contains("openai") || n.hasPrefix("o3") || n.hasPrefix("o4") {
            return .gpt
        }
        if n.contains("gemini") { return .gemini }
        if n.contains("grok") { return .grok }
        return nil
    }

    var paperColor: Color { Color(hex: paper) }
    var inkColor: Color { Color(hex: ink) }
}

// MARK: - Glass controls

/// Glass belongs on controls. Content and exported pictures supply their own surfaces.
private struct ControlGlass<S: InsettableShape>: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var solid
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let shape: S
    let tint: Color?
    let interactive: Bool

    func body(content: Content) -> some View {
        if solid {
            content
                .background(tint ?? WalletInk.well, in: shape)
                .overlay { shape.strokeBorder(WalletInk.ring).allowsHitTesting(false) }
        } else if #available(iOS 26.0, macOS 26.0, *) {
            // Prominent actions need constant contrast when other content scrolls behind them.
            content
                .background(tint ?? .clear, in: shape)
                .glassEffect(.regular.tint(tint).interactive(interactive && !reduceMotion), in: shape)
        } else {
            content.background {
                shape.fill(.regularMaterial)
                    .shadow(color: WalletInk.ground, radius: 4, y: 2)
                    .overlay { shape.fill(tint ?? .clear) }
                    .overlay { shape.strokeBorder(.white.opacity(0.28)) }
                    .allowsHitTesting(false)
            }
        }
    }
}

extension View {
    func controlGlass<S: InsettableShape>(in shape: S, tint: Color? = nil, interactive: Bool = true) -> some View {
        modifier(ControlGlass(shape: shape, tint: tint, interactive: interactive))
    }
}

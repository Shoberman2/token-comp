import SwiftUI

/// Logos for AI coding tools and for the companies behind models, matching the website
/// (web/lib/tools.ts and web/lib/model-logos.ts): Claude models show Anthropic's mark, GPT models
/// show OpenAI's. Monochrome marks from LobeHub Icons (github.com/lobehub/lobe-icons, MIT). Each
/// mark belongs to its owner.
///
/// A logo shows only once its owner has given written permission (OpenAI's and Anthropic's brand
/// rules, and App Review 5.2.1, require it); until then LogoTile shows the name's first letter.
/// The artwork lives in ios/LogoArt, outside the app bundle. To show one: move its imageset into
/// Assets.xcassets/Logos and add its asset name ("tool-claude-code", "maker-openai") to `approved`.
/// Keep this list in step with web/lib/logo-permission.ts.
enum Logos {
    private static let approved: Set<String> = []

    private static let makerRules: [(pattern: String, maker: String)] = [
        ("claude|opus|sonnet|haiku|fable|anthropic", "anthropic"),
        ("gpt|chatgpt|openai|codex|\\bo[1-9](?:-|\\b)", "openai"),
        ("gemini|gemma|google", "google"),
        ("grok|xai", "xai"),
        ("deepseek", "deepseek"),
        ("qwen|qwq", "qwen"),
        ("kimi|moonshot", "moonshot"),
        ("llama|\\bmeta\\b", "meta"),
        ("mistral|codestral|devstral|magistral", "mistral"),
        ("glm|zhipu", "zhipu"),
        ("minimax", "minimax"),
    ]

    private static let toolSlugs: [String: String] = [
        "claude code": "claude-code",
        "codex": "codex",
        "gemini cli": "gemini-cli",
        "github copilot": "github-copilot",
        "grok build": "grok-build",
        "opencode": "opencode",
        "amp": "amp",
        "cline": "cline",
        "roo code": "roo-code",
        "kilo code": "kilo-code",
        "qwen code": "qwen-code",
        "kimi cli": "kimi-cli",
        "openclaw": "openclaw",
        "pi": "pi",
        "goose": "goose",
        "kiro": "kiro",
        "antigravity": "antigravity",
        "codebuddy": "codebuddy",
        "devin cli": "devin-cli",
        "junie": "junie",
        "qoder": "qoder",
    ]

    /// The maker's logo for a model name ("Claude Opus 5.5"), or nil when we have none or it isn't
    /// approved yet.
    static func model(_ name: String) -> String? {
        for rule in makerRules where name.range(of: rule.pattern, options: [.regularExpression, .caseInsensitive]) != nil {
            let asset = "maker-\(rule.maker)"
            return approved.contains(asset) ? asset : nil
        }
        return nil
    }

    /// A tool's logo by its name ("Claude Code"), or nil when we have none or it isn't approved yet.
    static func tool(_ name: String) -> String? {
        toolSlugs[name.trimmingCharacters(in: .whitespaces).lowercased()]
            .map { "tool-\($0)" }
            .flatMap { approved.contains($0) ? $0 : nil }
    }
}

/// A logo in a small rounded tile, like the website's. Shows the name's first letter when there's
/// no logo. Decorative: the name is always shown next to it.
struct LogoTile: View {
    let asset: String?
    let name: String
    var size: CGFloat = 30

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.27, style: .continuous).fill(Palette.panel2)
            if let asset {
                Image(asset)
                    .renderingMode(.template)
                    .resizable()
                    .scaledToFit()
                    .frame(width: size * 0.56, height: size * 0.56)
                    .foregroundStyle(Palette.bone)
            } else {
                Text(String(name.trimmingCharacters(in: .whitespaces).prefix(1)).uppercased())
                    .font(.geist(size * 0.44, .bold))
                    .foregroundStyle(Palette.bone)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

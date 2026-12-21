import Combine
import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        ZStack {
            if model.isAuthenticated {
                SignedInApp()
            } else {
                // The account screen is the entire signed-out app, including during restoration.
                ZStack {
                    AuroraBackground()
                    AccountView()
                }
                .environment(\.colorScheme, UserDefaults.standard.object(forKey: "burnt.appearance") == nil ? .light : scheme)
            }
        }
        .task { await model.loadAccount() }
        .onReceive(NotificationCenter.default.publisher(for: SessionStore.didClear).receive(on: DispatchQueue.main)) { _ in
            model.sessionDidEnd()
        }
    }
}

/// Removing this subtree also discards tabs, presented sheets and pending share previews.
private struct SignedInApp: View {
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Namespace private var tabSelection
    @State private var tab: Tab = .usage
    @State private var showPost = false
    @State private var shareBurn: Burn?

    enum Tab { case usage, feed, ranks, profile }

    init() {
        // Debug affordance for screenshots/QA: BURNT_TAB=feed, BURNT_PRESENT=post|share
        let env = ProcessInfo.processInfo.environment
        if env["BURNT_TAB"] == "usage" { _tab = State(initialValue: .usage) }
        if env["BURNT_TAB"] == "feed" { _tab = State(initialValue: .feed) }
        if env["BURNT_TAB"] == "ranks" { _tab = State(initialValue: .ranks) }
        if env["BURNT_TAB"] == "profile" { _tab = State(initialValue: .profile) }
        if env["BURNT_PRESENT"] == "post" { _showPost = State(initialValue: true) }
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            AuroraBackground()

            VStack(spacing: 0) {
                // No brand bar: each screen starts with its own title. A blur behind the status
                // bar keeps the time readable over scrolled content.
                Color.clear
                    .frame(height: 0)
                    .background(.ultraThinMaterial.opacity(0.6), ignoresSafeAreaEdges: .top)

                Group {
                    switch tab {
                    case .usage: UsageView()
                    case .feed: FeedView()
                    case .ranks: LeaderboardView()
                    case .profile: AccountView()
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }

            tabBar
        }
        .fullScreenCover(isPresented: $showPost) {
            PostView { burn in
                showPost = false
                Task {
                    tab = .feed
                    await model.refreshAll()
                    try? await Task.sleep(nanoseconds: 350_000_000)
                    shareBurn = burn
                }
            }
        }
        .sheet(item: $shareBurn) { burn in
            SharePreviewSheet(burn: burn)
        }
        .task {
            await model.loadProduct()
            #if DEBUG
            if ProcessInfo.processInfo.environment["BURNT_PRESENT"] == "share" {
                shareBurn = model.feed.first
            }
            #endif
        }
    }

    private var tabBar: some View {
        HStack(spacing: 0) {
            tabButton(.usage, system: "chart.bar.fill", label: "Usage")
            tabButton(.feed, system: "square.grid.2x2.fill", label: "Feed")
            Button {
                showPost = true
            } label: {
                // Sits inside the bar, centered with the tabs.
                Image(systemName: "plus")
                    .font(.system(size: 22, weight: .bold))
                    .foregroundStyle(Palette.ink)
                    .frame(width: 50, height: 50)
                    .background(Palette.bone, in: Circle())
            }
            .padding(.horizontal, 6)
            .accessibilityLabel("Post")
            tabButton(.ranks, system: "trophy.fill", label: "Ranks")
            tabButton(.profile, system: "person.crop.circle.fill", label: "Profile")
        }
        .padding(6)
        .animation(reduceMotion ? nil : .snappy(duration: 0.3), value: tab)
        .controlGlass(in: Capsule(), interactive: false)
        .frame(maxWidth: 460)
        .padding(.horizontal, 16)
        .padding(.bottom, 6)
    }

    private func tabButton(_ target: Tab, system: String, label: String) -> some View {
        Button {
            tab = target
        } label: {
            VStack(spacing: 3) {
                Image(systemName: system).font(.system(size: 20)).frame(height: 24)
                Text(label).font(.geist(11, .semibold))
            }
            .foregroundStyle(tab == target ? Palette.bone : Palette.fog)
            .frame(maxWidth: .infinity, minHeight: 58)
            .background {
                if tab == target {
                    Capsule().fill(Palette.bone.opacity(0.1))
                        .matchedGeometryEffect(id: "selectedTab", in: tabSelection)
                }
            }
            .contentShape(Capsule())
        }
        .accessibilityAddTraits(tab == target ? .isSelected : [])
    }
}

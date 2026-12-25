import SwiftUI

// Finding, following and nudging people, the same as on the website.

extension AppModel {
    /// The owner's invite link (the same /join link as the web Invite pop-up), else their public
    /// profile. Always the public site: a friend signs up there, then connects a computer there.
    var inviteURL: URL {
        if let code = profile?.joinCode, !code.isEmpty {
            return AppConfig.websiteURL.appending(path: "join/\(code)")
        }
        if let handle = profile?.handle, !handle.isEmpty {
            return AppConfig.websiteURL.appending(path: "u/\(handle)")
        }
        return AppConfig.websiteURL
    }
}

/// Follow or unfollow someone. Changes at once and goes back, saying why, if the server refuses.
struct FollowButton: View {
    let handle: String
    /// What the server last said. The model's own changes since then win.
    var initial = false
    var onChange: () async -> Void = {}
    let onError: (String?) -> Void

    @Environment(AppModel.self) private var model
    @State private var busy = false

    private var following: Bool { model.followChanges[handle] ?? initial }

    var body: some View {
        Button {
            Task { await toggle() }
        } label: {
            // Both words hold the space, so the button never changes size.
            ZStack {
                Text("Following").opacity(following ? 1 : 0)
                Text("Follow").opacity(following ? 0 : 1)
            }
            .font(.geist(.subheadline, .semibold))
            .foregroundStyle(following ? Palette.bone : Palette.ink)
            .padding(.horizontal, 18)
            .frame(minHeight: 44)
            .background(following ? Palette.ash : Palette.bone, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(busy)
        .sensoryFeedback(.selection, trigger: following)
        .accessibilityLabel(following ? "Unfollow @\(handle)" : "Follow @\(handle)")
    }

    private func toggle() async {
        busy = true
        defer { busy = false }
        onError(nil)
        do {
            try await model.setFollow(handle: handle, on: !following)
            await onChange()
        } catch {
            onError(error.localizedDescription)
        }
    }
}

/// People to follow, sliding across the top of the feed.
struct PeopleRail: View {
    let people: [Suggestion]
    let onProfile: (String) -> Void
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("People to follow").font(.geist(.callout, .semibold)).foregroundStyle(Palette.bone)
                .accessibilityAddTraits(.isHeader)
            ScrollView(.horizontal) {
                HStack(spacing: 12) {
                    ForEach(people) { person in
                        PersonTile(person: person, onProfile: onProfile) { error = $0 }
                    }
                }
                .padding(.horizontal, 16)
            }
            .scrollIndicators(.hidden)
            // Tiles slide to the edge of the screen, past the feed's side padding.
            .padding(.horizontal, -16)
            if let error { Text(error).font(.geist(.subheadline)).foregroundStyle(Palette.fog) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct PersonTile: View {
    let person: Suggestion
    let onProfile: (String) -> Void
    let onError: (String?) -> Void

    var body: some View {
        VStack(spacing: 10) {
            Button { onProfile(person.handle) } label: {
                VStack(spacing: 8) {
                    AvatarView(name: person.displayName, source: person.avatarUrl, size: 48)
                    VStack(spacing: 1) {
                        Text(person.displayName).font(.geist(.subheadline, .semibold)).foregroundStyle(Palette.bone)
                        Text(person.posts > 0 ? "\(compact(person.totalTokens)) burned" : "@\(person.handle)")
                            .font(.geist(.footnote)).foregroundStyle(Palette.fog)
                    }
                    .lineLimit(1)
                }
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("Opens the profile")
            FollowButton(handle: person.handle, onError: onError)
        }
        .padding(14)
        .frame(width: 160)
        .glass(stroke: true)
    }
}

/// Friends who nudged you today, and what to do about it.
struct NudgeNote: View {
    let nudges: [Nudge]

    var body: some View {
        if let first = nudges.first {
            let more = nudges.count - 1
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Image(systemName: "flame.fill").font(.system(size: 14)).foregroundStyle(Palette.fog)
                Text(more == 0
                    ? "\(first.displayName) nudged you to sync today."
                    : "\(first.displayName) and \(more) other\(more == 1 ? "" : "s") nudged you to sync today.")
                    .font(.geist(.callout, .semibold)).foregroundStyle(Palette.bone)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .padding(16)
            .glass(stroke: true)
            .accessibilityElement(children: .combine)
        }
    }
}

/// Follow, then nudge a friend who hasn't synced today. One nudge a friend a day.
struct ConnectBar: View {
    let profile: UserProfile
    let isFollowing: Bool
    let onFollowChange: () async -> Void
    @Environment(AppModel.self) private var model
    @State private var nudge: NudgeState = .ready
    @State private var error: String?

    private enum NudgeState { case ready, sending, sent }
    private var following: Bool { model.followChanges[profile.handle] ?? isFollowing }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                FollowButton(handle: profile.handle, initial: isFollowing, onChange: onFollowChange) { error = $0 }
                if following && !profile.postedToday {
                    Button { Task { await send() } } label: {
                        Text(nudge == .sent ? "Nudged" : "Nudge")
                            .font(.geist(.subheadline, .semibold))
                            .foregroundStyle(Palette.bone)
                            .padding(.horizontal, 18)
                            .frame(minHeight: 44)
                            .background(Palette.ash, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .disabled(nudge != .ready)
                    .sensoryFeedback(.success, trigger: nudge) { _, now in now == .sent }
                    .accessibilityHint("Asks them to sync today")
                }
            }
            if let error { Text(error).font(.geist(.subheadline)).foregroundStyle(Palette.fog) }
        }
    }

    private func send() async {
        nudge = .sending
        error = nil
        do {
            try await API.nudge(handle: profile.handle)
            nudge = .sent
        } catch {
            nudge = .ready
            self.error = error.localizedDescription
        }
    }
}

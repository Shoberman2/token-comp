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
    var onChange: () async -> Void = {}
    let onError: (String?) -> Void

    @Environment(AppModel.self) private var model

    private var following: Bool { model.follows[handle] ?? false }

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
        .disabled(model.followsPending.contains(handle))
        .sensoryFeedback(.selection, trigger: following)
        .accessibilityLabel(following ? "Unfollow @\(handle)" : "Follow @\(handle)")
    }

    private func toggle() async {
        onError(nil)
        do {
            if try await model.setFollow(handle: handle, on: !following) { await onChange() }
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

/// Friends who nudged you today.
struct NudgeNote: View {
    let nudges: [Nudge]

    var body: some View {
        if !nudges.isEmpty {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Image(systemName: "flame.fill").font(.system(size: 14)).foregroundStyle(Palette.fog)
                Text("\(nudges.map(\.displayName).formatted(.list(type: .and))) nudged you to sync today.")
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
    let onFollowChange: () async -> Void
    @Environment(AppModel.self) private var model
    @State private var nudging = false
    @State private var error: String?

    private var nudged: Bool { model.nudgedToday(profile.handle) }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                FollowButton(handle: profile.handle, onChange: onFollowChange) { error = $0 }
                if model.follows[profile.handle] == true && !profile.postedToday {
                    Button { Task { await send() } } label: {
                        Text(nudged ? "Nudged today" : "Nudge")
                            .font(.geist(.subheadline, .semibold))
                            .foregroundStyle(Palette.bone)
                            .padding(.horizontal, 18)
                            .frame(minHeight: 44)
                            .background(Palette.ash, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    // The server only takes a nudge once the follow is saved.
                    .disabled(nudging || nudged || model.followsPending.contains(profile.handle))
                    .sensoryFeedback(.success, trigger: nudged) { _, now in now }
                    .accessibilityHint("Asks them to sync today")
                }
            }
            if let error { Text(error).font(.geist(.subheadline)).foregroundStyle(Palette.fog) }
        }
    }

    private func send() async {
        nudging = true
        error = nil
        defer { nudging = false }
        do {
            try await model.nudge(handle: profile.handle)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// Your follower and following counts, which open the list of those people.
struct FriendsButton: View {
    let profile: UserProfile
    @Environment(AppModel.self) private var model
    @State private var showing = false

    var body: some View {
        let followers = count(model.friends?.followers, else: profile.followers)
        let following = count(model.friends?.following, else: profile.following)
        Button { showing = true } label: {
            Text("\(followers) follower\(followers == 1 ? "" : "s") · \(following) following")
                .font(.geist(.callout, .semibold)).foregroundStyle(Palette.bone)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows your friends")
        .sheet(isPresented: $showing) { FriendsSheet() }
    }

    /// The list is newer than the profile, but holds at most 200 people.
    private func count(_ list: [Friend]?, else total: Int) -> Int {
        guard let list else { return total }
        return list.count < 200 ? list.count : max(list.count, total)
    }
}

private struct FriendsSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var selected: ProfileSelection?
    @State private var retrying = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 28) {
                    if model.friendsFailed {
                        VStack(alignment: .leading, spacing: 12) {
                            Text("Couldn’t load your friends.").foregroundStyle(Palette.fog)
                            Button { Task { await retry() } } label: {
                                Text(retrying ? "Loading…" : "Try again").primaryButton(enabled: !retrying)
                            }
                            .disabled(retrying)
                        }
                    }
                    if let friends = model.friends {
                        people("Following", friends.following, empty: "You don’t follow anyone yet.")
                        people("Followers", friends.followers, empty: "Nobody follows you yet.")
                    } else if !model.friendsFailed {
                        ProgressView().tint(Palette.bone).frame(maxWidth: .infinity)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(16)
            }
            .background(Palette.ink)
            .navigationTitle("Your Friends")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
            .refreshable { await model.loadFriends() }
            .task { await model.loadFriends() }
        }
        .tint(Palette.bone)
        .sheet(item: $selected) { PublicProfileSheet(handle: $0.handle) }
    }

    private func retry() async {
        retrying = true
        defer { retrying = false }
        await model.loadFriends()
    }

    private func people(_ title: String, _ list: [Friend], empty: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.display(20, .bold)).foregroundStyle(Palette.bone)
                .accessibilityAddTraits(.isHeader)
            if list.isEmpty { Text(empty).font(.geist(.callout)).foregroundStyle(Palette.fog) }
            ForEach(list) { person in
                Button { selected = ProfileSelection(handle: person.handle) } label: {
                    HStack(spacing: 12) {
                        AvatarView(name: person.displayName, source: person.avatarUrl, size: 44)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(person.displayName).font(.geist(.callout, .semibold)).foregroundStyle(Palette.bone)
                            Text("@\(person.handle)").font(.geist(.subheadline)).foregroundStyle(Palette.fog)
                        }
                        .lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .frame(minHeight: 56)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Opens the profile")
            }
        }
    }
}

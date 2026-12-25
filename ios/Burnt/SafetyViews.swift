import SwiftUI

struct SafetyMenu: View {
    let burnId: String?
    let userId: String
    let handle: String
    var onBlock: () -> Void = {}
    var onReport: () async -> Void = {}

    @Environment(AppModel.self) private var model
    @State private var reporting = false
    @State private var reportSent = false
    @State private var confirmingBlock = false
    @State private var busy = false
    @State private var error: String?
    @State private var showingError = false
    @State private var needsSignIn = false

    private var reportTitle: String { burnId == nil ? "Report profile" : "Report post" }

    var body: some View {
        Menu {
            Button(reportTitle) {
                if model.isAuthenticated { reporting = true }
                else { needsSignIn = true }
            }
            Button("Block @\(handle)", role: .destructive) {
                if model.isAuthenticated { confirmingBlock = true }
                else { needsSignIn = true }
            }
        } label: {
            Group {
                if busy {
                    ProgressView().tint(Palette.bone)
                } else {
                    Image(systemName: "ellipsis").font(.body.weight(.semibold))
                }
            }
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
            .foregroundStyle(Palette.bone)
        }
        .accessibilityLabel(burnId == nil ? "Profile actions" : "Post actions")
        .disabled(busy)
        .sheet(isPresented: $reporting, onDismiss: {
            guard reportSent else { return }
            reportSent = false
            Task {
                await model.refreshModeratedContent()
                await onReport()
            }
        }) {
            ReportSheet(title: reportTitle, burnId: burnId, userId: userId, sent: $reportSent)
        }
        .confirmationDialog("Block @\(handle)?", isPresented: $confirmingBlock, titleVisibility: .visible) {
            Button("Block", role: .destructive) { Task { await block() } }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("You’ll stop seeing their profile and posts. You can unblock them in your profile settings.")
        }
        .alert("Sign In", isPresented: $needsSignIn) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Sign in from the Profile tab to report or block someone.")
        }
        .alert("Couldn’t block this person", isPresented: $showingError) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(error ?? "Try again.")
        }
    }

    private func block() async {
        busy = true
        defer { busy = false }
        do {
            try await model.block(userId: userId, handle: handle)
            onBlock()
            await model.refreshModeratedContent()
        } catch {
            self.error = error.localizedDescription
            showingError = true
        }
    }
}

private struct ReportSheet: View {
    let title: String
    let burnId: String?
    let userId: String

    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var reason = ""
    @State private var busy = false
    @Binding var sent: Bool
    @State private var error: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if sent {
                        Text("Report sent.").foregroundStyle(Palette.bone)
                        Button("Done") { dismiss() }
                            .primaryButton()
                    } else {
                        Text("What happened?").foregroundStyle(Palette.fog)
                        TextField("Reason", text: $reason, axis: .vertical)
                            .lineLimit(3...6)
                            .padding(12)
                            .foregroundStyle(Palette.bone)
                            .background(Palette.panel, in: RoundedRectangle(cornerRadius: 12))
                        if let error { Text(error).foregroundStyle(Palette.fog) }
                        Link("Get help from Support", destination: AppConfig.websiteURL.appending(path: "support"))
                            .frame(minHeight: 44)
                            .foregroundStyle(Palette.bone)
                            .underline()
                        Button(busy ? "Sending report…" : "Send report") { Task { await send() } }
                            .primaryButton(enabled: canSend)
                            .disabled(!canSend)
                    }
                }
                .padding(20)
            }
            .background(Palette.ink)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !sent {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { dismiss() }.disabled(busy)
                    }
                }
            }
        }
        .tint(Palette.bone)
        .interactiveDismissDisabled(busy)
    }

    private var canSend: Bool {
        !busy && !reason.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && reason.utf16.count <= 500
    }

    private func send() async {
        busy = true
        error = nil
        defer { busy = false }
        do {
            try await API.report(burnId: burnId, userId: userId, reason: reason)
            sent = true
            model.moderationNotice = "Report sent."
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct ProfileSelection: Identifiable {
    let handle: String
    var id: String { handle }
}

struct PublicProfileSheet: View {
    let handle: String

    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var profile: UserProfile?
    @State private var following = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let profile {
                        HStack(spacing: 12) {
                            AvatarView(name: profile.displayName, source: profile.avatarUrl, size: 60)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(profile.displayName).font(.display(24, .bold)).foregroundStyle(Palette.bone)
                                Text("@\(profile.handle)").foregroundStyle(Palette.fog)
                            }
                            Spacer()
                            if let id = profile.id, id != model.profile?.id {
                                SafetyMenu(burnId: nil, userId: id, handle: profile.handle, onBlock: { dismiss() })
                            }
                        }
                        if let bio = profile.bio, !bio.isEmpty {
                            Text(bio).foregroundStyle(Palette.fog)
                        }
                        Text("\(profile.followers) follower\(profile.followers == 1 ? "" : "s") · \(profile.following) following")
                            .font(.geist(.callout)).foregroundStyle(Palette.fog)
                        if let id = profile.id, id != model.profile?.id {
                            ConnectBar(profile: profile, isFollowing: following) { await load() }
                        }
                        ForEach(profile.burns) { burn in
                            BurnCardView(burn: burn, onBlock: { dismiss() }, onReport: { await load() })
                        }
                    } else if let error {
                        Text(error).foregroundStyle(Palette.fog)
                    } else {
                        ProgressView().tint(Palette.bone)
                    }
                }
                .padding(16)
            }
            .background(Palette.ink)
            .navigationTitle("Profile")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
            }
            .task { await load() }
        }
        .tint(Palette.bone)
    }

    private func load() async {
        do {
            let person = try await model.person(handle: handle)
            following = person.isFollowing
            profile = person.profile
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct AccountDeletion: View {
    @Environment(AppModel.self) private var model
    @State private var confirming = false
    @State private var deleting = false
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button(deleting ? "Deleting account…" : "Delete account", role: .destructive) { confirming = true }
                .frame(minHeight: 44)
                .disabled(model.authBusy || deleting)
            if let error { Text(error).foregroundStyle(Palette.fog) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .confirmationDialog("Delete your account?", isPresented: $confirming, titleVisibility: .visible) {
            Button("Delete permanently", role: .destructive) { Task { await remove() } }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("This permanently deletes your profile, posts, and uploads. You can’t undo it.")
        }
    }

    private func remove() async {
        deleting = true
        error = nil
        defer { deleting = false }
        do {
            try await model.deleteAccount()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct BlockedPeopleView: View {
    @Environment(AppModel.self) private var model
    @State private var people: [BlockedPerson]?
    @State private var loadError: String?
    @State private var changeError: String?
    @State private var pending: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Blocked People").font(.display(20, .bold)).foregroundStyle(Palette.bone)
            if let loadError {
                Text(loadError).foregroundStyle(Palette.fog)
                Button("Try again") { Task { await load() } }
                    .frame(minHeight: 44).foregroundStyle(Palette.bone)
            } else if let people {
                if people.isEmpty {
                    Text("You haven’t blocked anyone.").foregroundStyle(Palette.fog)
                }
                ForEach(people) { person in
                    HStack {
                        VStack(alignment: .leading) {
                            Text(person.displayName).foregroundStyle(Palette.bone)
                            Text("@\(person.handle)").foregroundStyle(Palette.fog)
                        }
                        Spacer()
                        Button(pending == person.id ? "Unblocking…" : "Unblock") {
                            Task { await unblock(person) }
                        }
                        .frame(minHeight: 44)
                        .foregroundStyle(Palette.bone)
                        .disabled(pending != nil)
                    }
                }
            } else {
                ProgressView().tint(Palette.bone).accessibilityLabel("Loading blocked people")
            }
            if let changeError { Text(changeError).foregroundStyle(Palette.fog) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .task { await load() }
    }

    private func load() async {
        loadError = nil
        do {
            people = try await API.blockedPeople()
        } catch {
            loadError = error.localizedDescription
        }
    }

    private func unblock(_ person: BlockedPerson) async {
        pending = person.id
        changeError = nil
        defer { pending = nil }
        do {
            try await API.setBlock(userId: person.id, blocked: false)
            people?.removeAll { $0.id == person.id }
            model.moderationNotice = nil
            await model.refreshModeratedContent()
        } catch {
            changeError = error.localizedDescription
        }
    }
}

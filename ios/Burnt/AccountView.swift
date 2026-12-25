import AuthenticationServices
import PhotosUI
import SwiftUI

struct AccountView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        if !model.hasStoredSession && model.profile == nil {
            GeometryReader { viewport in
                ScrollView {
                    VStack(spacing: 0) {
                        AuthView()
                        Spacer(minLength: 12)
                        policies.foregroundStyle(Palette.fog)
                    }
                    .padding(.vertical, 16)
                    .frame(maxWidth: 380, minHeight: viewport.size.height)
                    .padding(.horizontal, 24)
                    .frame(maxWidth: .infinity)
                }
            }
        } else {
            account
        }
    }

    private var account: some View {
        ScrollView {
            Group {
                if model.loadingAccount && model.hasStoredSession {
                    VStack(spacing: 12) {
                        ProgressView("Checking your account…").tint(Palette.bone)
                        if !model.isAuthenticated {
                            Button("Sign out") { model.signOut() }.frame(minHeight: 44)
                        }
                    }
                    .padding(.top, 80)
                } else if let profile = model.profile {
                    AccountEditor(profile: profile)
                } else if model.hasStoredSession {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Couldn’t Load Your Account")
                            .font(.display(24, .bold)).foregroundStyle(Palette.bone)
                        Text(model.loadError ?? "Check your connection and try again.")
                            .font(.geist(.callout)).foregroundStyle(Palette.fog)
                        Button { Task { await model.loadAccount() } } label: {
                            Text("Try again").primaryButton()
                        }
                        Button("Sign out and return to sign in") { model.signOut() }
                            .frame(minHeight: 44)
                    }
                    .padding(16).glass(radius: 20)
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, model.isAuthenticated ? 16 : 24)
            .padding(.top, 8)

            policies
                .foregroundStyle(Palette.bone)
                .frame(maxWidth: .infinity, alignment: model.isAuthenticated ? .leading : .center)
                .padding(.horizontal, 16)
                .padding(.top, 12)
                .padding(.bottom, model.isAuthenticated ? 130 : 20)
        }
    }

    private var policies: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 24) { policyLinks }
            VStack(alignment: .leading) { policyLinks }
        }
    }

    @ViewBuilder private var policyLinks: some View {
        Link("Privacy", destination: AppConfig.websiteURL.appending(path: "privacy")).frame(minHeight: 44)
        Link("Terms", destination: AppConfig.websiteURL.appending(path: "terms")).frame(minHeight: 44)
        Link("Support", destination: AppConfig.websiteURL.appending(path: "support")).frame(minHeight: 44)
    }
}

private struct AuthView: View {
    @Environment(AppModel.self) private var model
    @State private var signingUp = false
    @State private var email = ""
    @State private var password = ""
    @State private var handle = ""
    @State private var displayName = ""
    @State private var company = ""
    @State private var error: String?
    @State private var appleNonce = ""
    @FocusState private var focusedField: Field?
    private enum Field { case email, password, handle, name, company }
    private struct AppleButtonID: Hashable {
        let signingUp: Bool
        let scheme: ColorScheme
    }
    @Environment(\.colorScheme) private var colorScheme

    private let signUpAgreement = try? AttributedString(
        markdown: "By creating an account you agree to the [Terms](\(AppConfig.websiteURL.appending(path: "terms"))) and [Privacy Policy](\(AppConfig.websiteURL.appending(path: "privacy")))"
    )

    private var canSubmit: Bool {
        !email.trimmingCharacters(in: .whitespaces).isEmpty
            && password.count >= 6
            && (!signingUp || handle.count >= 3)
            && !model.authBusy
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            ViewThatFits(in: .horizontal) {
                HStack {
                    wordmark
                    Spacer(minLength: 12)
                    switchMode
                }
                VStack(alignment: .leading, spacing: 12) {
                    wordmark
                    switchMode
                }
            }

            Text(signingUp ? "Create Account" : "Sign In")
                .font(.geist(.largeTitle, .bold))
                .tracking(-1.3)
                .foregroundStyle(Palette.bone)
                .accessibilityAddTraits(.isHeader)
                .padding(.top, 8)

            if let notice = model.authNotice { message(notice) }

            VStack(spacing: 10) {
                SignInWithAppleButton(signingUp ? .signUp : .signIn) { request in
                    appleNonce = AppleNonce.random()
                    request.requestedScopes = [.fullName, .email]
                    request.nonce = AppleNonce.sha256(appleNonce)
                } onCompletion: { result in
                    Task { await finishApple(result) }
                }
                .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
                // The native button can retain its initial title and appearance across mode changes.
                .id(AppleButtonID(signingUp: signingUp, scheme: colorScheme))
                .frame(height: 54)
                .clipShape(Capsule())
                .disabled(model.authBusy)

                Button { Task { await continueWithGitHub() } } label: {
                    Text("Continue with GitHub")
                        .font(.geist(.body, .semibold))
                        .foregroundStyle(Palette.bone)
                        .frame(maxWidth: .infinity, minHeight: 54)
                        .controlGlass(in: Capsule())
                        .contentShape(Capsule())
                }
                .disabled(model.authBusy)
            }

            VStack(spacing: 14) {
                field("Email", .email) {
                    TextField("Email", text: $email, prompt: Text(verbatim: "name@example.com").foregroundColor(Palette.fog))
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .keyboardType(.emailAddress)
                        .textContentType(.emailAddress)
                }
                field("Password", .password) {
                    SecureField("Password", text: $password, prompt: Text("At least 6 characters").foregroundColor(Palette.fog))
                        .textContentType(signingUp ? .newPassword : .password)
                        .accessibilityHint("At least 6 characters")
                }

                if signingUp {
                    field("Handle", .handle) {
                        HStack(spacing: 2) {
                            if focusedField == .handle || !handle.isEmpty { Text("@").foregroundStyle(Palette.fog) }
                            TextField("Handle", text: $handle, prompt: Text("3–24 characters").foregroundColor(Palette.fog))
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .accessibilityHint("3 to 24 characters")
                                .onChange(of: handle) { _, value in
                                    handle = value.lowercased()
                                        .filter { $0.isLetter || $0.isNumber || $0 == "_" }
                                        .prefix(24).description
                                }
                        }
                    }
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .top, spacing: 12) { optionalFields }
                        VStack(spacing: 14) { optionalFields }
                    }
                }
            }

            if let error { message(error) }

            if signingUp, let signUpAgreement {
                Text(signUpAgreement).font(.geist(.callout)).foregroundStyle(Palette.fog).tint(Palette.bone)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }

            VStack(spacing: 8) {
                Button {
                    focusedField = nil
                    Task { await submit() }
                } label: {
                    HStack(spacing: 8) {
                        if model.authBusy { ProgressView().tint(Palette.fog) }
                        Text(signingUp ? "Create account" : "Sign in")
                    }
                    .font(.geist(.body, .semibold))
                    .foregroundStyle(canSubmit ? Palette.ink : Palette.fog)
                    .padding(.vertical, 12)
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .controlGlass(in: Capsule(), tint: canSubmit ? Palette.bone : Palette.ash, interactive: canSubmit)
                }
                .disabled(!canSubmit)

                Link("Reset password on web", destination: AppConfig.websiteURL.appending(path: "login"))
                    .font(.geist(.callout))
                    .foregroundStyle(Palette.fog)
                    .frame(minHeight: 44)
            }
        }
    }

    private var wordmark: some View {
        TokenLogo(size: 21)
            .fixedSize()
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("aitokenmaxxing")
    }

    private var switchMode: some View {
        Button {
            focusedField = nil
            signingUp.toggle()
            error = nil
            model.authNotice = nil
        } label: {
            Text(signingUp ? "Sign in" : "Sign up")
                .font(.geist(.callout, .semibold))
                .foregroundStyle(Palette.bone)
                .padding(.horizontal, 18)
                .frame(minHeight: 44)
                .controlGlass(in: Capsule())
                .contentShape(Capsule())
        }
        .disabled(model.authBusy)
    }

    @ViewBuilder private var optionalFields: some View {
        field("Display name", .name) {
            TextField("Display name", text: $displayName, prompt: Text("Optional").foregroundColor(Palette.fog))
                .textContentType(.name)
        }
        field("Company", .company) {
            TextField("Company", text: $company, prompt: Text("Optional").foregroundColor(Palette.fog))
                .textContentType(.organizationName)
        }
    }

    private func field<Content: View>(_ label: String, _ field: Field, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(.geist(.callout, .medium))
                .foregroundStyle(Palette.bone)
                .accessibilityHidden(true) // The input has its own persistent label.
            content()
                .focused($focusedField, equals: field)
                .font(.geist(.body))
                .foregroundStyle(Palette.bone)
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .frame(minHeight: 52)
                .background(Palette.panel2, in: RoundedRectangle(cornerRadius: 16))
                .overlay {
                    RoundedRectangle(cornerRadius: 16)
                        .strokeBorder(focusedField == field ? Palette.bone : .clear, lineWidth: 1.5)
                        .allowsHitTesting(false)
                }
        }
    }

    private func message(_ text: String) -> some View {
        Text(text)
            .font(.geist(.subheadline)).foregroundStyle(Palette.bone)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12).background(Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
    }

    private func continueWithGitHub() async {
        error = nil
        do {
            try await model.signInWithGitHub()
        } catch is CancellationError {
            // Closed the GitHub sheet.
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func finishApple(_ result: Result<ASAuthorization, Error>) async {
        error = nil
        switch result {
        case .failure(let failure):
            if (failure as? ASAuthorizationError)?.code != .canceled {
                error = failure.localizedDescription
            }
        case .success(let authorization):
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = credential.identityToken,
                  let idToken = String(data: tokenData, encoding: .utf8) else {
                error = "Apple did not return a sign-in token."
                return
            }
            let name = [credential.fullName?.givenName, credential.fullName?.familyName]
                .compactMap { $0 }.joined(separator: " ")
            do {
                try await model.signInWithApple(idToken: idToken, nonce: appleNonce, fullName: name.isEmpty ? nil : name)
            } catch {
                self.error = error.localizedDescription
            }
        }
    }

    private func submit() async {
        error = nil
        do {
            if signingUp {
                try await model.signUp(
                    email: email.trimmingCharacters(in: .whitespaces),
                    password: password,
                    handle: handle,
                    displayName: displayName.trimmingCharacters(in: .whitespaces),
                    company: company.trimmingCharacters(in: .whitespaces)
                )
                if model.authNotice != nil && !model.isAuthenticated {
                    signingUp = false
                    password = ""
                }
            } else {
                try await model.signIn(
                    email: email.trimmingCharacters(in: .whitespaces),
                    password: password
                )
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

private struct AccountEditor: View {
    let profile: UserProfile
    @Environment(AppModel.self) private var model
    @State private var handle = ""
    @State private var displayName = ""
    @State private var company = ""
    @State private var bio = ""
    @State private var website = ""
    @State private var avatarUrl = ""
    @State private var defaultModel = "Other"
    @State private var photoItem: PhotosPickerItem?
    @AppStorage("burnt.appearance") private var appearance = "system"
    @State private var error: String?
    @State private var saved = false

    private var publicURL: URL {
        AppConfig.websiteURL.appending(path: "u/\(handle.isEmpty ? profile.handle : handle)")
    }

    var body: some View {
        VStack(spacing: 18) {
            HStack(spacing: 14) {
                PhotosPicker(selection: $photoItem, matching: .images) {
                    ZStack(alignment: .bottomTrailing) {
                        AvatarView(name: displayName, source: avatarUrl, size: 82)
                        Image(systemName: "camera.fill")
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(Palette.ink)
                            .frame(width: 30, height: 30)
                            .background(Palette.bone, in: Circle())
                    }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(displayName.isEmpty ? profile.displayName : displayName)
                        .font(.display(24, .bold)).foregroundStyle(Palette.bone)
                    Text("@\(handle.isEmpty ? profile.handle : handle)")
                        .font(.geist(.subheadline)).foregroundStyle(Palette.fog)
                    if let rank = profile.rank {
                        Label("#\(rank) all-time", systemImage: "trophy.fill")
                            .font(.geist(.caption)).foregroundStyle(Palette.fog).padding(.top, 3)
                    }
                }
                Spacer()
            }

            FriendsButton(profile: profile)
                .frame(maxWidth: .infinity, alignment: .leading)

            HStack(spacing: 0) {
                stat("burned", profile.totalTokens)
                divider
                stat("burns", profile.posts)
                divider
                stat("best day", profile.bestDayTokens)
                divider
                stat("streak", profile.streak)
            }
            .padding(.vertical, 13).glass(radius: 18)

            VStack(spacing: 12) {
                editField("Handle") {
                    HStack(spacing: 2) {
                        Text("@").foregroundStyle(Palette.fog)
                        TextField("handle", text: $handle)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                            .onChange(of: handle) { _, value in
                                handle = value.lowercased()
                                    .filter { $0.isLetter || $0.isNumber || $0 == "_" }
                                    .prefix(24).description
                            }
                    }
                }
                editField("Display name") { TextField("Name", text: $displayName) }
                editField("Company") { TextField("Company", text: $company) }
                editField("Website") {
                    TextField("https://example.com", text: $website)
                        .textInputAutocapitalization(.never).keyboardType(.URL)
                }
                editField("Bio") {
                    TextField("What are you building?", text: $bio, axis: .vertical).lineLimit(2...4)
                }

                VStack(alignment: .leading, spacing: 6) {
                    Text("DEFAULT MODEL").font(.geist(.caption)).tracking(1).foregroundStyle(Palette.dim)
                    Picker("Default model", selection: $defaultModel) {
                        ForEach(model.models, id: \.self) { Text($0).tag($0) }
                    }
                    .pickerStyle(.menu).tint(Palette.bone)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 13).padding(.vertical, 8)
                    .background(Palette.ink.opacity(0.7), in: RoundedRectangle(cornerRadius: 12))
                }

                VStack(alignment: .leading, spacing: 6) {
                    Text("APPEARANCE").font(.geist(.caption)).tracking(1).foregroundStyle(Palette.dim)
                    Picker("Appearance", selection: $appearance) {
                        Text("System").tag("system")
                        Text("Dark").tag("dark")
                        Text("Light").tag("light")
                    }
                    .pickerStyle(.segmented)
                }

                if let error { banner(error) }
                if saved { banner("Profile saved.") }

                Button { Task { await save() } } label: {
                    HStack(spacing: 8) {
                        if model.authBusy { ProgressView().tint(Palette.ink) }
                        Image(systemName: "checkmark")
                        Text("Save profile")
                    }
                    .primaryButton(enabled: handle.count >= 3 && !displayName.isEmpty && !model.authBusy)
                }
                .disabled(handle.count < 3 || displayName.isEmpty || model.authBusy)
            }
            .padding(16).glass(radius: 20)

            HStack(spacing: 12) {
                ShareLink(item: publicURL) {
                    Label("Share profile", systemImage: "square.and.arrow.up")
                        .font(.geist(14, .semibold))
                        .foregroundStyle(Palette.bone)
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                        .background(Palette.panel, in: RoundedRectangle(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Palette.line))
                }
                Button { model.signOut() } label: {
                    Label("Sign out", systemImage: "rectangle.portrait.and.arrow.right")
                        .font(.geist(14, .semibold))
                        .foregroundStyle(Palette.fog)
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                        .background(Palette.panel, in: RoundedRectangle(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Palette.line))
                }
                .disabled(model.authBusy)
            }

            BlockedPeopleView()
            AccountDeletion()

            if !profile.burns.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("YOUR BURNS").font(.geist(.caption)).tracking(1).foregroundStyle(Palette.dim)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
                        ForEach(profile.burns) { burn in
                            ZStack(alignment: .bottomLeading) {
                                BurnImageView(burn: burn, compact: true)
                                    .aspectRatio(1, contentMode: .fill).clipped()
                                Text(compact(burn.tokens))
                                    .font(.display(13, .bold)).foregroundStyle(LinearGradient.silver)
                                    .padding(7)
                            }
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                        }
                    }
                }
            }
        }
        .task(id: profile.handle) { load(profile) }
        .onChange(of: photoItem) { _, item in
            guard let item else { return }
            Task { await upload(item) }
        }
    }

    private var divider: some View { Rectangle().fill(Palette.line).frame(width: 1, height: 30) }

    private func stat(_ label: String, _ value: Int) -> some View {
        VStack(spacing: 2) {
            Text(compact(value)).font(.display(18, .bold)).foregroundStyle(LinearGradient.silver)
            Text(label).font(.geist(9)).foregroundStyle(Palette.dim)
        }.frame(maxWidth: .infinity)
    }

    private func editField<Content: View>(_ label: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label.uppercased()).font(.geist(.caption)).tracking(1).foregroundStyle(Palette.dim)
            content()
                .font(.geist(15)).foregroundStyle(Palette.bone)
                .padding(.horizontal, 13).padding(.vertical, 12)
                .background(Palette.ink.opacity(0.7), in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Palette.line))
        }
    }

    private func banner(_ text: String) -> some View {
        Text(text).font(.geist(.subheadline)).foregroundStyle(Palette.bone)
            .frame(maxWidth: .infinity, alignment: .leading).padding(12)
            .background(Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
    }

    private func load(_ profile: UserProfile) {
        handle = profile.handle
        displayName = profile.displayName
        company = profile.company ?? ""
        bio = profile.bio ?? ""
        website = profile.website ?? ""
        avatarUrl = profile.avatarUrl ?? ""
        defaultModel = profile.defaultModel ?? model.models.first ?? "Other"
    }

    private func upload(_ item: PhotosPickerItem) async {
        error = nil
        do {
            guard let data = try await item.loadTransferable(type: Data.self),
                  let image = UIImage(data: data),
                  let jpeg = image.jpegData(compressionQuality: 0.86) else {
                throw APIError(message: "Could not read that image.")
            }
            avatarUrl = try await model.uploadAvatar(jpeg)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func save() async {
        saved = false
        error = nil
        do {
            try await model.saveProfile(ProfileUpdate(
                handle: handle, displayName: displayName, company: company,
                avatarUrl: avatarUrl, bio: bio, website: website, defaultModel: defaultModel
            ))
            saved = true
        } catch {
            self.error = error.localizedDescription
        }
    }
}

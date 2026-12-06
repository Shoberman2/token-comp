import SwiftUI

@main
struct BurntApp: App {
    @State private var model = AppModel()
    @AppStorage("burnt.appearance") private var appearance = "system"

    init() {
        #if DEBUG
        // QA in the Simulator: BURNT_DEBUG_SESSION={"accessToken":…,"refreshToken":…} signs in a
        // test account before the first screen. Never compiled into TestFlight or App Store builds.
        if let raw = ProcessInfo.processInfo.environment["BURNT_DEBUG_SESSION"],
           let session = try? JSONDecoder().decode(AuthSession.self, from: Data(raw.utf8)) {
            try? SessionStore.save(session)
        }
        #endif
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .preferredColorScheme(
                    appearance == "dark" ? .dark : appearance == "light" ? .light : nil
                )
                .tint(Palette.bone)
        }
    }
}

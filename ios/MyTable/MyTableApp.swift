import SwiftUI

/// The live site. If APP_PASSCODE is set on Vercel, it asks once; the cookie lasts a year.
let siteURL = URL(string: "https://cookfigg.vercel.app/")!

@main
struct MyTableApp: App {
    var body: some Scene {
        WindowGroup {
            WebShell()
                .ignoresSafeArea()
                .background(Color.white)
        }
    }
}

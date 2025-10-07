import SwiftUI

@main
struct SimpleTodoApp: App {
    @StateObject private var store = TodoStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
        }
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("Neue Aufgabe") {
                    store.showAddSheet = true
                }
                .keyboardShortcut("n", modifiers: [.command])
            }
        }
    }
}

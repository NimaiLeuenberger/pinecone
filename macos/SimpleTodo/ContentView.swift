import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var store: TodoStore
    @State private var newTitle: String = ""
    @State private var useDueDate: Bool = false
    @State private var newDueDate: Date = .now

    var body: some View {
        NavigationView {
            VStack(alignment: .leading, spacing: 16) {
                addTodoForm
                Divider()
                todoList
            }
            .padding()
            .frame(minWidth: 420, minHeight: 420)
            .navigationTitle("Meine To-Dos")
        }
        .sheet(isPresented: $store.showAddSheet) {
            AddTodoSheet(isPresented: $store.showAddSheet)
                .environmentObject(store)
        }
    }

    private var addTodoForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Neue Aufgabe hinzufügen")
                .font(.headline)

            TextField("Titel", text: $newTitle)
                .textFieldStyle(RoundedBorderTextFieldStyle())

            HStack {
                Toggle("Fälligkeitsdatum festlegen", isOn: $useDueDate.animation())
                Spacer()
                if useDueDate {
                    DatePicker(
                        "",
                        selection: $newDueDate,
                        displayedComponents: [.date]
                    )
                    .labelsHidden()
                }
            }

            HStack {
                Spacer()
                Button(action: addTodo) {
                    Label("Hinzufügen", systemImage: "plus")
                }
                .buttonStyle(.borderedProminent)
                .disabled(newTitle.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
    }

    private var todoList: some View {
        List {
            if store.todos.isEmpty {
                ContentUnavailableView(
                    "Keine Aufgaben",
                    systemImage: "checklist",
                    description: Text("Lege deine erste Aufgabe an, um loszulegen.")
                )
            } else {
                ForEach(store.todos) { todo in
                    TodoRow(todo: todo)
                        .environmentObject(store)
                }
                .onDelete(perform: store.removeTodos)
            }
        }
        .listStyle(.inset)
    }

    private func addTodo() {
        let title = newTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else { return }
        let dueDate = useDueDate ? newDueDate : nil
        store.addTodo(title: title, dueDate: dueDate)
        newTitle = ""
        useDueDate = false
        newDueDate = .now
    }
}

#Preview {
    ContentView()
        .environmentObject(TodoStore())
}

import Foundation
import SwiftUI

final class TodoStore: ObservableObject {
    @Published var todos: [TodoItem]
    @Published var showAddSheet: Bool = false

    init(todos: [TodoItem] = []) {
        self.todos = todos
    }

    func addTodo(title: String, dueDate: Date?) {
        let todo = TodoItem(title: title, dueDate: dueDate)
        todos.append(todo)
    }

    func removeTodos(at offsets: IndexSet) {
        todos.remove(atOffsets: offsets)
    }

    func updateCompletion(for todo: TodoItem, isCompleted: Bool) {
        guard let index = todos.firstIndex(of: todo) else { return }
        todos[index].isCompleted = isCompleted
    }

    func updateDueDate(for todo: TodoItem, date: Date?) {
        guard let index = todos.firstIndex(of: todo) else { return }
        todos[index].dueDate = date
    }
}

struct AddTodoSheet: View {
    @EnvironmentObject private var store: TodoStore
    @Binding var isPresented: Bool
    @State private var title: String = ""
    @State private var includeDueDate: Bool = false
    @State private var dueDate: Date = .now

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Neue Aufgabe")
                .font(.title2)
                .bold()

            TextField("Titel", text: $title)
                .textFieldStyle(RoundedBorderTextFieldStyle())

            Toggle("Fälligkeitsdatum festlegen", isOn: $includeDueDate.animation())
            if includeDueDate {
                DatePicker(
                    "Fällig am",
                    selection: $dueDate,
                    displayedComponents: [.date]
                )
            }

            Spacer()

            HStack {
                Spacer()
                Button("Abbrechen", role: .cancel) {
                    isPresented = false
                }
                Button("Speichern") {
                    store.addTodo(title: title, dueDate: includeDueDate ? dueDate : nil)
                    isPresented = false
                }
                .buttonStyle(.borderedProminent)
                .disabled(title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .padding(24)
        .frame(minWidth: 360, minHeight: 240)
    }
}

#Preview {
    AddTodoSheet(isPresented: .constant(true))
        .environmentObject(TodoStore())
}

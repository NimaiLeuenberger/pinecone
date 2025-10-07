import SwiftUI

struct TodoRow: View {
    @EnvironmentObject private var store: TodoStore
    let todo: TodoItem
    @State private var isEditingDate = false

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Toggle(isOn: binding(for: todo), label: {
                VStack(alignment: .leading, spacing: 6) {
                    Text(todo.title)
                        .font(.headline)
                        .strikethrough(todo.isCompleted, color: .secondary)
                        .foregroundStyle(todo.isCompleted ? .secondary : .primary)

                    if let dueDate = todo.dueDate {
                        HStack(spacing: 8) {
                            Label(
                                dueDateFormatter.string(from: dueDate),
                                systemImage: "calendar"
                            )
                            .foregroundStyle(todo.isCompleted ? .secondary : .blue)

                            if !todo.isCompleted {
                                Button(isEditingDate ? "Fertig" : "Bearbeiten") {
                                    isEditingDate.toggle()
                                }
                                .buttonStyle(.link)
                            }
                        }

                        if isEditingDate {
                            DatePicker(
                                "Fälligkeitsdatum",
                                selection: Binding(
                                    get: { todo.dueDate ?? .now },
                                    set: { store.updateDueDate(for: todo, date: $0) }
                                ),
                                displayedComponents: [.date]
                            )
                            .datePickerStyle(.graphical)
                        }
                    } else if !todo.isCompleted {
                        Button("Datum hinzufügen") {
                            store.updateDueDate(for: todo, date: .now)
                            isEditingDate = true
                        }
                        .buttonStyle(.link)
                    }
                }
            })
            .toggleStyle(.checkbox)

            Spacer()
        }
        .padding(.vertical, 4)
    }

    private func binding(for todo: TodoItem) -> Binding<Bool> {
        Binding(
            get: { todo.isCompleted },
            set: { isCompleted in
                store.updateCompletion(for: todo, isCompleted: isCompleted)
            }
        )
    }
}

private let dueDateFormatter: DateFormatter = {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "de_DE")
    formatter.dateStyle = .medium
    return formatter
}()

#Preview {
    TodoRow(todo: TodoItem.sample)
        .environmentObject(TodoStore())
        .padding()
        .frame(width: 400)
}

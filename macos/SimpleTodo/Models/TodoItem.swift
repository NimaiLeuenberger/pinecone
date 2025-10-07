import Foundation

struct TodoItem: Identifiable, Equatable {
    let id: UUID
    var title: String
    var dueDate: Date?
    var isCompleted: Bool

    init(id: UUID = UUID(), title: String, dueDate: Date? = nil, isCompleted: Bool = false) {
        self.id = id
        self.title = title
        self.dueDate = dueDate
        self.isCompleted = isCompleted
    }
}

extension TodoItem {
    static let sample = TodoItem(
        title: "Wocheneinkauf planen",
        dueDate: Calendar.current.date(byAdding: .day, value: 1, to: .now)!,
        isCompleted: false
    )
}

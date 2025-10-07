# SimpleTodo (macOS)

Dies ist eine einfache SwiftUI-To-Do-App für macOS, die als Ausgangspunkt für dein Projekt dienen kann. Sie bietet folgende Funktionen:

- Aufgaben mit Titel anlegen
- Optionales Fälligkeitsdatum über einen DatePicker setzen
- Aufgaben als erledigt abhaken
- Fälligkeitsdatum nachträglich bearbeiten oder hinzufügen, solange die Aufgabe offen ist
- Aufgabenliste löschen (mit Rechtsklick oder `⌘⌫`)

## Verwendung in Xcode

1. Öffne Xcode und wähle **File → Open...**.
2. Navigiere zu diesem Repository und wähle den Ordner `macos/SimpleTodo` aus.
3. Xcode erstellt daraufhin ein Projekt basierend auf den SwiftUI-Dateien. Falls du lieber ein neues Projekt anlegen möchtest, erstelle eine neue macOS-App mit SwiftUI und ersetze die automatisch generierten Dateien durch die hier enthaltenen Dateien.
4. Starte die App mit `⌘R`.

## Nächste Schritte

- Implementiere eine Persistenzschicht (z. B. `@AppStorage`, Core Data oder CloudKit), um die Aufgaben zwischen macOS und iOS zu synchronisieren.
- Erstelle anschließend eine iOS-Version, die dieselbe `TodoStore`-Logik wiederverwendet.

Viel Erfolg beim Aufbau deiner persönlichen To-Do-App!

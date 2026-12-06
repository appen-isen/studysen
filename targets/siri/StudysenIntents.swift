import AppIntents
import Foundation

// Siri et Raccourcis
//
// Les données viennent du même App Group que les widgets :
// - "planningSnapshot" : utils/widgetSync.ts (WidgetPlanningSnapshot)
// - "notesSnapshot"    : utils/widgetSync.ts (SiriNotesSnapshot)
// écrits par modules/widget-data-bridge/ios/WidgetDataBridgeModule.swift.
// L'extension ne fait aucun appel réseau : elle lit le dernier état synchronisé.

private let appGroupId = "group.fr.appen.studysen"
private let syncHint = "Ouvre Studysen pour synchroniser tes données."

// Modèles

private struct PlanningEvent: Decodable {
    let title: String
    let room: String
    let start: String
    let end: String
    let dayLabel: String
}

private struct PlanningSnapshot: Decodable {
    let generatedAt: String
    let todayEvents: [PlanningEvent]
    let nextEvent: PlanningEvent?
}

private struct GradeEntry: Decodable {
    let subject: String
    let note: String
    let date: String
}

private struct NotesSnapshot: Decodable {
    let generatedAt: String
    let average: String
    let latest: [GradeEntry]
}

private func loadSnapshot<T: Decodable>(_ key: String, as type: T.Type) -> T? {
    guard
        let json = UserDefaults(suiteName: appGroupId)?.string(forKey: key),
        let data = json.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode(type, from: data)
}

// Dates (ISO 8601 produites par toISOString() côté JS)

private let isoParser: ISO8601DateFormatter = {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter
}()

private let parisTimeZone = TimeZone(identifier: "Europe/Paris")!

private let spokenTimeFormatter: DateFormatter = {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "fr_FR")
    formatter.timeZone = parisTimeZone
    formatter.dateFormat = "H'h'mm"
    return formatter
}()

private func spokenTime(_ iso: String) -> String {
    guard let date = isoParser.date(from: iso) else { return "" }
    return spokenTimeFormatter.string(from: date)
}

private func isToday(_ iso: String) -> Bool {
    guard let date = isoParser.date(from: iso) else { return false }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = parisTimeZone
    return calendar.isDateInToday(date)
}

private func describe(_ event: PlanningEvent) -> String {
    var text = "\(spokenTime(event.start)) : \(event.title)"
    if !event.room.isEmpty { text += " en \(event.room)" }
    return text
}

// Prochain cours

struct NextCourseIntent: AppIntent {
    static let title: LocalizedStringResource = "Prochain cours"
    static let description = IntentDescription(
        "Indique ton prochain cours, son horaire et sa salle.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let snapshot = loadSnapshot("planningSnapshot", as: PlanningSnapshot.self)
        else {
            return .result(dialog: "Je n'ai pas encore ton planning. \(syncHint)")
        }
        // Le snapshot peut dater : un cours déjà commencé n'est plus « prochain »
        guard
            let event = snapshot.nextEvent,
            let start = isoParser.date(from: event.start),
            start > .now
        else {
            return .result(dialog: "Je ne trouve pas de prochain cours. \(syncHint)")
        }
        var text = "\(event.dayLabel) à \(spokenTime(event.start)) : \(event.title)"
        if !event.room.isEmpty { text += ", salle \(event.room)" }
        return .result(dialog: "\(text).")
    }
}

// Planning du jour

struct TodayPlanningIntent: AppIntent {
    static let title: LocalizedStringResource = "Planning du jour"
    static let description = IntentDescription("Liste tes cours de la journée.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard
            let snapshot = loadSnapshot("planningSnapshot", as: PlanningSnapshot.self),
            isToday(snapshot.generatedAt)
        else {
            return .result(dialog: "Ton planning n'est pas à jour. \(syncHint)")
        }
        let events = snapshot.todayEvents
        guard !events.isEmpty else {
            return .result(dialog: "Tu n'as pas cours aujourd'hui.")
        }
        let count = events.count == 1 ? "un cours" : "\(events.count) cours"
        let list = events.map(describe).joined(separator: ". ")
        return .result(dialog: "Aujourd'hui, tu as \(count). \(list).")
    }
}

// Notes

struct LatestGradesIntent: AppIntent {
    static let title: LocalizedStringResource = "Mes notes"
    static let description = IntentDescription(
        "Donne ta moyenne et tes dernières notes.")
    // Les notes sont personnelles : Siri demande de déverrouiller l'iPhone
    // avant de les lire à voix haute.
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let snapshot = loadSnapshot("notesSnapshot", as: NotesSnapshot.self)
        else {
            return .result(dialog: "Je n'ai pas encore tes notes. \(syncHint)")
        }
        guard !snapshot.latest.isEmpty else {
            return .result(dialog: "Tu n'as pas encore de notes.")
        }
        let grades = snapshot.latest.map { grade in
            let value = grade.note.replacingOccurrences(of: ".", with: ",")
            return "\(value) en \(grade.subject)"
        }.joined(separator: ", ")
        return .result(
            dialog: "Ta moyenne est de \(snapshot.average). Tes dernières notes : \(grades).")
    }
}

// Phrases Siri
//
// Chaque phrase doit contenir le nom de l'app. Les raccourcis apparaissent
// aussi automatiquement dans l'app Raccourcis et dans Spotlight.

struct StudysenShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: NextCourseIntent(),
            phrases: [
                "Quel est mon prochain cours sur \(.applicationName)",
                "Mon prochain cours sur \(.applicationName)",
                "Prochain cours \(.applicationName)",
            ],
            shortTitle: "Prochain cours",
            systemImageName: "clock"
        )
        AppShortcut(
            intent: TodayPlanningIntent(),
            phrases: [
                "Mon planning sur \(.applicationName)",
                "Quel est mon planning sur \(.applicationName)",
                "Mes cours aujourd'hui sur \(.applicationName)",
            ],
            shortTitle: "Planning du jour",
            systemImageName: "calendar"
        )
        AppShortcut(
            intent: LatestGradesIntent(),
            phrases: [
                "Mes notes sur \(.applicationName)",
                "Quelles sont mes notes sur \(.applicationName)",
                "Ma moyenne sur \(.applicationName)",
            ],
            shortTitle: "Mes notes",
            systemImageName: "graduationcap"
        )
    }
}

@main
struct StudysenIntentsExtension: AppIntentsExtension {}

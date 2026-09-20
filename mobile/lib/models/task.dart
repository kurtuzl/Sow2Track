/// The six task categories recognised by the backend
/// (`backend/src/controllers/taskController.js` `CATEGORIES`) and the Sow2Track
/// Web UI (`web/src/lib/types.ts`).
enum TaskCategory {
  general('general'),
  feeding('feeding'),
  cleaning('cleaning'),
  healthMonitoring('health-monitoring'),
  farrowing('farrowing'),
  assistedFarrowing('assisted-farrowing');

  const TaskCategory(this.wire);

  /// The exact string persisted in Firestore / sent over the API.
  final String wire;

  /// Maps an API string back to the enum, falling back to [general] for any
  /// unknown value (matches the backend's own default).
  static TaskCategory fromWire(String? value) {
    for (final category in TaskCategory.values) {
      if (category.wire == value) return category;
    }
    return TaskCategory.general;
  }
}

/// Mirrors `taskController.serializeTask` for `GET/POST/PATCH /api/tasks` and
/// the `/:id/{complete,reopen}` actions. Same shape the Web app consumes.
class Task {
  const Task({
    required this.id,
    required this.title,
    required this.description,
    required this.category,
    required this.sowId,
    required this.dueDate,
    required this.dueTime,
    required this.completed,
    required this.completedAt,
    required this.ownerId,
    this.farmId = '',
    this.assignedTo,
    this.createdAt,
    this.completionNotes,
    this.completedBy,
  });

  final String id;
  final String title;
  final String description;
  final TaskCategory category;

  /// Related sow id, or null when the task is not tied to a sow.
  final String? sowId;

  final String dueDate; // yyyy-MM-dd
  final String dueTime; // HH:mm (24-hour)
  final bool completed;

  /// `yyyy-MM-dd` string set when the task is completed, else null. Kept as text
  /// — the backend emits a bare date here, not a full ISO timestamp.
  final String? completedAt;

  final String ownerId;

  /// The farm this record belongs to (Multiple Farms).
  final String farmId;

  /// The `caretakers` collection doc id this task is assigned to, or null
  /// when unassigned. Not a Firebase uid — stable from the moment of
  /// invitation, so assignment does not require the caretaker to ever reach
  /// "active" status.
  final String? assignedTo;
  final DateTime? createdAt;

  /// Phase 5 — additive, Caretaker-completion-only fields. Null when the task
  /// has never been completed by a Caretaker (including every Owner-completed
  /// task, which never sets them). Not surfaced in the Owner UI this phase.
  final String? completionNotes;

  /// The Firebase uid of whoever completed the task, or null. Distinct from
  /// [assignedTo] (a `caretakers` doc id) — this is always a raw uid.
  final String? completedBy;

  factory Task.fromJson(Map<String, dynamic> json) => Task(
        id: json['id'] as String? ?? '',
        title: json['title'] as String? ?? '',
        description: json['description'] as String? ?? '',
        category: TaskCategory.fromWire(json['category'] as String?),
        sowId: switch (json['sowId']) {
          final String s when s.isNotEmpty => s,
          _ => null,
        },
        dueDate: json['dueDate'] as String? ?? '',
        dueTime: json['dueTime'] as String? ?? '09:00',
        completed: json['completed'] as bool? ?? false,
        completedAt: json['completedAt'] as String?,
        ownerId: json['ownerId'] as String? ?? '',
        farmId: json['farmId'] as String? ?? '',
        assignedTo: switch (json['assignedTo']) {
          final String s when s.isNotEmpty => s,
          _ => null,
        },
        createdAt: json['createdAt'] is String
            ? DateTime.tryParse(json['createdAt'] as String)
            : null,
        completionNotes: json['completionNotes'] as String?,
        completedBy: json['completedBy'] as String?,
      );
}

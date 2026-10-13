/// The five task categories recognised by the backend
/// (`backend/src/controllers/taskController.js` `CATEGORIES`) and the Sow2Track
/// Web UI (`web/src/lib/types.ts`).
enum TaskCategory {
  general('general'),
  feeding('feeding'),
  cleaning('cleaning'),
  healthMonitoring('health-monitoring'),
  farrowing('farrowing'),

  /// Vaccination, Medication & Practice — always a task for one planned
  /// record of a sow (`action: 'vaccination_record'`), Owner-created only.
  vaccination('vaccination'),

  /// Heat Check — completed by recording the heat check for its sow
  /// (`action: 'heat_check'`).
  heatCheck('heat-check');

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
    this.completedByName,
    this.completedByRole,
    this.createdBy,
    this.createdByRole,
    this.createdByName,
    this.action,
    this.vaccinationRecordId,
    this.vaccinationRecord,
  });

  /// Explicit task subtype from the backend (`tasks.action`).
  static const healthAssessmentAction = 'health_assessment';
  static const heatCheckAction = 'heat_check';

  /// A task for one planned vaccine / medication / practice of its sow:
  /// completing or undoing it completes or undoes the plan too, and its due
  /// date is the plan's date (same rules as Web and the server).
  static const vaccinationRecordAction = 'vaccination_record';

  /// The plan a [vaccinationRecordAction] task is for.
  final String? vaccinationRecordId;
  final TaskPlanSummary? vaccinationRecord;

  bool get isVaccinationRecordTask =>
      action == vaccinationRecordAction && vaccinationRecordId != null;

  /// 'health_assessment' for a Health Assessment task — completed by
  /// submitting its sow's Health Risk Assessment, never by ticking it. Null
  /// for every other task.
  final String? action;

  bool get isHealthAssessment => action == healthAssessmentAction && sowId != null;

  /// Done by recording the heat check for its sow, never by ticking it.
  bool get isHeatCheck => action == heatCheckAction && sowId != null;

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

  /// Display name of whoever actually completed the task, resolved
  /// server-side from [completedBy] (or the task's owner when null) — NEVER
  /// a proxy via [assignedTo]. Null while not completed, or when the account
  /// behind that uid can't be resolved (fall back to [completedByRole]-based
  /// generic copy in that case, never guess a name).
  final String? completedByName;

  /// `"owner"` | `"caretaker"` | null — who completed the task, independent
  /// of whether a name could be resolved. Null while not completed.
  final String? completedByRole;

  /// The uid of whoever created this task — the Owner's own uid for a task
  /// created via the Owner's own create route, or a Caretaker's own uid for
  /// one they created themselves. Null for tasks created before this field
  /// existed.
  final String? createdBy;

  /// `"owner"` | `"caretaker"` | null — who created the task, resolved
  /// server-side from [createdBy] alone, NEVER a proxy via [assignedTo] (the
  /// Owner may reassign a Caretaker's own task). `"owner"` also covers a
  /// legacy null [createdBy].
  final String? createdByRole;

  /// The Caretaker creator's display name; null for an Owner-created task or
  /// when the account can't be resolved.
  final String? createdByName;

  bool get createdByCaretaker => createdByRole == 'caretaker';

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
        completedByName: json['completedByName'] as String?,
        completedByRole: json['completedByRole'] as String?,
        createdBy: json['createdBy'] as String?,
        createdByRole: json['createdByRole'] as String?,
        createdByName: json['createdByName'] as String?,
        action: json['action'] as String?,
        vaccinationRecordId: json['vaccinationRecordId'] as String?,
        vaccinationRecord: json['vaccinationRecord'] is Map<String, dynamic>
            ? TaskPlanSummary.fromJson(
                json['vaccinationRecord'] as Map<String, dynamic>,
              )
            : null,
      );
}

/// The plan a vaccination/medication/practice task is for — sent with the
/// task (`serializeTask`'s `vaccinationRecord`).
class TaskPlanSummary {
  const TaskPlanSummary({
    required this.id,
    required this.name,
    required this.category,
    required this.type,
    required this.timingKey,
    required this.scheduledDate,
    required this.completed,
  });

  final String id;
  final String name;

  /// `vaccine`, `medication` or `practice`.
  final String category;

  /// `sow` or `piglet`.
  final String type;
  final String? timingKey;
  final String? scheduledDate;
  final bool completed;

  factory TaskPlanSummary.fromJson(Map<String, dynamic> json) =>
      TaskPlanSummary(
        id: json['id'] as String? ?? '',
        name: json['name'] as String? ?? '',
        category: json['category'] as String? ?? 'vaccine',
        type: json['type'] as String? ?? 'sow',
        timingKey: json['timingKey'] as String?,
        scheduledDate: json['scheduledDate'] as String?,
        completed: json['completed'] as bool? ?? false,
      );
}

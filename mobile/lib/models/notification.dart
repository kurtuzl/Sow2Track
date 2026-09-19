/// The four notification types generated in Phase 4 (lazy/on-demand, no
/// background scheduler — see the Phase 4 checkpoint report). Caretaker
/// Activity is not one of these: the Caretaker feature doesn't exist yet
/// anywhere in the backend, so Phase 2's `caretakerActivity` preference stays
/// a no-op.
enum AppNotificationType {
  farrowingReminder('farrowingReminder'),
  taskReminder('taskReminder'),
  taskOverdue('taskOverdue'),
  sowAttention('sowAttention');

  const AppNotificationType(this.wire);

  final String wire;

  static AppNotificationType? fromWire(String? value) {
    for (final type in AppNotificationType.values) {
      if (type.wire == value) return type;
    }
    return null;
  }
}

/// Mirrors `notificationController.serializeNotification` for
/// `GET /api/notifications` and the `/:id/read` action. Same shape the Web
/// app consumes. `data` carries only plain values (sow number, task title,
/// day counts, a due date) for the UI to interpolate into the translated
/// title/body via `context.t()` — never pre-translated server-side, and the
/// user-entered values inside it (sow number, task title) are never
/// translated further, only inserted as-is.
class AppNotification {
  const AppNotification({
    required this.id,
    required this.type,
    required this.sowId,
    required this.breedingId,
    required this.taskId,
    required this.healthAssessmentId,
    required this.data,
    required this.read,
    required this.readAt,
    required this.createdAt,
  });

  final String id;

  /// Null for a type this client doesn't recognise yet — such a notification
  /// is skipped when rendering rather than crashing the list.
  final AppNotificationType? type;

  final String? sowId;
  final String? breedingId;
  final String? taskId;
  final String? healthAssessmentId;

  /// Plain interpolation values — e.g. `{'sowNumber': 'SW-001', 'days': 3}`.
  final Map<String, dynamic> data;

  final bool read;
  final DateTime? readAt;
  final DateTime? createdAt;

  String? get sowNumber => data['sowNumber'] as String?;
  String? get taskTitle => data['taskTitle'] as String?;
  int get days => (data['days'] as num?)?.toInt() ?? 0;
  String? get dueDate => data['dueDate'] as String?;

  factory AppNotification.fromJson(Map<String, dynamic> json) => AppNotification(
        id: json['id'] as String? ?? '',
        type: AppNotificationType.fromWire(json['type'] as String?),
        sowId: json['sowId'] as String?,
        breedingId: json['breedingId'] as String?,
        taskId: json['taskId'] as String?,
        healthAssessmentId: json['healthAssessmentId'] as String?,
        data: (json['data'] as Map<String, dynamic>?) ?? const {},
        read: json['read'] as bool? ?? false,
        readAt: json['readAt'] is String
            ? DateTime.tryParse(json['readAt'] as String)
            : null,
        createdAt: json['createdAt'] is String
            ? DateTime.tryParse(json['createdAt'] as String)
            : null,
      );

  AppNotification copyWith({bool? read}) => AppNotification(
        id: id,
        type: type,
        sowId: sowId,
        breedingId: breedingId,
        taskId: taskId,
        healthAssessmentId: healthAssessmentId,
        data: data,
        read: read ?? this.read,
        readAt: readAt,
        createdAt: createdAt,
      );
}

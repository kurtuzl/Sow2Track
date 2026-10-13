import 'health_assessment.dart';

/// One Condition History entry — `GET /api/health-assessments/history` (Owner)
/// or `/api/health-assessments/mine/history` (Caretaker). Wraps the
/// assessment itself and adds what History needs to tell the full story:
///   - whether it was UNDONE (it stays listed — history is never erased —
///     but no longer counts as the current assessment), by whom, when;
///   - the Health Assessment TASK it completed (if any): title, who created
///     it, who it was assigned to, when it was created;
///   - its audit trail: completed / updated / undone, who, when.
class AssessmentHistoryEntry {
  const AssessmentHistoryEntry({
    required this.assessment,
    required this.completedAt,
    required this.completedByName,
    required this.undone,
    required this.undoneAt,
    required this.undoneByName,
    required this.task,
    required this.activities,
  });

  final HealthAssessment assessment;

  /// When the assessment was actually submitted (= the task's completion).
  final DateTime? completedAt;
  final String completedByName;
  final bool undone;
  final DateTime? undoneAt;
  final String? undoneByName;
  final AssessmentHistoryTask? task;
  final List<AssessmentActivity> activities;

  /// A current assessment shown before the history request returns.
  factory AssessmentHistoryEntry.current(HealthAssessment a) => AssessmentHistoryEntry(
        assessment: a,
        completedAt: a.createdAt,
        completedByName: a.submittedByName,
        undone: false,
        undoneAt: null,
        undoneByName: null,
        task: null,
        activities: const [],
      );

  factory AssessmentHistoryEntry.fromJson(Map<String, dynamic> json) {
    final task = json['task'];
    return AssessmentHistoryEntry(
      assessment: HealthAssessment.fromJson(json),
      completedAt: _date(json['completedAt']),
      completedByName: json['completedByName'] as String? ?? '',
      undone: json['undone'] as bool? ?? false,
      undoneAt: _date(json['undoneAt']),
      undoneByName: json['undoneByName'] as String?,
      task: task is Map<String, dynamic> ? AssessmentHistoryTask.fromJson(task) : null,
      activities: (json['activities'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(AssessmentActivity.fromJson)
          .toList(),
    );
  }
}

class AssessmentHistoryTask {
  const AssessmentHistoryTask({
    required this.id,
    required this.title,
    required this.createdAt,
    required this.createdByName,
    required this.assignedToName,
    required this.dueDate,
    required this.dueTime,
    this.ownTask = false,
    this.assignedToUid,
  });

  final String id;
  final String title;

  /// When the Owner created (assigned) the task — never overwritten by
  /// completion/undo.
  final DateTime? createdAt;
  final String createdByName;
  final String assignedToName;

  /// No assignee: the Owner's own task (a recheck they took).
  final bool ownTask;

  /// The assignee's account — to tell whether they did it themselves.
  final String? assignedToUid;
  final String? dueDate;
  final String? dueTime;

  factory AssessmentHistoryTask.fromJson(Map<String, dynamic> json) => AssessmentHistoryTask(
        id: json['id'] as String? ?? '',
        title: json['title'] as String? ?? '',
        createdAt: _date(json['createdAt']),
        createdByName: json['createdByName'] as String? ?? '',
        assignedToName: json['assignedToName'] as String? ?? '',
        dueDate: json['dueDate'] as String?,
        dueTime: json['dueTime'] as String?,
        ownTask: json.containsKey('assignedTo') && json['assignedTo'] == null,
        assignedToUid: json['assignedToUid'] as String?,
      );
}

class AssessmentActivity {
  const AssessmentActivity({required this.action, required this.actorName, required this.at});

  /// "completed" | "updated" | "action_updated" | "undone".
  final String action;
  final String actorName;
  final DateTime? at;

  factory AssessmentActivity.fromJson(Map<String, dynamic> json) => AssessmentActivity(
        action: json['action'] as String? ?? 'completed',
        actorName: json['actorName'] as String? ?? '',
        at: _date(json['at']),
      );
}

DateTime? _date(Object? value) => value is String ? DateTime.tryParse(value) : null;

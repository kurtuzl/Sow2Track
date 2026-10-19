/// Schedule recheck — the sow's open Health Assessment task (the follow-up
/// scheduled from View Assessment, or any other one already open). Same as
/// Web's `AssessmentRecheck`.
class AssessmentRecheck {
  const AssessmentRecheck({
    required this.taskId,
    required this.title,
    required this.dueDate,
    required this.dueTime,
    this.assignedTo,
    this.assigneeName,
  });

  final String taskId;
  final String title;

  /// `yyyy-MM-dd`.
  final String dueDate;

  /// `HH:mm`.
  final String dueTime;
  final String? assignedTo;
  final String? assigneeName;

  factory AssessmentRecheck.fromJson(Map<String, dynamic> json) => AssessmentRecheck(
        taskId: json['taskId'] as String? ?? '',
        title: json['title'] as String? ?? '',
        dueDate: json['dueDate'] as String? ?? '',
        dueTime: json['dueTime'] as String? ?? '09:00',
        assignedTo: json['assignedTo'] as String?,
        assigneeName: json['assigneeName'] as String?,
      );
}

/// GET …/:id/recheck — the open recheck, or whether this assessment can
/// schedule one. [reason]: normal | notLatest | notAssessable | noCaretaker |
/// scheduled.
class AssessmentRecheckState {
  const AssessmentRecheckState({
    this.recheck,
    required this.canSchedule,
    this.reason,
    this.lastDay,
    required this.today,
    this.caretakerName,
    this.caretakers = const [],
    this.canAssignToMe = false,
  });

  final AssessmentRecheck? recheck;
  final bool canSchedule;
  final String? reason;

  /// Last allowed due date (weaning day after farrowing), else null.
  final String? lastDay;

  /// Today in Philippine time (`yyyy-MM-dd`).
  final String today;

  /// Kept for older servers (no sow assignment any more: always null).
  final String? caretakerName;

  /// Owner: the farm's active caretakers, for "Who will do it?".
  final List<({String id, String name})> caretakers;

  /// The Owner may do the recheck themself ("Me").
  final bool canAssignToMe;

  factory AssessmentRecheckState.fromJson(Map<String, dynamic> json) => AssessmentRecheckState(
        recheck: json['recheck'] is Map<String, dynamic>
            ? AssessmentRecheck.fromJson(json['recheck'] as Map<String, dynamic>)
            : null,
        canSchedule: json['canSchedule'] == true,
        reason: json['reason'] as String?,
        lastDay: json['lastDay'] as String?,
        today: json['today'] as String? ?? '',
        caretakerName: json['caretakerName'] as String?,
        caretakers: [
          for (final c in (json['caretakers'] as List? ?? const []))
            if (c is Map<String, dynamic>) (id: c['id'] as String? ?? '', name: c['name'] as String? ?? ''),
        ],
        canAssignToMe: json['canAssignToMe'] == true,
      );
}

/// Loads / schedules the recheck through the Owner or the Caretaker endpoint.
class RecheckActions {
  const RecheckActions({
    required this.load,
    required this.schedule,
    this.planFromCard = false,
    this.notPlannedKey = 'nextCheckPlanFromCard',
  });

  /// Her next check is shown read-only here — the Owner plans it from her
  /// card on the Health page ("Next check · Plan check / Change").
  final bool planFromCard;

  /// What a read-only Next check says when nothing is planned yet.
  final String notPlannedKey;

  final Future<AssessmentRecheckState> Function(String assessmentId) load;
  final Future<AssessmentRecheck> Function(
    String assessmentId, {
    required String dueDate,
    required String dueTime,
    required String title,
    required String description,
    String? assignTo,
  }) schedule;
}

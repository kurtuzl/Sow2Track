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
    this.canAssignToMe = false,
  });

  final AssessmentRecheck? recheck;
  final bool canSchedule;
  final String? reason;

  /// Last allowed due date (weaning day after farrowing), else null.
  final String? lastDay;

  /// Today in Philippine time (`yyyy-MM-dd`).
  final String today;

  /// The sow's caretaker (who gets it by default), or null.
  final String? caretakerName;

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
        canAssignToMe: json['canAssignToMe'] == true,
      );
}

/// Loads / schedules the recheck through the Owner or the Caretaker endpoint.
class RecheckActions {
  const RecheckActions({required this.load, required this.schedule, this.planFromCard = false});

  /// Owner: her next check is planned from her card on the Health page
  /// ("Next check · Plan check / Change") — here it's read-only.
  final bool planFromCard;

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

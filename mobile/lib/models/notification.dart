/// The four notification types generated in Phase 4 (lazy/on-demand, no
/// background scheduler — see the Phase 4 checkpoint report), plus five
/// Phase 11 Owner-notify-on-Caretaker-action types (one-shot action events,
/// not regenerated on poll — see `notificationController.js`'s Phase 11
/// section). Caretaker Activity is not one of these: no real activity-log
/// data source exists anywhere in the backend, so Phase 2's
/// `caretakerActivity` preference stays a no-op.
enum AppNotificationType {
  farrowingReminder('farrowingReminder'),
  taskReminder('taskReminder'),
  taskOverdue('taskOverdue'),
  sowAttention('sowAttention'),
  caretakerJoined('caretakerJoined'),
  invitationDeclined('invitationDeclined'),
  // A caretaker deleted their account (they left the farm).
  caretakerAccountDeleted('caretakerAccountDeleted'),
  caretakerLeaveRequested('caretakerLeaveRequested'),
  taskCompleted('taskCompleted'),
  // A caretaker added a note to a task they finished (the Owner is told).
  taskNoteAdded('taskNoteAdded'),
  farrowingRecorded('farrowingRecorded'),
  litterEndRecorded('litterEndRecorded'),
  // Owner-assigns-task-to-Caretaker (see taskController.js's
  // `notifyCaretaker`) — a one-shot action event, not regenerated on poll,
  // surfaced only in the Caretaker's own notification center.
  taskAssigned('taskAssigned'),
  // Phase 12 — Owner-invites-Caretaker. A one-shot action event written once
  // per invitation (fresh or re-invite-after-decline) by
  // caretakerController.js's inviteCaretaker, surfaced only in the
  // Caretaker's own notification center. Carries `caretakerId` (see
  // [AppNotification.caretakerId]) referencing the specific
  // caretakers/{id} relationship/invitation it's about.
  farmInvitation('farmInvitation'),
  // The Owner (not the Caretaker) completed a task assigned to this
  // Caretaker (taskController.js's completeTask, via notifyCaretaker) — a
  // one-shot action event, not regenerated on poll, surfaced only in the
  // Caretaker's own notification center. Kept distinct from [taskCompleted]
  // (that type's payload/copy is written from the Owner's point of view —
  // the Owner is never its recipient).
  taskCompletedByOwner('taskCompletedByOwner'),
  // Requirement 17 — the rest of the two-way Owner<->Caretaker action
  // notifications. Owner-facing (Caretaker action affects the Owner):
  taskReopened('taskReopened'),
  taskCreated('taskCreated'),
  taskEdited('taskEdited'),
  taskDeleted('taskDeleted'),
  healthAssessmentCreated('healthAssessmentCreated'),
  // Caretaker-facing (Owner action affects the Caretaker):
  taskEditedByOwner('taskEditedByOwner'),
  taskDeletedByOwner('taskDeletedByOwner'),
  sowAssigned('sowAssigned'),
  // The Owner undid (reopened) a task assigned to this Caretaker
  // (taskController.js's reopenTask, via notifyCaretaker) — the mirror of
  // [taskCompletedByOwner] above. User-facing wording says "Task Undone",
  // matching the Caretaker-initiated [taskReopened]'s own wording, but kept
  // as its own type so the two directions' copy/icon can differ.
  taskReopenedByOwner('taskReopenedByOwner'),
  // The task is no longer assigned to this Caretaker — reassigned to someone
  // else, or unassigned outright (taskController.js's updateTask). Carries no
  // taskId (see AppNotification.taskId) — they can no longer see this task.
  taskUnassigned('taskUnassigned'),
  // The sow is no longer assigned to this Caretaker — reassigned to someone
  // else, or unassigned outright (sowController.js's updateSow). The mirror
  // of [sowAssigned] above.
  sowUnassigned('sowUnassigned'),
  // The Owner (not the Caretaker) recorded a farrowing for a sow assigned to
  // this Caretaker (breedingController.js's farrowBreeding, via
  // notifyCaretaker) — the mirror of [farrowingRecorded] above.
  farrowingRecordedByOwner('farrowingRecordedByOwner'),
  // The Owner handed this pregnancy's farrowing to this Caretaker on the
  // gestation card / took it back (breedingController.js's
  // setFarrowingHandler). Only the handed-over caretaker can press Farrowed.
  farrowingHandedOver('farrowingHandedOver'),
  farrowingTakenBack('farrowingTakenBack'),
  // The Owner (not the Caretaker) created a health assessment for a sow
  // assigned to this Caretaker (healthAssessmentController.js's
  // createAssessment, via notifyCaretaker) — the mirror of
  // [healthAssessmentCreated] above. Separate from [sowAttention], which
  // stays driven entirely by the scheduler/poll's own risk re-evaluation.
  healthAssessmentCreatedByOwner('healthAssessmentCreatedByOwner'),
  // The Owner declined this Caretaker's pending request to leave the farm
  // (caretakerController.js's declineLeaveRequest, via notifyCaretaker). No
  // sowId/taskId — this is about the caretaker/farm relationship itself.
  leaveRequestDeclined('leaveRequestDeclined'),
  // This Caretaker's farm access was removed — either the Owner approved
  // their own pending leave request, or the Owner removed them outright
  // (caretakerController.js's removeCaretaker, via notifyRemovedCaretaker).
  // Unlike every other Caretaker-facing type, this one is NOT addressed by
  // caretaker_id (that row no longer exists by the time it's created) — see
  // notifications.recipient_uid's own schema comment.
  removedFromFarm('removedFromFarm'),
  // Batch 2 — breeding/gestation lifecycle events the Owner triggers that
  // affect the sow's assigned Caretaker. All four mirror the breeding
  // itself, not a two-way action (there is no Caretaker-initiated
  // equivalent for any of these — createBreeding/confirmPregnancy/
  // deleteFarrowingRecord/deleteBreeding are Owner-only endpoints), but kept
  // "ByOwner"-suffixed for naming consistency with the rest of this batch.
  //
  // The Owner created a new breeding/gestation record for a sow assigned to
  // this Caretaker (breedingController.js's createBreeding).
  breedingRecordedByOwner('breedingRecordedByOwner'),
  // The Owner confirmed the pregnancy for a sow assigned to this Caretaker
  // (breedingController.js's confirmPregnancy) — only fires on the actual
  // pending -> confirmed transition, never a redundant re-confirm.
  pregnancyConfirmedByOwner('pregnancyConfirmedByOwner'),
  // The Owner deleted a farrowing record and the gestation genuinely
  // reopened as a result (breedingController.js's deleteFarrowingRecord) —
  // only fires when the breeding's pregnancy_status was actually
  // "confirmed" at deletion time, the same condition that puts the sow back
  // "In Gestation".
  gestationReopenedByOwner('gestationReopenedByOwner'),
  // The Owner deleted a CONFIRMED breeding outright
  // (breedingController.js's deleteBreeding) — never fires for a merely
  // "pending" or "unsuccessful" breeding's deletion (a correction/cleanup
  // action, not something the Caretaker was actively expecting to act on).
  // Carries no breedingId (see AppNotification.breedingId) — the row no
  // longer exists by the time this notification is created.
  breedingRemovedByOwner('breedingRemovedByOwner'),
  // Batch 3 — health-assessment edit/delete events and the remaining
  // breeding/farrowing correction events.
  //
  // The Caretaker (not the Owner) made a meaningful edit to a health
  // assessment for a sow assigned to them (healthAssessmentController.js's
  // updateMyAssessment, via notifyOwner) — the mirror of
  // [healthAssessmentCreated]. Only fires on a genuinely meaningful change
  // (a checklist field or Action Taken actually changed value), never a
  // no-op or a notes/photos-only edit.
  healthAssessmentUpdated('healthAssessmentUpdated'),
  // The Owner (not the Caretaker) made a meaningful edit to a health
  // assessment for a sow assigned to this Caretaker
  // (healthAssessmentController.js's updateAssessment, via notifyCaretaker)
  // — the mirror of [healthAssessmentCreatedByOwner]. Same meaningful-change
  // gate as healthAssessmentUpdated above.
  healthAssessmentUpdatedByOwner('healthAssessmentUpdatedByOwner'),
  // The Owner deleted a health assessment that was the LATEST one for its
  // breeding (healthAssessmentController.js's deleteAssessment, via
  // notifyCaretaker) — only fires when the deletion actually changes what
  // this Caretaker currently sees as the sow's most recent assessment;
  // deleting an older, already-superseded assessment is silent cleanup.
  // Carries no healthAssessmentId (see AppNotification.healthAssessmentId)
  // — the row no longer exists by the time this notification is created.
  healthAssessmentDeletedByOwner('healthAssessmentDeletedByOwner'),
  // The Owner made a meaningful edit to a breeding's basic info (date/boar/
  // gestation) or to an existing farrowing record, for a sow assigned to
  // this Caretaker (breedingController.js's updateBreeding, via
  // notifyCaretaker) — only fires when an operationally relevant value
  // actually changed, never a no-op or a notes-only edit. Both kinds of
  // edit share this one type rather than two near-identical ones.
  breedingUpdatedByOwner('breedingUpdatedByOwner'),
  // The Owner marked a breeding unsuccessful for a sow assigned to this
  // Caretaker (breedingController.js's markUnsuccessful, via
  // notifyCaretaker) — only fires on the actual transition into
  // "unsuccessful", never a redundant repeated call.
  breedingUnsuccessfulByOwner('breedingUnsuccessfulByOwner'),
  // The Owner recorded a new breeding attempt (rebreed) on an existing,
  // previously-unsuccessful breeding for a sow assigned to this Caretaker
  // (breedingController.js's rebreed, via notifyCaretaker). Always fires on
  // a successful call — a rebreed always appends a new breeding attempt, so
  // there is no no-op case here.
  rebreedingRecordedByOwner('rebreedingRecordedByOwner'),
  // A caretaker recorded / planned / changed / removed vaccination,
  // medication or practice care (vaccinationRecordController.js, data.action)
  // — Owner-facing.
  careUpdatedByCaretaker('careUpdatedByCaretaker'),
  // The Owner turned this caretaker's Care Planning on or off
  // (caretakerController.js's setCarePermission, data.allowed).
  carePlanningChanged('carePlanningChanged'),
  // Guided pregnancy check: Day 18 / Day 38 reminders (Owner and the sow's
  // caretaker), and a caretaker's recorded check (Owner-facing).
  heatCheckDue('heatCheckDue'),
  secondHeatCheckDue('secondHeatCheckDue'),
  heatCheckRecorded('heatCheckRecorded'),
  // The window's last day, still not checked (data.round 1 / 2).
  heatCheckLastDay('heatCheckLastDay'),
  // A caretaker (with the Owner's switch on) decided a pregnancy — Owner-facing.
  pregnancyConfirmedByCaretaker('pregnancyConfirmedByCaretaker'),
  breedingUnsuccessfulByCaretaker('breedingUnsuccessfulByCaretaker'),
  // The Owner turned this caretaker's Decide Pregnancy on or off (data.allowed).
  pregnancyDecisionChanged('pregnancyDecisionChanged'),
  // My own planned vaccine / medication / practice (not a caretaker's task):
  // due today / overdue — Owner-facing (data.planId, name, sowNumber, dueDate).
  careDue('careDue'),
  careOverdue('careOverdue'),
  // A sow past her 2nd heat check window, still not decided (data.day) —
  // Owner-facing.
  pregnancyDecisionDue('pregnancyDecisionDue');

  const AppNotificationType(this.wire);

  final String wire;

  /// Rows written by the superseded Health Assessment Request system still
  /// exist; its "request completed" event is exactly "a caretaker submitted a
  /// Health Risk Assessment" (same sow/assessment ids), so it's read as that.
  static const Map<String, AppNotificationType> _legacyAliases = {
    'healthAssessmentRequestCompleted':
        AppNotificationType.healthAssessmentCreated,
  };

  static AppNotificationType? fromWire(String? value) {
    for (final type in AppNotificationType.values) {
      if (type.wire == value) return type;
    }
    return _legacyAliases[value];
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
    required this.caretakerId,
    required this.data,
    required this.read,
    required this.readAt,
    required this.createdAt,
    this.settled = false,
  });

  final String id;

  /// Null for a type this client doesn't recognise yet — such a notification
  /// is skipped when rendering rather than crashing the list.
  final AppNotificationType? type;

  final String? sowId;
  final String? breedingId;
  final String? taskId;
  final String? healthAssessmentId;

  /// Phase 12 — the specific caretakers/{id} relationship/invitation this
  /// notification refers to, when it has one (currently only
  /// [AppNotificationType.farmInvitation] sets it). Never null for that type;
  /// always null for every other type.
  final String? caretakerId;

  /// Plain interpolation values — e.g. `{'sowNumber': 'SW-001', 'days': 3}`.
  final Map<String, dynamic> data;

  final bool read;
  final DateTime? readAt;
  final DateTime? createdAt;

  /// Already dealt with (task done, decision made, sow archived…): no
  /// label, not in "To do". Set by the server.
  final bool settled;

  String? get sowNumber => data['sowNumber'] as String?;
  String? get taskTitle => data['taskTitle'] as String?;

  /// taskNoteAdded: the caretaker's note.
  String? get note => data['note'] as String?;
  int get days => (data['days'] as num?)?.toInt() ?? 0;
  String? get dueDate => data['dueDate'] as String?;

  /// Phase 12 — set on `farmInvitation` notifications.
  String? get farmName => data['farmName'] as String?;
  String? get invitationOwnerName => data['ownerName'] as String?;

  /// Phase 11 — "high" or "medium", set on `sowAttention` notifications so
  /// the client can render distinct copy per band (was implicitly "high"
  /// only before Phase 11 extended the backend to also cover medium).
  String? get riskLevel => data['riskLevel'] as String?;

  /// Phase 11 — the acting Caretaker's display name, set on all five
  /// Owner-notify-on-Caretaker-action types.
  String? get caretakerName => data['caretakerName'] as String?;
  int get assignedSowCount => (data['assignedSowCount'] as num?)?.toInt() ?? 0;

  /// Leave request: the farrowings the Owner gave them (no sow assignment).
  int get farrowingCount => (data['farrowingCount'] as num?)?.toInt() ?? 0;
  int get activeTaskCount => (data['activeTaskCount'] as num?)?.toInt() ?? 0;
  int get bornAlive => (data['bornAlive'] as num?)?.toInt() ?? 0;
  int get totalBorn => (data['totalBorn'] as num?)?.toInt() ?? 0;

  /// The caretaker an Owner-facing caretaker event is about
  /// (caretakerJoined / invitationDeclined / caretakerLeaveRequested carry it
  /// in `data`, not in the [caretakerId] column, which marks a Caretaker
  /// recipient). Null on rows created before it was added.
  String? get subjectCaretakerId => data['caretakerId'] as String?;

  /// Requirement 17 — set on `sowAssigned` notifications.
  String? get tagId => data['tagId'] as String?;

  /// `sowUnassigned`: how many of her open tasks moved with her (0 = none).
  int get movedTasks => (data['movedTasks'] as num?)?.toInt() ?? 0;

  /// `sowUnassigned` because the Owner archived her (she left the farm), and
  /// why: sold / culled / died / other (null: not given).
  bool get sowArchived => data['archived'] == true;
  String? get archiveReason => data['archiveReason'] as String?;

  /// Set on `removedFromFarm` — "leaveApproved" | "removedByOwner". (Reuses
  /// the existing `farmName` getter above, shared with `farmInvitation`.)
  String? get removalReason => data['reason'] as String?;

  /// careUpdatedByCaretaker: recorded / planned / changed / deleted, the
  /// care's name and how many (several plans added in a row).
  /// taskCompletedByOwner: the Owner completed a Health Assessment task by
  /// doing the assessment (sowNumber is set too).
  bool get viaAssessment => data['viaAssessment'] == true;

  String? get careAction => data['action'] as String?;
  String? get careName => data['name'] as String?;
  int get careCount => (data['count'] as num?)?.toInt() ?? 1;

  /// carePlanningChanged: whether Care Planning is now on.
  bool get carePlanningAllowed => data['allowed'] == true;

  /// heatCheckDue / secondHeatCheckDue: the window ("YYYY-MM-DD").
  String? get windowFrom => data['from'] as String?;
  String? get windowTo => data['to'] as String?;

  /// heatCheckRecorded: what the caretaker saw, on which day.
  String? get checkResult => data['result'] as String?;
  int get checkDay => (data['day'] as num?)?.toInt() ?? 0;

  /// careDue / careOverdue: the plan.
  String? get planId => data['planId'] as String?;

  /// heatCheckDue / secondHeatCheckDue / heatCheckLastDay: 1st or 2nd check.
  int get checkRound => (data['round'] as num?)?.toInt() ?? 1;

  /// Set on `breedingRecordedByOwner` — "YYYY-MM-DD", when known.
  String? get expectedFarrowingDate => data['expectedFarrowingDate'] as String?;

  factory AppNotification.fromJson(Map<String, dynamic> json) =>
      AppNotification(
        id: json['id'] as String? ?? '',
        type: AppNotificationType.fromWire(json['type'] as String?),
        sowId: json['sowId'] as String?,
        breedingId: json['breedingId'] as String?,
        taskId: json['taskId'] as String?,
        healthAssessmentId: json['healthAssessmentId'] as String?,
        caretakerId: json['caretakerId'] as String?,
        data: (json['data'] as Map<String, dynamic>?) ?? const {},
        read: json['read'] as bool? ?? false,
        readAt: json['readAt'] is String
            ? DateTime.tryParse(json['readAt'] as String)
            : null,
        createdAt: json['createdAt'] is String
            ? DateTime.tryParse(json['createdAt'] as String)
            : null,
        settled: json['settled'] as bool? ?? false,
      );

  AppNotification copyWith({bool? read}) => AppNotification(
    id: id,
    type: type,
    sowId: sowId,
    breedingId: breedingId,
    taskId: taskId,
    healthAssessmentId: healthAssessmentId,
    caretakerId: caretakerId,
    data: data,
    read: read ?? this.read,
    readAt: readAt,
    createdAt: createdAt,
    settled: settled,
  );
}

/// `GoRoute.extra` payload for a `/tasks` navigation that originated from a
/// task notification tap (Owner or Caretaker notification sheet). Carrying
/// this wrapper — rather than a bare `taskId` string — lets the Tasks screen
/// tell "opened from a task notification whose task is already gone"
/// ([taskId] null) apart from "opened some other way" (`extra` not this
/// type at all), so it can show a clear message in the first case instead of
/// silently doing nothing.
/// Opened from a care reminder (careDue / careOverdue): my Tasks screen,
/// that plan highlighted.
class CareNotificationLaunch {
  const CareNotificationLaunch(this.planId);

  final String? planId;
}

class TaskNotificationLaunch {
  const TaskNotificationLaunch(this.taskId);

  final String? taskId;
}

/// Opened from a heat check / decide-her-pregnancy reminder: Home on
/// Awaiting Check (or Needs Rebreeding when that's all that waits) — same as
/// Web. Not const: each tap is a new launch, so Home reacts even when it's
/// already open.
class AwaitingNotificationLaunch {
  AwaitingNotificationLaunch({this.highlightSowId});

  /// "View all sows" from a heat check task: this sow's card is outlined.
  final String? highlightSowId;
}

/// `GoRoute.extra` for `/` from a Calendar card ("Open in Breeding &
/// Farrowing"): just [sowId]'s card, in whichever list she's in; ← goes
/// back to the Calendar.
class GestationFocusLaunch {
  const GestationFocusLaunch({required this.sowId});

  final String sowId;
}

/// `GoRoute.extra` for `/tasks` from a Calendar card ("Open in Tasks"):
/// that task outlined (a caretaker's opens in their details); ← goes back
/// to the Calendar.
class CalendarTaskLaunch {
  const CalendarTaskLaunch(this.taskId);

  final String taskId;
}

/// Only the notifications this client can render: unknown types (null
/// [AppNotification.type]) are dropped rather than shown as something else.
List<AppNotification> knownNotifications(List<AppNotification> list) => [
  for (final n in list)
    if (n.type != null) n,
];

/// `GoRoute.extra` for a `/sow-condition` navigation from a health
/// notification (Health Assessment Created/Updated, Sow Attention): the
/// Health page focuses on [sowId] and opens assessment [assessmentId].
/// `GoRoute.extra` for `/sow-condition` from a Health Assessment task's
/// "Do Assessment" (Owner): that sow's Health Risk Assessment opens, and
/// saving it completes [taskId].
class HealthTaskLaunch {
  const HealthTaskLaunch({required this.sowId, required this.taskId});

  final String sowId;
  final String taskId;
}

/// `GoRoute.extra` for `/sow-condition` from Sow Details' care card ("Open
/// in Health"): opens the Vaccination, Medication, & Practice tab on [sowId].
class HealthVaccinationLaunch {
  const HealthVaccinationLaunch({
    required this.sowId,
    this.highlightRecordId,
    this.focused = false,
  });

  final String sowId;

  /// Opened from her Sows in Gestation card: just her (no Select Sow), with
  /// the way back and "View all sows".
  final bool focused;

  /// Opened for one plan (Tasks → "Open in Vaccination & Care"): that plan,
  /// outlined; ← goes back.
  final String? highlightRecordId;
}

/// `GoRoute.extra` for `/sow-condition` from "View all sows" on a one-sow
/// view: the Health page itself, with her card outlined (same as a heat
/// check's "View all sows" → Awaiting Check).
class HealthHighlightLaunch {
  const HealthHighlightLaunch({required this.sowId});

  final String sowId;
}

class HealthNotificationLaunch {
  const HealthNotificationLaunch({required this.sowId, this.assessmentId});

  final String sowId;
  final String? assessmentId;
}

/// `GoRoute.extra` for a `/caretaker` navigation from a notification about
/// one caretaker: opens that caretaker's details (focused on [taskId] when a
/// task notification was forwarded here from Tasks), or — for a leave
/// request ([reviewLeave]) — the existing leave review while still pending.
class CaretakerNotificationLaunch {
  const CaretakerNotificationLaunch({
    required this.caretakerId,
    this.taskId,
    this.reviewLeave = false,
  });

  final String caretakerId;
  final String? taskId;
  final bool reviewLeave;
}

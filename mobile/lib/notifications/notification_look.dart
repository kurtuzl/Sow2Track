import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import '../shared/widgets/rise_in.dart';
import 'package:intl/intl.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../models/notification.dart';
import '../shared/widgets/health_icon.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/pig_icons.dart';

// What a notification looks like — the same design as Web
// (`NotificationItem.tsx`, `notificationStyle.ts`):
// • the icon says WHAT it's about, in its own colour — the same as on Tasks
//   and the Calendar (a Farm Task is always cyan, care always pink);
// • a small word label only when it still needs acting on (Overdue, Due
//   today, Due soon, Action needed) — it follows TODAY, and goes away once
//   read or already dealt with;
// • the caretaker's name after a teal initial, the sow's after a pink pig;
// • grouped Today / Yesterday / Earlier, with All / Unread / To do tabs.

enum NotifColour { farm, health, heat, care, sow, litter, people }

enum NotifUrgency { overdue, dueToday, dueSoon, actionNeeded }

enum NotifKind { farm, health, heat, vaccine, medication, practice }

const Map<NotifColour, (Color, Color)> _colours = {
  NotifColour.farm: (AppColors.cyan50, AppColors.cyan700),
  NotifColour.health: (AppColors.emerald100, AppColors.emerald800),
  NotifColour.heat: (AppColors.amber50, AppColors.amber700),
  NotifColour.care: (AppColors.pink50, AppColors.pink700),
  NotifColour.sow: (AppColors.emerald50, AppColors.emerald700),
  NotifColour.litter: (AppColors.pink50, AppColors.pink700),
  NotifColour.people: (AppColors.neutral100, AppColors.neutral600),
};

const Map<NotifUrgency, (String, Color, Color, Color)> _urgency = {
  // label key, background, border, text
  NotifUrgency.overdue: (
    'notifLabelOverdue',
    AppColors.red50,
    AppColors.red200,
    AppColors.red700,
  ),
  NotifUrgency.dueToday: (
    'notifLabelDueToday',
    AppColors.amber50,
    AppColors.amber200,
    AppColors.amber800,
  ),
  NotifUrgency.dueSoon: (
    'notifLabelDueSoon',
    AppColors.amber50,
    AppColors.amber200,
    AppColors.amber800,
  ),
  NotifUrgency.actionNeeded: (
    'notifLabelActionNeeded',
    AppColors.amber50,
    AppColors.amber200,
    AppColors.amber800,
  ),
};

NotifKind _careKind(String? category) => switch (category) {
  'medication' => NotifKind.medication,
  'practice' => NotifKind.practice,
  _ => NotifKind.vaccine,
};

/// Which kind of task it's about (Farm Task, Health Assessment, Heat Check,
/// a vaccine / medicine / practice).
NotifKind notificationTaskKind(AppNotification n) {
  final action = n.data['taskAction'] as String?;
  final category = n.data['taskCategory'] as String?;
  if (action == 'health_assessment' || category == 'health-monitoring') {
    return NotifKind.health;
  }
  if (action == 'heat_check' || category == 'heat-check') return NotifKind.heat;
  if (action == 'vaccination_record' || category == 'vaccination') {
    return _careKind(n.data['careCategory'] as String?);
  }
  return NotifKind.farm;
}

LucideGlyph _kindGlyph(NotifKind k) => switch (k) {
  NotifKind.farm => Lucide.clipboardList,
  NotifKind.health => healthGlyph,
  NotifKind.heat => Lucide.clipboardCheck,
  NotifKind.vaccine => Lucide.syringe,
  NotifKind.medication => Lucide.pill,
  NotifKind.practice => Lucide.hand,
};

NotifColour _kindColour(NotifKind k) => switch (k) {
  NotifKind.farm => NotifColour.farm,
  NotifKind.health => NotifColour.health,
  NotifKind.heat => NotifColour.heat,
  _ => NotifColour.care,
};

String _kindLabelKey(NotifKind k) => switch (k) {
  NotifKind.farm => 'kindFarmTask',
  NotifKind.health => 'kindHealthCheck',
  NotifKind.heat => 'kindHeatCheck',
  NotifKind.vaccine => 'vaccineCategory',
  NotifKind.medication => 'medicationCategory',
  NotifKind.practice => 'practiceCategory',
};

/// The background / icon colours of a [NotifColour] (Recent Activity uses
/// them too).
(Color, Color) notifColours(NotifColour c) => _colours[c]!;

typedef NotifLook = ({
  LucideGlyph glyph,
  NotifColour colour,
  NotifUrgency? urgency,
});

String _day(DateTime d) => DateFormat('yyyy-MM-dd').format(d);

/// When it's due: a heat check's window, a due date, or the day it was sent
/// + "in N days".
({String from, String to})? _dueWindow(AppNotification n) {
  final from = n.data['from'] as String?, to = n.data['to'] as String?;
  if (from != null && to != null) return (from: from, to: to);
  final due = n.dueDate;
  if (due != null) return (from: due, to: due);
  final days = n.data['days'];
  final sent = n.createdAt?.toLocal();
  if (days is num && sent != null) {
    final d = _day(DateTime(sent.year, sent.month, sent.day + days.toInt()));
    return (from: d, to: d);
  }
  return null;
}

/// Icon, its colour, and the word label (when it still needs acting on) —
/// for both the Owner's and the caretaker's notifications. The label follows
/// today ([now]): before → Due soon; on the day / within the window → Due
/// today; after → Overdue.
NotifLook notificationLook(AppNotification n, {DateTime? now}) {
  final base = _baseLook(n);
  final u = base.urgency;
  // Already dealt with (or just news): no label. Reading it doesn't clear it
  // — "Mark all as read" must never hide overdue work.
  if (n.settled || u == null) {
    return (glyph: base.glyph, colour: base.colour, urgency: null);
  }
  if (u == NotifUrgency.actionNeeded) return base;
  final due = _dueWindow(n);
  if (due == null) return base;
  final today = _day(now ?? DateTime.now());
  final urgency = today.compareTo(due.from) < 0
      ? NotifUrgency.dueSoon
      : today.compareTo(due.to) > 0 || notifPastDueTime(n, now: now)
      ? NotifUrgency.overdue
      : NotifUrgency.dueToday;
  return (glyph: base.glyph, colour: base.colour, urgency: urgency);
}

/// A health check heads-up shows her risk ("High risk" / "Medium risk") —
/// information, not "Action needed". None once a newer check says she's fine.
String? notifRiskLabelOf(AppNotification n) {
  if (n.type != AppNotificationType.sowAttention || n.settled) return null;
  return n.riskLevel == 'medium' ? 'medium' : 'high';
}

/// Due today, and its time ("09:00") has passed — Overdue, the same moment
/// the Tasks page says so.
bool notifPastDueTime(AppNotification n, {DateTime? now}) {
  final time = n.data['dueTime'] as String?;
  final due = _dueWindow(n);
  final at = now ?? DateTime.now();
  if (time == null || time.length < 5 || due == null || due.to != _day(at)) {
    return false;
  }
  final hhmm =
      '${at.hour.toString().padLeft(2, '0')}:${at.minute.toString().padLeft(2, '0')}';
  return hhmm.compareTo(time.substring(0, 5)) >= 0;
}

/// The "Due today" tab: due today, or a decision waiting now.
bool notifDueTodayTab(AppNotification n, {DateTime? now}) {
  final u = notificationLook(n, now: now).urgency;
  return u == NotifUrgency.dueToday || u == NotifUrgency.actionNeeded;
}

/// The "Overdue" tab.
bool notifOverdueTab(AppNotification n, {DateTime? now}) =>
    notificationLook(n, now: now).urgency == NotifUrgency.overdue;

/// Owner side: what a caretaker did (the "Caretaker" tab).
bool notifFromCaretaker(AppNotification n) =>
    n.data['byOwner'] != true && (n.caretakerName ?? '').isNotEmpty;

/// Caretaker side: what the Owner assigned or did (the "Owner" tab).
bool notifFromOwner(AppNotification n) {
  if (n.data['byOwner'] == true) return true;
  if ((n.type?.wire ?? '').endsWith('ByOwner')) return true;
  return const {
    AppNotificationType.taskAssigned,
    AppNotificationType.taskUnassigned,
    AppNotificationType.sowAssigned,
    AppNotificationType.sowUnassigned,
    AppNotificationType.farrowingHandedOver,
    AppNotificationType.farrowingTakenBack,
    AppNotificationType.carePlanningChanged,
    AppNotificationType.pregnancyDecisionChanged,
    AppNotificationType.leaveRequestDeclined,
    AppNotificationType.removedFromFarm,
    AppNotificationType.farmInvitation,
  }.contains(n.type);
}

/// "Sow attention" text — with who checked her, when known.
String notifSowAttentionText(BuildContext context, AppNotification n) {
  final by = n.data['checkedBy'] as String?;
  final sow = n.sowNumber ?? '';
  if (by != null && by.isNotEmpty) {
    return context.t(
      n.riskLevel == 'medium'
          ? 'notifSowAttentionByBodyMedium'
          : 'notifSowAttentionByBody',
      {'name': by, 'sow': sow},
    );
  }
  return context.t(
    n.riskLevel == 'medium'
        ? 'notifSowAttentionBodyMedium'
        : 'notifSowAttentionBody',
    {'sow': sow},
  );
}

/// Who did it: the caretaker's name, or the Owner's (care / a heat check the
/// Owner did on the caretaker's sow).
String notifActorName(AppNotification n) =>
    (n.data['byOwner'] == true ? n.data['ownerName'] as String? : null) ??
    n.caretakerName ??
    '';

/// Care given / planned / changed / removed / back to not done.
String notifCareText(BuildContext context, AppNotification n) {
  final values = <String, Object>{
    'name': notifActorName(n),
    'care': n.careName ?? '',
    'sow': n.sowNumber ?? '',
    'n': n.careCount,
  };
  return context.t(switch (n.careAction) {
    'cleaned' => 'notifPenCleanedBody',
    'moved' => 'notifPenMovedBody',
    'recorded' => 'notifCareRecordedBody',
    'changed' => 'notifCareChangedBody',
    'deleted' => 'notifCareDeletedBody',
    'undone' => 'notifCareUndoneBody',
    _ => n.careCount > 1 ? 'notifCarePlannedManyBody' : 'notifCarePlannedBody',
  }, values);
}

/// What was seen at a heat check / scan, and who saw it.
String notifHeatCheckText(BuildContext context, AppNotification n) => context.t(
  switch (n.checkResult) {
    'heat' => 'notifHeatCheckRecordedHeat',
    'pregnant' => 'notifScanRecordedPregnant',
    'not-pregnant' => 'notifScanRecordedNotPregnant',
    _ => 'notifHeatCheckRecordedNoHeat',
  },
  {'name': notifActorName(n), 'sow': n.sowNumber ?? '', 'day': n.checkDay},
);

NotifLook _baseLook(AppNotification n) {
  final tk = notificationTaskKind(n);
  final ck = _careKind(n.data['category'] as String?);
  final task = (glyph: _kindGlyph(tk), colour: _kindColour(tk));
  final care = (glyph: _kindGlyph(ck), colour: NotifColour.care);
  final sow = pigGlyph(PigIconKind.sow);
  final days = n.days;
  NotifLook look(LucideGlyph g, NotifColour c, [NotifUrgency? u]) =>
      (glyph: g, colour: c, urgency: u);
  switch (n.type) {
    case AppNotificationType.farrowingReminder:
      return look(
        sow,
        NotifColour.sow,
        days < 0
            ? NotifUrgency.overdue
            : days == 0
            ? NotifUrgency.dueToday
            : NotifUrgency.dueSoon,
      );
    case AppNotificationType.taskReminder:
      return look(
        task.glyph,
        task.colour,
        days <= 0 ? NotifUrgency.dueToday : NotifUrgency.dueSoon,
      );
    case AppNotificationType.taskOverdue:
      return look(task.glyph, task.colour, NotifUrgency.overdue);
    case AppNotificationType.sowAttention:
      // A heads-up, not a job: its risk shows instead of "Action needed".
      return look(healthGlyph, NotifColour.health);
    case AppNotificationType.caretakerJoined:
      return look(Lucide.users, NotifColour.people);
    case AppNotificationType.invitationDeclined:
      return look(Lucide.mailX, NotifColour.people);
    case AppNotificationType.caretakerAccountDeleted:
      return look(Lucide.userMinus, NotifColour.people);
    case AppNotificationType.caretakerLeaveRequested:
      return look(Lucide.logOut, NotifColour.people, NotifUrgency.actionNeeded);
    case AppNotificationType.farmInvitation:
      return look(Lucide.mail, NotifColour.people, NotifUrgency.actionNeeded);
    case AppNotificationType.leaveRequestDeclined:
      return look(Lucide.logOut, NotifColour.people);
    case AppNotificationType.removedFromFarm:
      return look(Lucide.userMinus, NotifColour.people);
    case AppNotificationType.taskAssigned:
    case AppNotificationType.taskCompleted:
    case AppNotificationType.taskNoteAdded:
    case AppNotificationType.taskCompletedByOwner:
    case AppNotificationType.taskReopened:
    case AppNotificationType.taskReopenedByOwner:
    case AppNotificationType.taskCreated:
    case AppNotificationType.taskEdited:
    case AppNotificationType.taskEditedByOwner:
    case AppNotificationType.taskDeleted:
    case AppNotificationType.taskDeletedByOwner:
    case AppNotificationType.taskUnassigned:
      return look(task.glyph, task.colour);
    case AppNotificationType.litterEndRecorded:
    case AppNotificationType.farrowingRecorded:
    case AppNotificationType.farrowingRecordedByOwner:
      return look(pigGlyph(PigIconKind.sowWithPiglet), NotifColour.litter);
    case AppNotificationType.farrowingHandedOver:
      return look(sow, NotifColour.sow, NotifUrgency.actionNeeded);
    case AppNotificationType.healthAssessmentCreated:
    case AppNotificationType.healthAssessmentUpdated:
    case AppNotificationType.healthAssessmentCreatedByOwner:
    case AppNotificationType.healthAssessmentUpdatedByOwner:
    case AppNotificationType.healthAssessmentDeletedByOwner:
      return look(healthGlyph, NotifColour.health);
    case AppNotificationType.careUpdatedByCaretaker:
      return switch (n.careAction) {
        'cleaned' => look(Lucide.droplets, NotifColour.care),
        'moved' => look(Lucide.fence, NotifColour.care),
        _ => look(care.glyph, care.colour),
      };
    case AppNotificationType.carePlanningChanged:
      return look(Lucide.syringe, NotifColour.care);
    case AppNotificationType.heatCheckDue:
    case AppNotificationType.secondHeatCheckDue:
    case AppNotificationType.heatCheckLastDay:
      return look(
        Lucide.clipboardCheck,
        NotifColour.heat,
        NotifUrgency.dueToday,
      );
    case AppNotificationType.heatCheckRecorded:
      return look(Lucide.clipboardCheck, NotifColour.heat);
    case AppNotificationType.breedingUnsuccessfulByCaretaker:
    case AppNotificationType.breedingUnsuccessfulByOwner:
      return look(Lucide.heartCrack, NotifColour.sow);
    case AppNotificationType.careDue:
      return look(care.glyph, care.colour, NotifUrgency.dueToday);
    case AppNotificationType.careOverdue:
      return look(care.glyph, care.colour, NotifUrgency.overdue);
    case AppNotificationType.pregnancyDecisionDue:
      return look(sow, NotifColour.sow, NotifUrgency.actionNeeded);
    case AppNotificationType.sowAssigned:
    case AppNotificationType.sowUnassigned:
    case AppNotificationType.farrowingTakenBack:
    case AppNotificationType.breedingRecordedByOwner:
    case AppNotificationType.pregnancyConfirmedByOwner:
    case AppNotificationType.pregnancyConfirmedByCaretaker:
    case AppNotificationType.gestationReopenedByOwner:
    case AppNotificationType.breedingRemovedByOwner:
    case AppNotificationType.breedingUpdatedByOwner:
    case AppNotificationType.rebreedingRecordedByOwner:
    case AppNotificationType.pregnancyDecisionChanged:
      return look(sow, NotifColour.sow);
    case null:
      return look(Lucide.bell, NotifColour.people);
  }
}

/// "To do": still needs doing (has a label), read or not.
bool notificationToDo(AppNotification n, {DateTime? now}) =>
    notificationLook(n, now: now).urgency != null;

/// The red badge: how many things need you — a caretaker's repeated leave
/// requests count once. Same as Web.
int notificationToDoCount(Iterable<AppNotification> list) {
  final leaveFrom = <String>{};
  var n = 0;
  for (final item in list) {
    if (!notificationToDo(item)) continue;
    if (item.type == AppNotificationType.caretakerLeaveRequested &&
        !leaveFrom.add(item.caretakerName ?? '')) {
      continue;
    }
    n++;
  }
  return n;
}

/// Task and care notifications say which kind and what happened, e.g.
/// "Farm Task overdue", "Medication given". Null: the type's own title.
String? notificationKindTitle(BuildContext context, AppNotification n) {
  final kind = context.t(_kindLabelKey(notificationTaskKind(n)));
  final care = context.t(
    _kindLabelKey(_careKind(n.data['category'] as String?)),
  );
  String k(String key, String v) => context.t(key, {'kind': v});
  return switch (n.type) {
    AppNotificationType.taskReminder => k('notifTitleUpcoming', kind),
    AppNotificationType.taskOverdue => k('notifTitleOverdue', kind),
    AppNotificationType.taskCompleted ||
    AppNotificationType.taskCompletedByOwner => k('notifTitleDone', kind),
    AppNotificationType.taskNoteAdded => k('notifTitleNote', kind),
    AppNotificationType.taskReopened ||
    AppNotificationType.taskReopenedByOwner => k('notifTitleReopened', kind),
    AppNotificationType.taskCreated ||
    AppNotificationType.taskAssigned => k('notifTitleNew', kind),
    AppNotificationType.taskEdited ||
    AppNotificationType.taskEditedByOwner => k('notifTitleChanged', kind),
    AppNotificationType.taskDeleted ||
    AppNotificationType.taskDeletedByOwner => k('notifTitleDeleted', kind),
    AppNotificationType.healthAssessmentCreated => k(
      'notifTitleDone',
      context.t('kindHealthCheck'),
    ),
    // A caretaker wrote what was done (only that changed).
    AppNotificationType.healthAssessmentUpdated
        when (n.data['actionTaken'] as String? ?? '').isNotEmpty =>
      context.t('notifTitleActionWritten'),
    AppNotificationType.healthAssessmentUpdated => k(
      'notifTitleChanged',
      context.t('kindHealthCheck'),
    ),
    AppNotificationType.careDue => k('notifTitleDueToday', care),
    AppNotificationType.careOverdue => k('notifTitleOverdue', care),
    AppNotificationType.careUpdatedByCaretaker => switch (n.careAction) {
      'cleaned' => context.t('notifTitlePenCleaned'),
      'moved' => context.t('notifTitlePenMoved'),
      'recorded' => k('notifTitleGiven', care),
      'changed' => k('notifTitleChanged', care),
      'deleted' => k('notifTitleRemoved', care),
      'undone' => k('notifTitleReopened', care),
      _ => k('notifTitlePlanned', care),
    },
    _ => null,
  };
}

/// One title style everywhere: "Farm task overdue", "Leave request".
String sentenceCase(String text) => text.isEmpty
    ? text
    : text[0].toUpperCase() + text.substring(1).toLowerCase();

// ── The text follows today too (same as Web) ───────────────────────────

int _dayNumber(DateTime d) =>
    DateTime.utc(d.year, d.month, d.day).millisecondsSinceEpoch ~/ 86400000;

DateTime? _isoDay(String? iso) {
  if (iso == null || iso.length < 10) return null;
  return DateTime.tryParse(iso.substring(0, 10));
}

/// "Due in N days" as of TODAY (the number was counted on the day it was
/// sent) — negative once it has passed.
int notifDaysNow(AppNotification n, {DateTime? now}) {
  final sent = n.createdAt?.toLocal();
  if (sent == null) return n.days;
  return n.days - (_dayNumber(now ?? DateTime.now()) - _dayNumber(sent));
}

/// The due date of a "due in N days" reminder, as `YYYY-MM-DD`.
String? notifDueDate(AppNotification n) {
  final sent = n.createdAt?.toLocal();
  if (sent == null) return null;
  return _day(DateTime(sent.year, sent.month, sent.day + n.days));
}

/// "Oct 15" — with the year only when it isn't this year.
String notifShortDay(String? iso, {DateTime? now}) {
  final d = _isoDay(iso);
  if (d == null) return iso ?? '';
  return d.year == (now ?? DateTime.now()).year
      ? DateFormat('MMM d').format(d)
      : DateFormat('MMM d, yyyy').format(d);
}

/// "today", "yesterday", "tomorrow", "3 days ago", else "Oct 2".
String notifRelDay(BuildContext context, String? iso, {DateTime? now}) {
  final d = _isoDay(iso);
  if (d == null) return iso ?? '';
  final diff = _dayNumber(now ?? DateTime.now()) - _dayNumber(d);
  if (diff == 0) return context.t('notifDayToday');
  if (diff == 1) return context.t('notifDayYesterday');
  if (diff == -1) return context.t('notifDayTomorrow');
  if (diff > 1 && diff < 7) return context.t('notifDaysAgo', {'n': diff});
  return context.t('notifOnDate', {'date': notifShortDay(iso, now: now)});
}

// ── Neat: the same news grouped, old news tucked away ──────────────────

/// Same kind, same person (and the same day group): one row, "Show N more".
/// Nothing else that needs acting on — except overdue care of the same day
/// (one row, not one each) and a caretaker's repeated leave requests (the
/// newest; the rest under "Show N more"). Same as Web.
String? notificationGroupKey(AppNotification n) {
  if (n.type == AppNotificationType.careOverdue) return 'careOverdue';
  if (n.type == AppNotificationType.caretakerLeaveRequested) return 'leave|${n.caretakerName ?? ''}';
  if (_baseLook(n).urgency != null) return null;
  // Each sick-sow heads-up stays on its own row.
  if (n.type == AppNotificationType.sowAttention) return null;
  return [
    n.type?.name ?? '',
    n.caretakerName ?? '',
    notificationTaskKind(n).name,
    n.careAction ?? '',
    n.data['category'] ?? '',
  ].join('|');
}

typedef NotifNewsGroup = ({AppNotification lead, List<AppNotification> rest});

/// Newest first stays newest first; each group sits where its newest is.
List<NotifNewsGroup> groupNews(List<AppNotification> items) {
  final groups = <NotifNewsGroup>[];
  final byKey = <String, NotifNewsGroup>{};
  for (final n in items) {
    final key = notificationGroupKey(n);
    final found = key == null ? null : byKey[key];
    if (found != null) {
      found.rest.add(n);
      continue;
    }
    final group = (lead: n, rest: <AppNotification>[]);
    groups.add(group);
    if (key != null) byKey[key] = group;
  }
  return groups;
}

/// Older than 30 days — behind "Show older".
bool notificationIsOld(AppNotification n, {DateTime? now}) {
  final sent = n.createdAt?.toLocal();
  return sent != null &&
      _dayNumber(now ?? DateTime.now()) - _dayNumber(sent) > 30;
}

// ── Filter: one sow / one caretaker ──────────────────────────────────────

/// Tap a sow / caretaker name: only their notifications.
typedef NotifNameFilter = ({bool sow, String name});

bool notifMatchesName(AppNotification n, NotifNameFilter f) =>
    f.sow ? n.sowNumber == f.name : n.caretakerName == f.name;

/// Lets a name in a row's text set the list's "Showing: …" filter.
class NotifNamePicker extends InheritedWidget {
  const NotifNamePicker({
    super.key,
    required this.onPick,
    required super.child,
  });

  final ValueChanged<NotifNameFilter> onPick;

  static ValueChanged<NotifNameFilter>? of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<NotifNamePicker>()?.onPick;

  @override
  bool updateShouldNotify(NotifNamePicker old) => old.onPick != onPick;
}

enum NotifGroup { today, yesterday, earlier }

NotifGroup notificationGroup(AppNotification n, [DateTime? now]) {
  final at = n.createdAt?.toLocal();
  if (at == null) return NotifGroup.earlier;
  final today = DateUtils.dateOnly(now ?? DateTime.now());
  final day = DateUtils.dateOnly(at);
  if (day == today) return NotifGroup.today;
  if (day == today.subtract(const Duration(days: 1))) {
    return NotifGroup.yesterday;
  }
  return NotifGroup.earlier;
}

/// One notification, the same layout as Web.
class NotificationRowView extends StatelessWidget {
  const NotificationRowView({
    super.key,
    required this.notification,
    required this.title,
    required this.body,
    required this.onTap,
    this.withDate = true,
    this.owner,
  });

  final AppNotification notification;
  final String title;
  final String body;
  final VoidCallback onTap;

  /// The Owner's name (caretaker side): after a green circle, in bold.
  final String? owner;

  /// Show the date next to the time (not needed under Today / Yesterday).
  final bool withDate;

  /// "4:01 PM" under Today / Yesterday, "Oct 14" under Earlier — one width.
  String _time(BuildContext context) {
    final at = notification.createdAt?.toLocal();
    if (at == null) return '';
    return withDate
        ? DateFormat('MMM d').format(at)
        : DateFormat('h:mm a').format(at);
  }

  @override
  Widget build(BuildContext context) {
    final look = notificationLook(notification);
    final (bg, fg) = _colours[look.colour]!;
    final unread = !notification.read;
    final risk = notifRiskLabelOf(notification);
    final label = look.urgency != null
        ? _urgency[look.urgency]!
        : risk == 'high'
        ? (
            'notifLabelHighRisk',
            AppColors.red50,
            AppColors.red200,
            AppColors.red700,
          )
        : risk == 'medium'
        ? (
            'notifLabelMediumRisk',
            AppColors.amber50,
            AppColors.amber200,
            AppColors.amber800,
          )
        : null;
    // A light tint while it still needs acting on — red when overdue, amber
    // otherwise; gone (like the label) once read or dealt with.
    final tint = switch (look.urgency) {
      null => Colors.transparent,
      NotifUrgency.overdue => AppColors.red50,
      _ => AppColors.amber50,
    };
    return Material(
      key: Key('notificationTint-${look.urgency?.name ?? 'none'}'),
      color: tint,
      child: InkWell(
        key: Key('notification-${notification.id}'),
        onTap: onTap,
        child: Stack(
          children: [
            // Unread: one green bar on the left.
            if (unread)
              Positioned(
                left: 0,
                top: 12,
                bottom: 12,
                child: Container(
                  key: const Key('notificationUnreadBar'),
                  width: 3,
                  decoration: const BoxDecoration(
                    color: AppColors.emerald600,
                    borderRadius: BorderRadius.horizontal(
                      right: Radius.circular(3),
                    ),
                  ),
                ),
              ),
            Container(
              // Every row at least this tall, so short ones don't look squeezed.
              constraints: const BoxConstraints(minHeight: 68),
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Every icon the same size, in the same round tile.
                  Container(
                    width: 36,
                    height: 36,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: bg,
                      shape: BoxShape.circle,
                    ),
                    child: LucideIcon(look.glyph, size: 18, color: fg),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Text(
                                sentenceCase(title),
                                // One line — a long title ends with "…".
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 14,
                                  height: 1.3,
                                  fontWeight: unread
                                      ? FontWeight.w600
                                      : FontWeight.w500,
                                  color: AppColors.neutral900,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            if (label != null) ...[
                              Container(
                                key: Key(
                                  'notificationLabel-${look.urgency?.name ?? risk}',
                                ),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 7,
                                  vertical: 1,
                                ),
                                decoration: BoxDecoration(
                                  color: label.$2,
                                  border: Border.all(color: label.$3),
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  context.t(label.$1),
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: label.$4,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 6),
                            ],
                            // The time in one fixed column, so all times line up.
                            SizedBox(
                              width: 52,
                              child: Padding(
                                padding: const EdgeInsets.only(top: 2),
                                child: Text(
                                  _time(context),
                                  key: const Key('notificationTime'),
                                  textAlign: TextAlign.right,
                                  maxLines: 1,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: AppColors.neutral400,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 3),
                        NotificationBodyText(
                          body: body,
                          caretaker:
                              notification.caretakerName ??
                              notification.data['checkedBy'] as String?,
                          owner: owner,
                          sow: notification.sowNumber,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A caretaker's notification names the Owner: "The Owner deleted …" →
/// "Juan deleted …" (Tagalog: "ng May-ari" → "ni Juan", "ang May-ari" →
/// "si Juan"). No name: unchanged.
String withOwnerName(String body, String? owner) {
  final name = owner?.trim() ?? '';
  if (name.isEmpty) return body;
  return body
      .replaceAll(RegExp(r'\b[Tt]he Owner\b'), name)
      .replaceAll(RegExp(r'\bng May-ari\b'), 'ni $name')
      .replaceAll(RegExp(r'\bang May-ari\b'), 'si $name')
      .replaceAll(RegExp(r'\bAng May-ari\b'), 'Si $name');
}

/// The description, with who and which sow standing out: the caretaker in
/// bold after a small teal circle with their initial, the sow in bold after
/// a small pink pig badge (like the logo).
class NotificationBodyText extends StatefulWidget {
  const NotificationBodyText({
    super.key,
    required this.body,
    this.caretaker,
    this.owner,
    this.sow,
  });

  final String body;
  final String? caretaker;

  /// The Owner: a green circle with the initial (a caretaker is teal).
  final String? owner;
  final String? sow;

  @override
  State<NotificationBodyText> createState() => _NotificationBodyTextState();
}

class _NotificationBodyTextState extends State<NotificationBodyText> {
  final List<TapGestureRecognizer> _taps = [];

  void _clearTaps() {
    for (final r in _taps) {
      r.dispose();
    }
    _taps.clear();
  }

  @override
  void dispose() {
    _clearTaps();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final body = widget.body;
    final caretaker = widget.caretaker;
    final owner = widget.owner;
    final sow = widget.sow;
    // Tap a sow / caretaker name: only theirs (not the row's own tap).
    final onPick = NotifNamePicker.of(context);
    _clearTaps();
    TapGestureRecognizer? tap(NotifNameFilter f) {
      if (onPick == null) return null;
      final r = TapGestureRecognizer()..onTap = () => onPick(f);
      _taps.add(r);
      return r;
    }

    const base = TextStyle(
      fontSize: 13,
      height: 1.45,
      color: AppColors.neutral600,
    );
    const bold = TextStyle(
      fontWeight: FontWeight.w600,
      color: AppColors.neutral900,
    );
    final names =
        [
            caretaker,
            owner,
            sow,
          ].whereType<String>().where((n) => n.trim().isNotEmpty).toList()
          ..sort((a, b) => b.length.compareTo(a.length));
    // A task / care name in quotes is a little darker, so it reads as a name.
    final pattern = RegExp([...names.map(RegExp.escape), r'"[^"]+"'].join('|'));
    final spans = <InlineSpan>[];
    var at = 0;
    Widget badge(Widget child, Color colour, Key key) => Container(
      key: key,
      width: 18,
      height: 18,
      margin: const EdgeInsets.only(right: 4),
      alignment: Alignment.center,
      decoration: BoxDecoration(color: colour, shape: BoxShape.circle),
      child: child,
    );
    // Only the first mention of each name gets its badge.
    final seen = <String>{};
    for (final m in pattern.allMatches(body)) {
      final name = m.group(0)!;
      if (name.length > 2 && name.startsWith('"') && name.endsWith('"')) {
        if (m.start > at) {
          spans.add(TextSpan(text: body.substring(at, m.start)));
        }
        spans.add(
          TextSpan(
            text: name,
            style: const TextStyle(
              fontWeight: FontWeight.w500,
              color: AppColors.neutral800,
            ),
          ),
        );
        at = m.end;
        continue;
      }
      if (!seen.add(name)) continue;
      if (m.start > at) spans.add(TextSpan(text: body.substring(at, m.start)));
      final isOwner = name == owner;
      final isCaretaker = !isOwner && name == caretaker;
      Widget initial(Color colour, Key key) => badge(
        Text(
          name.trim().characters.first.toUpperCase(),
          style: const TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w700,
            color: AppColors.white,
          ),
        ),
        colour,
        key,
      );
      spans.add(
        WidgetSpan(
          alignment: PlaceholderAlignment.middle,
          child: isCaretaker
              ? initial(
                  AppColors.teal600,
                  const Key('notificationCaretakerInitial'),
                )
              : isOwner
              ? initial(
                  AppColors.emerald600,
                  const Key('notificationOwnerInitial'),
                )
              : badge(
                  PigIcon(PigIconKind.sow, size: 12, color: AppColors.pink600),
                  AppColors.pink100,
                  const Key('notificationSowBadge'),
                ),
        ),
      );
      spans.add(
        TextSpan(
          text: name,
          style: bold,
          recognizer: isOwner ? null : tap((sow: !isCaretaker, name: name)),
        ),
      );
      // The Owner's role in plain words: "Juan (Owner)". (On the Owner's
      // side everyone named is a caretaker — no word needed.)
      if (isOwner) {
        spans.add(TextSpan(text: ' (${context.t('roleOwnerWord')})'));
      }
      at = m.end;
    }
    if (at < body.length) spans.add(TextSpan(text: body.substring(at)));
    return Text.rich(
      TextSpan(style: base, children: spans),
      maxLines: 2,
      overflow: TextOverflow.ellipsis,
    );
  }
}

/// The list: All / Unread / Needs you, grouped Today / Yesterday / Earlier.
class NotificationListView extends StatefulWidget {
  const NotificationListView({
    super.key,
    required this.notifications,
    required this.rowBuilder,
    this.ownerSide = true,
  });

  final List<AppNotification> notifications;
  final Widget Function(AppNotification notification, bool withDate) rowBuilder;

  /// The 4th tab: "Caretaker" (what caretakers did) on the Owner's side,
  /// "Owner" (what the Owner assigned or did) on the caretaker's.
  final bool ownerSide;

  @override
  State<NotificationListView> createState() => _NotificationListViewState();
}

// Simple: everything, what's due today (or waiting for a decision), what's
// late, and what the other person did.
enum _Tab { all, dueToday, overdue, other }

class _NotificationListViewState extends State<NotificationListView> {
  _Tab _tab = _Tab.all;
  NotifNameFilter? _byName;

  bool _inTab(_Tab tab, AppNotification n) => switch (tab) {
    _Tab.all => true,
    _Tab.dueToday => notifDueTodayTab(n),
    _Tab.overdue => notifOverdueTab(n),
    _Tab.other => widget.ownerSide ? notifFromCaretaker(n) : notifFromOwner(n),
  };
  final Set<String> _open = {};
  bool _showOlder = false;

  Widget _toggle(BuildContext context, NotifNewsGroup group) {
    final open = _open.contains(group.lead.id);
    return Padding(
      padding: const EdgeInsets.only(left: 68, bottom: 6),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton(
          key: Key('notificationGroupToggle-${group.lead.id}'),
          onPressed: () => setState(() {
            if (!_open.remove(group.lead.id)) _open.add(group.lead.id);
          }),
          style: TextButton.styleFrom(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            minimumSize: const Size(0, 28),
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            foregroundColor: AppColors.emerald700,
            textStyle: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
            ),
          ),
          child: Text(
            open
                ? context.t('notifShowLess')
                : context.t('notifShowMore', {'n': group.rest.length}),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    // How many, at a glance (red for late, amber for today).
    final counts = {
      _Tab.dueToday: widget.notifications.where(notifDueTodayTab).length,
      _Tab.overdue: widget.notifications.where(notifOverdueTab).length,
    };
    final matching = [
      for (final n in widget.notifications)
        if (_inTab(_tab, n) &&
            (_byName == null || notifMatchesName(n, _byName!)))
          n,
    ];
    // Older than 30 days: behind "Show older" (anything still to do shows).
    final older = [
      for (final n in matching)
        if (notificationIsOld(n) && !notificationToDo(n)) n,
    ];
    final shown = _showOlder
        ? matching
        : [
            for (final n in matching)
              if (!older.contains(n)) n,
          ];
    final now = DateTime.now();
    final children = <Widget>[];
    var shownRows = 0;
    for (final g in NotifGroup.values) {
      final items = shown.where((n) => notificationGroup(n, now) == g).toList();
      if (items.isEmpty) continue;
      children.add(
        Padding(
          key: Key('notificationGroup-${g.name}'),
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 4),
          child: Text(
            context.t(switch (g) {
              NotifGroup.today => 'notifGroupToday',
              NotifGroup.yesterday => 'notifGroupYesterday',
              NotifGroup.earlier => 'notifGroupEarlier',
            }).toUpperCase(),
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.6,
              color: AppColors.neutral500,
            ),
          ),
        ),
      );
      final groups = groupNews(items);
      for (var i = 0; i < groups.length; i++) {
        if (i > 0) {
          children.add(const Divider(height: 1, color: AppColors.neutral100));
        }
        final group = groups[i];
        final withDate = g == NotifGroup.earlier;
        // The first rows rise in one after another when the list shows
        // (core/motion.dart); later rows just appear.
        final row = widget.rowBuilder(group.lead, withDate);
        children.add(shownRows < 10 ? RiseIn(delay: listStep(shownRows), child: row) : row);
        shownRows++;
        if (group.rest.isEmpty) continue;
        if (_open.contains(group.lead.id)) {
          children.add(
            Container(
              margin: const EdgeInsets.only(left: 48),
              decoration: const BoxDecoration(
                border: Border(
                  left: BorderSide(color: AppColors.neutral100, width: 2),
                ),
              ),
              child: Column(
                children: [
                  for (final n in group.rest) widget.rowBuilder(n, withDate),
                ],
              ),
            ),
          );
        }
        children.add(_toggle(context, group));
      }
    }
    if (!_showOlder && older.isNotEmpty) {
      children.add(
        TextButton(
          key: const Key('notificationsShowOlder'),
          onPressed: () => setState(() => _showOlder = true),
          style: TextButton.styleFrom(foregroundColor: AppColors.emerald700),
          child: Text(context.t('notifShowOlder', {'n': older.length})),
        ),
      );
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: AppColors.neutral100)),
          ),
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
          child: Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              for (final (tab, key) in [
                (_Tab.all, 'notifTabAll'),
                (_Tab.dueToday, 'notifTabDueToday'),
                (_Tab.overdue, 'notifTabOverdue'),
                (
                  _Tab.other,
                  widget.ownerSide ? 'notifTabCaretaker' : 'notifTabOwner',
                ),
              ])
                ChoiceChip(
                  key: Key('notificationTab-${tab.name}'),
                  label: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(context.t(key)),
                      if ((counts[tab] ?? 0) > 0)
                        Container(
                          key: Key('notificationsCount-${tab.name}'),
                          margin: const EdgeInsets.only(left: 6),
                          padding: const EdgeInsets.symmetric(horizontal: 5),
                          constraints: const BoxConstraints(minWidth: 18),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: _tab == tab
                                ? AppColors.white
                                : tab == _Tab.overdue
                                ? AppColors.red50
                                : AppColors.amber100,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            '${counts[tab]}',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w600,
                              color: _tab == tab
                                  ? AppColors.emerald800
                                  : tab == _Tab.overdue
                                  ? AppColors.red700
                                  : AppColors.amber800,
                            ),
                          ),
                        ),
                    ],
                  ),
                  selected: _tab == tab,
                  showCheckmark: false,
                  onSelected: (_) => setState(() => _tab = tab),
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                    color: _tab == tab ? AppColors.white : AppColors.neutral600,
                  ),
                  selectedColor: AppColors.emerald700,
                  backgroundColor: AppColors.white,
                  side: BorderSide(
                    color: _tab == tab
                        ? AppColors.emerald700
                        : AppColors.neutral200,
                  ),
                  shape: const StadiumBorder(),
                  visualDensity: VisualDensity.compact,
                  materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
            ],
          ),
        ),
        // Tapped a sow / caretaker name: only theirs.
        if (_byName != null)
          Container(
            key: const Key('notificationsShowing'),
            color: AppColors.neutral50,
            padding: const EdgeInsets.fromLTRB(20, 4, 12, 4),
            child: Row(
              children: [
                Expanded(
                  child: Text.rich(
                    TextSpan(
                      text: '${context.t('notifShowing')} ',
                      children: [
                        TextSpan(
                          text: _byName!.name,
                          style: const TextStyle(
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral900,
                          ),
                        ),
                      ],
                    ),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral600,
                    ),
                  ),
                ),
                TextButton.icon(
                  key: const Key('notificationsShowingClear'),
                  onPressed: () => setState(() => _byName = null),
                  style: TextButton.styleFrom(
                    foregroundColor: AppColors.emerald700,
                    textStyle: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                    ),
                    visualDensity: VisualDensity.compact,
                  ),
                  icon: const LucideIcon(Lucide.x, size: 14),
                  label: Text(context.t('notifClearFilter')),
                ),
              ],
            ),
          ),
        Flexible(
          // Switching tabs: the new list rises in (core/motion.dart).
          child: RiseIn(
            key: ValueKey('${_tab.name}-${_byName?.name ?? ''}'),
            child: children.isEmpty
              ? Center(
                  child: Text(
                    context.t('notifTabEmpty'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral500,
                    ),
                  ),
                )
              : NotifNamePicker(
                  onPick: (f) => setState(() => _byName = f),
                  child: ListView(
                    padding: EdgeInsets.only(
                      bottom: MediaQuery.of(context).padding.bottom + 8,
                    ),
                    children: children,
                  ),
                ),
          ),
        ),
      ],
    );
  }
}

/// "Notifications · 3 new" — the header's title.
class NotificationHeaderTitle extends StatelessWidget {
  const NotificationHeaderTitle({super.key, required this.unreadCount});

  final int unreadCount;

  @override
  Widget build(BuildContext context) => Text.rich(
    TextSpan(
      text: context.t('notificationsTitle'),
      style: const TextStyle(
        fontSize: 18,
        fontWeight: FontWeight.w600,
        color: AppColors.neutral900,
      ),
      children: [
        if (unreadCount > 0)
          TextSpan(
            text: '  · ${context.t('notifNewCount', {'n': unreadCount})}',
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w400,
              color: AppColors.neutral500,
            ),
          ),
      ],
    ),
  );
}

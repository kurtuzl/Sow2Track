import '../models/breeding.dart';
import '../models/vaccination_record.dart';
import 'pregnancy_check.dart';
import 'vaccination_timeline.dart';

// What a corrected breeding / farrowing date changes — shown on the edit form
// before saving (blue: what moves; amber: what to look at; red: not
// possible). Same rules as the server and Web's `editConsequences`.

final _beforeKeys = {
  for (final c in sowCols)
    if (c.offsetDays < 0) c.key,
};
final _afterKeys = {
  for (final c in sowCols)
    if (c.offsetDays > 0) c.key,
};

typedef MovedPlan = ({String name, String date});

class BreedingEditPreview {
  const BreedingEditPreview({
    required this.days,
    required this.efdFrom,
    required this.efdTo,
    required this.plansMoving,
    required this.tasksMoving,
    required this.heatTasksMoving,
    required this.pastPlans,
    required this.checkDays,
    required this.otherBefore,
    required this.realGestation,
    this.heatWindows,
    this.firstMissedNow,
    this.checksTooEarly = const [],
    this.confirmedTooEarlyDay,
    this.block,
    this.hasHealthChecks = false,
    this.hasDoneCare = false,
  });

  final int days;
  final String efdFrom;
  final String efdTo;
  final int plansMoving;
  final int tasksMoving;
  final int heatTasksMoving;

  final List<MovedPlan> pastPlans;
  final List<int> checkDays;
  final List<String> otherBefore;

  /// A farrowed cycle: its real gestation length after the change.
  final int? realGestation;

  /// Awaiting Check: her heat check days, before → after.
  final ({
    ({CheckWindow first, CheckWindow second}) before,
    ({CheckWindow first, CheckWindow second}) after,
  })? heatWindows;

  /// Awaiting Check, nothing recorded: the new 1st check window is already over.
  final CheckWindow? firstMissedNow;

  /// Recorded heat checks that would fall before Day 18 (no longer count).
  final List<({String date, int day})> checksTooEarly;

  /// A confirmed pregnancy that would be under Day 18 today.
  final int? confirmedTooEarlyDay;

  /// Not possible: the date would be after her first recorded heat check
  /// ('heat') or health check ('health').
  final ({String kind, String date})? block;

  /// Only say what she actually has.
  final bool hasHealthChecks;
  final bool hasDoneCare;

  bool get warns =>
      pastPlans.isNotEmpty ||
      checkDays.isNotEmpty ||
      otherBefore.isNotEmpty ||
      firstMissedNow != null ||
      checksTooEarly.isNotEmpty ||
      confirmedTooEarlyDay != null;
}

/// A corrected breeding date (gestation days stay). Null when nothing changes.
BreedingEditPreview? breedingEditPreview({
  required Breeding breeding,
  required String newBreedingDate,
  required List<VaccinationRecord> records,
  required List<PregnancyCheck> checks,
  required List<OpenHeatTask> openHeatTasks,
  required String today,
  List<String> healthCheckDates = const [],
}) {
  if (newBreedingDate.isEmpty || newBreedingDate == breeding.breedingDate) {
    return null;
  }
  // Waiting for her heat checks (not decided yet).
  final awaiting = !breeding.completed && breeding.pregnancyStatus == Breeding.statusPending;
  final attempt = [
    for (final c in checks)
      if (c.breedingId == breeding.id && c.attemptDate == breeding.breedingDate) c,
  ];
  final firstCheck = ([for (final c in attempt) c.checkDate]..sort()).firstOrNull;
  final firstHealth = ([...healthCheckDates]..sort()).firstOrNull;
  final before = checkWindowsOf(breeding.breedingDate);
  final after = checkWindowsOf(newBreedingDate);
  final dayToday = checkDayOf(newBreedingDate, today);
  final days = vaxDaysBetween(breeding.breedingDate, newBreedingDate);
  final mine = [
    for (final r in records)
      if (r.breedingId == breeding.id) r,
  ];
  final moving = breeding.completed
      ? <VaccinationRecord>[]
      : [
          for (final r in mine)
            if (r.type == VaccinationRecord.typeSow &&
                !r.completed &&
                (r.scheduledDate ?? '').isNotEmpty &&
                _beforeKeys.contains(r.timingKey))
              r,
        ];
  final farrowed = breeding.farrowingDate;
  return BreedingEditPreview(
    days: days,
    efdFrom: breeding.expectedFarrowingDate,
    efdTo: vaxAddDays(breeding.expectedFarrowingDate, days),
    plansMoving: moving.length,
    tasksMoving: moving
        .where((r) => r.task != null && !r.task!.completed)
        .length,
    heatTasksMoving: breeding.completed
        ? 0
        : openHeatTasks.where((t) => t.sowId == breeding.sowId).length,
    pastPlans: [
      for (final r in moving)
        if (vaxAddDays(r.scheduledDate!, days).compareTo(today) < 0 &&
            r.scheduledDate!.compareTo(today) >= 0)
          (name: r.name, date: vaxAddDays(r.scheduledDate!, days)),
    ],
    checkDays: [
      for (final c in checks)
        if (c.breedingId == breeding.id &&
            c.attemptDate == breeding.breedingDate)
          c.day - days,
    ],
    otherBefore: [
      for (final r in mine)
        if (r.timingKey == null &&
            ((r.completedDate ?? r.scheduledDate) ?? '').isNotEmpty &&
            (r.completedDate ?? r.scheduledDate)!.compareTo(newBreedingDate) <
                0)
          r.name,
    ],
    realGestation: breeding.completed && farrowed != null && farrowed.isNotEmpty
        ? vaxDaysBetween(newBreedingDate, farrowed)
        : null,
    heatWindows: awaiting ? (before: before, after: after) : null,
    firstMissedNow: awaiting &&
            attempt.isEmpty &&
            after.first.to.compareTo(today) < 0 &&
            before.first.to.compareTo(today) >= 0
        ? after.first
        : null,
    checksTooEarly: [
      for (final c in attempt)
        if (checkDayOf(newBreedingDate, c.checkDate) < firstWindowFrom)
          (date: c.checkDate, day: checkDayOf(newBreedingDate, c.checkDate)),
    ],
    confirmedTooEarlyDay: !breeding.completed &&
            breeding.pregnancyStatus == Breeding.statusConfirmed &&
            dayToday < firstWindowFrom
        ? dayToday
        : null,
    block: firstCheck != null && newBreedingDate.compareTo(firstCheck) > 0
        ? (kind: 'heat', date: firstCheck)
        : firstHealth != null && newBreedingDate.compareTo(firstHealth) > 0
        ? (kind: 'health', date: firstHealth)
        : null,
    hasHealthChecks: healthCheckDates.isNotEmpty,
    hasDoneCare: mine.any((r) => r.completed),
  );
}

class FarrowingEditPreview {
  const FarrowingEditPreview({
    required this.days,
    required this.weaningFrom,
    required this.weaningTo,
    required this.plansMoving,
    required this.tasksMoving,
    required this.pastPlans,
    required this.doneBefore,
    required this.closes,
    this.doneCount = 0,
  });

  final int days;
  final String weaningFrom;
  final String weaningTo;
  final int plansMoving;
  final int tasksMoving;
  final List<MovedPlan> pastPlans;

  /// Done care dated before the new farrowing date.
  final int doneBefore;

  /// With the new date she is past weaning: her care closes.
  final bool closes;

  /// Done litter care on this cycle (keeps its dates).
  final int doneCount;

  bool get warns => pastPlans.isNotEmpty || doneBefore > 0 || closes;
}

/// A corrected farrowing date. Null when nothing changes.
FarrowingEditPreview? farrowingEditPreview({
  required Breeding breeding,
  required String newFarrowingDate,
  required List<VaccinationRecord> records,
  required String today,
}) {
  final old = breeding.farrowingDate;
  if (old == null ||
      old.isEmpty ||
      newFarrowingDate.isEmpty ||
      newFarrowingDate == old) {
    return null;
  }
  final days = vaxDaysBetween(old, newFarrowingDate);
  final litterCare = [
    for (final r in records)
      if (r.breedingId == breeding.id &&
          (r.type == VaccinationRecord.typePiglet ||
              (r.type == VaccinationRecord.typeSow &&
                  _afterKeys.contains(r.timingKey))))
        r,
  ];
  final moving = [
    for (final r in litterCare)
      if (!r.completed && (r.scheduledDate ?? '').isNotEmpty) r,
  ];
  // Her planned weaning moves with it (one weaning date everywhere).
  final weaningFrom = vaxAddDays(old, plannedWeaningDays);
  final weaningTo = vaxAddDays(newFarrowingDate, plannedWeaningDays);
  return FarrowingEditPreview(
    days: days,
    weaningFrom: weaningFrom,
    weaningTo: weaningTo,
    plansMoving: moving.length,
    tasksMoving: moving
        .where((r) => r.task != null && !r.task!.completed)
        .length,
    pastPlans: [
      for (final r in moving)
        if (vaxAddDays(r.scheduledDate!, days).compareTo(today) < 0 &&
            r.scheduledDate!.compareTo(today) >= 0)
          (name: r.name, date: vaxAddDays(r.scheduledDate!, days)),
    ],
    doneBefore: litterCare
        .where(
          (r) =>
              r.completed &&
              (r.completedDate ?? '').isNotEmpty &&
              r.completedDate!.compareTo(newFarrowingDate) < 0,
        )
        .length,
    closes: weaningFrom.compareTo(today) >= 0 && weaningTo.compareTo(today) < 0,
    doneCount: litterCare.where((r) => r.completed).length,
  );
}

/// Her next breeding after this cycle (a farrowing date must be before it).
String? nextBreedingAfter(List<Breeding> breedings, Breeding breeding) {
  final later = [
    for (final b in breedings)
      if (b.sowId == breeding.sowId &&
          b.id != breeding.id &&
          b.breedingDate.compareTo(breeding.breedingDate) > 0)
        b.breedingDate,
  ]..sort();
  return later.isEmpty ? null : later.first;
}

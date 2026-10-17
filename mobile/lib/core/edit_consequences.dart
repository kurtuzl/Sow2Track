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

  bool get warns =>
      pastPlans.isNotEmpty || checkDays.isNotEmpty || otherBefore.isNotEmpty;
}

/// A corrected breeding date (gestation days stay). Null when nothing changes.
BreedingEditPreview? breedingEditPreview({
  required Breeding breeding,
  required String newBreedingDate,
  required List<VaccinationRecord> records,
  required List<PregnancyCheck> checks,
  required List<OpenHeatTask> openHeatTasks,
  required String today,
}) {
  if (newBreedingDate.isEmpty || newBreedingDate == breeding.breedingDate) {
    return null;
  }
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

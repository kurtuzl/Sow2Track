import '../models/breeding.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../models/vaccination_record.dart';
import 'pregnancy_check.dart';
import 'heat_calendar.dart';
import 'litter_care.dart';
import 'vaccination_timeline.dart';

/// The Owner's own care work that isn't a task: a planned vaccine /
/// medication / practice nobody was given, and a heat check window nobody was
/// given. Shown on the Owner's Tasks screen next to their tasks, so
/// everything they have to do is in one place. Built from the plans and
/// windows the Calendar already uses — nothing is stored twice. Same as
/// Web's `lib/ownerWork.ts`.
/// [ended]: her own care from a cycle that ended when she was bred again —
/// kept on Tasks until her litter's weaning, only to "Record as done".
enum WorkState { overdue, dueToday, upcoming, completed, ended }

sealed class OwnerWork {
  const OwnerWork({
    required this.id,
    required this.date,
    required this.state,
    required this.doneKey,
  });

  final String id;
  final String date;
  final WorkState state;

  /// For the Completed list (newest first).
  final String doneKey;
}

class PlanWork extends OwnerWork {
  const PlanWork({
    required super.id,
    required super.date,
    required super.state,
    required super.doneKey,
    required this.record,
    required this.sow,
    required this.writable,
    required this.notBefore,
    required this.refDate,
  });

  final VaccinationRecord record;
  final Sow sow;

  /// Can be changed (her current cycle) — Mark done / Edit / Delete.
  final bool writable;

  /// Mark done waits for this day (its timing window), else null.
  final String? notBefore;

  /// The date its timing is counted from (for the Edit sheet).
  final String? refDate;
}

class HeatWork extends OwnerWork {
  const HeatWork({
    required super.id,
    required super.date,
    required super.state,
    required super.doneKey,
    required this.heat,
    required this.breeding,
  });

  final HeatWindowEntry heat;
  final Breeding breeding;
}

/// Same rule as the Calendar and Web: only her current cycle's plan can be
/// changed.
bool planWritable(
  VaccinationRecord r,
  List<Breeding> breedings,
  String today, [
  List<VaccinationRecord> records = const [],
]) {
  // Not needed any more (pregnancy lost, sow died, piglets sold…): history.
  if (r.notNeededReason != null) return false;
  final hers = [
    for (final b in breedings)
      if (b.sowId == r.sowId) b,
  ];
  // Her last litter's care (hers and the piglets') stays open until Day 37,
  // even once weaned or bred again — Flushing until she's bred again (same
  // rule as the server).
  final litter = litterCareOf(hers, today);
  if (litter != null && litter.id == r.breedingId) {
    if (isLitterCare(r, litter.farrowingDate)) return true;
    if (isFlushingPlan(r) && !hers.any((b) => !b.completed)) return true;
  }
  final life = sowLifecycleOf(hers, today);
  return (life.status == SowLifecycle.lactating ||
          (life.status == SowLifecycle.gestation &&
              r.type == VaccinationRecord.typeSow)) &&
      life.breeding?.id == r.breedingId;
}

/// Her litter's care left open once it can't be done any more (its Weaning
/// was marked done): kept on Tasks until weaning, only to "Record as done".
/// Flushing after she's bred again isn't needed — never listed. Same as Web.
bool endedUntilWeaning(
  VaccinationRecord r,
  List<Breeding> breedings,
  String today, [
  List<VaccinationRecord> records = const [],
]) {
  if (r.completed ||
      r.notNeededReason != null ||
      (r.scheduledDate ?? '').isEmpty ||
      flushingNotNeeded(r, breedings)) {
    return false;
  }
  final litter = litterCareOf([
    for (final b in breedings)
      if (b.sowId == r.sowId) b,
  ], today);
  return litter != null &&
      litter.id == r.breedingId &&
      !planWritable(r, breedings, today, records);
}

/// The date a plan's timing is counted from (her farrowing, else expected).
String? planRefDate(VaccinationRecord r, List<Breeding> breedings) {
  final b = breedings.where((x) => x.id == r.breedingId).firstOrNull;
  if (b == null) return null;
  return b.completed && b.farrowingDate != null
      ? b.farrowingDate
      : b.expectedFarrowingDate;
}

WorkState _dateState(String date, String today) => date.compareTo(today) < 0
    ? WorkState.overdue
    : date == today
    ? WorkState.dueToday
    : WorkState.upcoming;

/// Planned vaccines / medications / practices that aren't anyone's task:
/// open ones of her current cycle, and done ones. Her pen cleaning / pen
/// move belongs to whoever farrows her: with [caretakerId], only those of
/// the sows that caretaker farrows (their Tasks); without, the Owner's —
/// not those of a sow a caretaker farrows.
List<PlanWork> ownerPlanWork(
  List<VaccinationRecord> records,
  List<Sow> sows,
  List<Breeding> breedings,
  String today, {
  String? caretakerId,
}) {
  final out = <PlanWork>[];
  for (final r in records) {
    // Given to someone as a task: the task is the item.
    final date = r.scheduledDate;
    if (r.task != null || date == null) continue;
    final cycle = breedings.where((b) => b.id == r.breedingId).firstOrNull;
    final penPrep = isPenPrep(
      type: r.type,
      timingKey: r.timingKey,
      name: r.name,
    );
    final handedTo = cycle != null && !cycle.completed
        ? cycle.farrowingCaretakerId
        : null;
    if (caretakerId != null
        ? (!penPrep || handedTo != caretakerId)
        : (penPrep && handedTo != null)) {
      continue;
    }
    final sow = sows.where((s) => s.id == r.sowId).firstOrNull;
    if (sow == null) continue;
    if (isMissedBeforeFarrowing(
      r,
      breedings.where((b) => b.id == r.breedingId).firstOrNull,
    )) {
      continue;
    }
    // Dated from her actual farrowing day — not a task until she farrows.
    if (waitsForFarrowingDay(r, cycle)) continue;
    final writable = planWritable(r, breedings, today, records);
    final ended = !writable && endedUntilWeaning(r, breedings, today, records);
    if (!r.completed && !writable && !ended) continue;
    final ref = planRefDate(r, breedings);
    final from = r.completed
        ? null
        : completableFromOf(
            type: r.type,
            timingKey: r.timingKey,
            scheduledDate: date,
            refDate: ref,
            name: r.name,
          );
    out.add(
      PlanWork(
        id: 'plan-${r.id}',
        date: date,
        state: r.completed
            ? WorkState.completed
            : ended
            ? WorkState.ended
            : _dateState(date, today),
        doneKey: r.completedDate ?? '',
        record: r,
        sow: sow,
        writable: writable,
        notBefore: from != null && from.compareTo(today) > 0 ? from : null,
        refDate: ref,
      ),
    );
  }
  return out;
}

/// Heat check windows that aren't anyone's task (a sow with a Heat Check
/// task this cycle — mine or a caretaker's — shows that task instead).
List<HeatWork> ownerHeatWork(
  List<Breeding> breedings,
  List<PregnancyCheck> checks,
  List<Task> allTasks,
  String today,
) {
  final out = <HeatWork>[];
  for (final heat in heatWindowEntries(breedings, checks, const {}, today)) {
    final b = breedings.where((x) => x.id == heat.breedingId).firstOrNull;
    if (b == null) continue;
    // Only the check a task is for — her other check still shows here.
    final hasTask = allTasks.any(
      (t) =>
          t.isHeatCheck &&
          t.sowId == heat.sowId &&
          t.dueDate.compareTo(b.breedingDate) >= 0 &&
          heatTaskWindow(sowId: t.sowId, dueDate: t.dueDate, breedings: breedings, checks: checks, today: today)
                  ?.round ==
              heat.round,
    );
    if (hasTask) continue;
    out.add(
      HeatWork(
        id: heat.id,
        date: heat.date,
        state: switch (heat.state) {
          'done' => WorkState.completed,
          'missed' => WorkState.overdue,
          'due' => WorkState.dueToday,
          _ => WorkState.upcoming,
        },
        doneKey: heat.date,
        heat: heat,
        breeding: b,
      ),
    );
  }
  return out;
}

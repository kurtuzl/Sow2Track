import '../models/breeding.dart';
import '../models/vaccination_record.dart';
import 'vaccination_timeline.dart';

// A litter's care belongs to the litter, not the cycle: her after-farrowing
// care and the piglets' care stay open until weaning, even if she's bred
// again before that. Same rule as the server (utils/vaccinationRules.js) and
// Web (lib/litterCare.ts).

/// The Weaning practice (sow "30 days after" / piglet "Day 30").
const weaningKeys = ['30d-af', 'd30'];

/// Flushing — feeding her up before breeding (sow "Days 31–35").
const flushingKey = '35d-af';

bool isWeaningRecord(VaccinationRecord r) =>
    isWeaningPlan(type: r.type, timingKey: r.timingKey, name: r.name);

bool isFlushingPlan(VaccinationRecord r) =>
    r.type == VaccinationRecord.typeSow && r.timingKey == flushingKey;

/// The day her litter's Weaning was marked done, else null.
String? litterWeanedOn(String breedingId, List<VaccinationRecord> records) {
  final done = [
    for (final r in records)
      if (r.breedingId == breedingId && r.completed && isWeaningRecord(r))
        r.completedDate ?? '',
  ]..sort();
  return done.isEmpty || done.first.isEmpty ? null : done.first;
}

/// One weaning date everywhere: her litter's Weaning (the day it was done,
/// else its planned day), else farrowing + 37 days.
String? litterWeaningDate(Breeding litter, List<VaccinationRecord> records) {
  final weaned = litter.weanedOn ?? litterWeanedOn(litter.id, records);
  if (weaned != null) return weaned;
  final plans =
      [
        for (final r in records)
          if (r.breedingId == litter.id &&
              !r.completed &&
              isWeaningRecord(r) &&
              (r.scheduledDate ?? '').isNotEmpty)
            r,
      ]..sort(
        (a, b) => a.type == b.type
            ? 0
            : (a.type == VaccinationRecord.typeSow ? -1 : 1),
      );
  if (plans.isNotEmpty) return plans.first.scheduledDate;
  final fd = litter.farrowingDate;
  return fd == null || fd.isEmpty ? null : vaxAddDays(fd, plannedWeaningDays);
}

/// A litter's care: a piglet plan, or her own after-farrowing care (an After
/// Farrowing column, or Other care dated from farrowing on) — never
/// Flushing, which she doesn't need once she's bred again.
bool isLitterCare(VaccinationRecord r, String? farrowingDate) {
  if (r.type == VaccinationRecord.typePiglet) return true;
  if (r.type != VaccinationRecord.typeSow || isFlushingPlan(r)) return false;
  final key = r.timingKey;
  if (key != null) return sowAfterCols.any((c) => c.key == key);
  final d = r.scheduledDate ?? '';
  return d.isNotEmpty &&
      (farrowingDate ?? '').isNotEmpty &&
      d.compareTo(farrowingDate!) >= 0;
}

/// Flushing of a litter she has been bred again after: not needed.
bool flushingNotNeeded(VaccinationRecord r, List<Breeding> breedings) {
  if (r.completed || !isFlushingPlan(r)) return false;
  final cycle = breedings.where((b) => b.id == r.breedingId).firstOrNull;
  final fd = cycle?.farrowingDate ?? '';
  if (cycle == null || fd.isEmpty) return false;
  return breedings.any(
    (b) =>
        b.sowId == r.sowId &&
        b.id != cycle.id &&
        b.breedingDate.compareTo(fd) >= 0,
  );
}

/// Why she can't be bred on that date — one cycle at a time: only after her
/// litter is weaned (or 37 days after farrowing). No live piglets: nothing to
/// wean. Null when she can. Same rule as the server (nursingBreedError) and
/// Web (breedBlockOf).
({String reason, Breeding litter})? breedBlockOf(
  List<Breeding> breedings,
  String sowId,
  String breedingDate,
) {
  Breeding? litter;
  for (final b in breedings) {
    final fd = b.farrowingDate ?? '';
    if (b.sowId != sowId || fd.isEmpty) continue;
    if (litter == null || fd.compareTo(litter.farrowingDate!) > 0) litter = b;
  }
  if (litter == null || (litter.bornAlive ?? 0) == 0) return null;
  final weaned = litter.weanedOn ?? '';
  if (weaned.isNotEmpty) {
    return breedingDate.compareTo(weaned) < 0
        ? (reason: 'BEFORE_WEANING', litter: litter)
        : null;
  }
  if (breedingDate.compareTo(
        vaxAddDays(litter.farrowingDate!, lactationWindowDays),
      ) >
      0) {
    return null;
  }
  return (reason: 'STILL_NURSING', litter: litter);
}

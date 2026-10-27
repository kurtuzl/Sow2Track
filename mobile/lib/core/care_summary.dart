import 'dart:ui';

import '../models/breeding.dart';
import '../models/vaccination_record.dart';
import 'app_colors.dart';
import 'vaccination_timeline.dart';

/// A sow's care (vaccines / medications / practices) for one breeding cycle,
/// as shown on Sow Details and the sow cards — same status words as the
/// Health page. Same as Web's lib/careSummary.ts.

enum CareGroup { before, after, piglets }

class CareItem {
  const CareItem({
    required this.record,
    required this.group,
    required this.timingLabel,
    required this.date,
    required this.status,
  });

  final VaccinationRecord record;
  final CareGroup group;
  final String? timingLabel;

  /// The planned date, else the day it was done.
  final String? date;
  final VaxStatus status;
}

/// Which section a record belongs to. A record on the schedule goes by its
/// slot; one that isn't ("Other care", e.g. care recorded after the fact)
/// goes by its date — on or after the day she farrowed is After Farrowing.
CareGroup careGroupOf(VaccinationRecord r, [Breeding? breeding]) {
  if (r.type == VaccinationRecord.typePiglet) return CareGroup.piglets;
  if (r.timingKey != null) {
    return sowAfterCols.any((c) => c.key == r.timingKey) ? CareGroup.after : CareGroup.before;
  }
  final date = r.scheduledDate ?? r.completedDate;
  final farrowed = breeding != null && breeding.completed ? breeding.farrowingDate : null;
  return date != null && farrowed != null && date.compareTo(farrowed) >= 0
      ? CareGroup.after
      : CareGroup.before;
}

/// The cycle's records as care items, sorted by date. [past]: the cycle is
/// over (view only) — anything never done is "Missed".
List<CareItem> careItemsOf(
  List<VaccinationRecord> records,
  Breeding breeding,
  String today, {
  bool past = false,
}) {
  final farrowed = breeding.completed && (breeding.farrowingDate ?? '').isNotEmpty;
  final refDate = farrowed ? breeding.farrowingDate! : breeding.expectedFarrowingDate;
  final items = <CareItem>[
    for (final r in records)
      // Not needed any more: folded on Vaccination & Care, not a care item.
      if (r.breedingId == breeding.id && !r.isNotNeeded)
        CareItem(
          record: r,
          group: careGroupOf(r, breeding),
          timingLabel: r.timingKey == null
              ? null
              : timingLabelOf(r.type == VaccinationRecord.typePiglet ? pigletCols : sowCols, r.timingKey!),
          date: r.scheduledDate ?? r.completedDate,
          status: vaxRecordStatus(
            r,
            today: today,
            completableFrom: completableFromOf(
              type: r.type,
              timingKey: r.timingKey,
              scheduledDate: r.scheduledDate,
              refDate: refDate,
              name: r.name,
            ),
            awaitingFarrowing: !r.completed && !breeding.completed && isDatedAtFarrowingKey(r.type, r.timingKey),
            missed: !r.completed && (past || isMissedBeforeFarrowing(r, breeding)),
          ),
        ),
  ];
  items.sort((a, b) => (a.date ?? '9999').compareTo(b.date ?? '9999'));
  return items;
}

typedef CareCounts = ({int total, int done, int missed, int overdue});

CareCounts careCountsOf(List<CareItem> items) => (
  total: items.length,
  done: items.where((i) => i.status.kind == VaxStatusKind.done).length,
  missed: items.where((i) => i.status.kind == VaxStatusKind.missed).length,
  overdue: items.where((i) => i.status.kind == VaxStatusKind.overdue).length,
);

/// What's next to do: the earliest open item with a date, else the first one
/// waiting for farrowing.
CareItem? nextCareItem(List<CareItem> items) {
  final open = [
    for (final i in items)
      if (i.status.kind != VaxStatusKind.done && i.status.kind != VaxStatusKind.missed) i,
  ];
  for (final i in open) {
    if (i.status.kind != VaxStatusKind.waiting) return i;
  }
  return open.isEmpty ? null : open.first;
}

/// The current stage's care for a sow (none when Open / awaiting a check):
/// In Gestation → Before Farrowing; After Farrowing → sow + piglets.
List<CareItem> stageCareItems(
  List<VaccinationRecord> records,
  List<Breeding> sowBreedings,
  String today,
) {
  final life = sowLifecycleOf(sowBreedings, today);
  final breeding = life.breeding;
  if (life.status == SowLifecycle.none || breeding == null) return const [];
  return [
    for (final i in careItemsOf(records, breeding, today))
      if ((life.status == SowLifecycle.gestation) == (i.group == CareGroup.before)) i,
  ];
}

/// Status pill colours — same meaning as the Health page's cards.
(Color bg, Color fg) careStatusColors(VaxStatusKind kind) => switch (kind) {
  VaxStatusKind.done => (AppColors.emerald50, AppColors.emerald700),
  VaxStatusKind.missed => (AppColors.neutral100, AppColors.neutral500),
  VaxStatusKind.waiting => (AppColors.pink50, AppColors.pink700),
  VaxStatusKind.overdue => (AppColors.red50, AppColors.red600),
  VaxStatusKind.today || VaxStatusKind.dueSoon => (AppColors.amber50, AppColors.amber700),
  VaxStatusKind.planned => (AppColors.neutral100, AppColors.neutral600),
};

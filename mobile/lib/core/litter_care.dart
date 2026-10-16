import '../models/breeding.dart';
import '../models/vaccination_record.dart';
import 'vaccination_timeline.dart';

/// Breeding her again while her last litter is still nursing (≤ 37 days after
/// farrowing): what care is still open. Her piglets' care stays open until
/// weaning; her own after-farrowing care closes (it can still be recorded as
/// done). Null when she has no nursing litter on that date. Same as Web's
/// `litterCareOnBreeding`.
({String weaning, int pigletOpen, int sowOpen})? litterCareOnBreeding(
  List<Breeding> breedings,
  List<VaccinationRecord> records,
  String sowId,
  String breedingDate,
) {
  Breeding? litter;
  for (final b in breedings) {
    final fd = b.farrowingDate;
    if (b.sowId != sowId || !b.completed || fd == null || fd.isEmpty) continue;
    if (fd.compareTo(breedingDate) > 0) continue;
    if (litter == null || fd.compareTo(litter.farrowingDate!) > 0) litter = b;
  }
  if (litter == null) return null;
  final farrowed = litter.farrowingDate!;
  final weaning = vaxAddDays(farrowed, lactationWindowDays);
  if (breedingDate.compareTo(weaning) > 0) return null;
  final afterKeys = {for (final c in sowAfterCols) c.key};
  final open = [
    for (final r in records)
      if (r.breedingId == litter.id && !r.completed) r,
  ];
  return (
    weaning: weaning,
    pigletOpen: open.where((r) => r.type == VaccinationRecord.typePiglet).length,
    sowOpen: open
        .where(
          (r) =>
              r.type == VaccinationRecord.typeSow &&
              ((r.timingKey != null && afterKeys.contains(r.timingKey)) ||
                  (r.timingKey == null &&
                      (r.scheduledDate ?? '').isNotEmpty &&
                      r.scheduledDate!.compareTo(farrowed) >= 0)),
        )
        .length,
  );
}

import '../models/vaccination_record.dart';
import 'vaccination_timeline.dart';

// A port of the Web `web/src/lib/vaccinationRecommendations.ts` — the same
// static, suggestion-only protocol keyed to the shared timeline slots. Never
// written to vaccination_records until the Owner explicitly applies an item
// (per-item "Add" or the bulk "Apply All").

class RecommendedVaxItem {
  const RecommendedVaxItem({
    required this.timingKey,
    required this.name,
    required this.category,
    required this.type,
  });

  final String timingKey;
  final String name;
  final String category;
  final String type;
}

const _vaccine = VaccinationRecord.categoryVaccine;
const _medication = VaccinationRecord.categoryMedication;
const _practice = VaccinationRecord.categoryPractice;
const _sow = VaccinationRecord.typeSow;
const _piglet = VaccinationRecord.typePiglet;

/// The recommendations for one timeline slot (e.g. "1 week after") —
/// offered as one-tap choices when adding a record there. The farrowing pen
/// move is left out: the system plans it on its own. Same as Web.
List<RecommendedVaxItem> slotRecommendations(String type, String timingKey) => [
      for (final i in type == VaccinationRecord.typePiglet ? recommendedPigletSchedule : recommendedSowSchedule)
        if (i.timingKey == timingKey && i.name != 'Transfer to Farrowing Pen') i,
    ];

/// The suggested Farrowing Day care not already planned for this cycle —
/// asked on Record Farrowing anyway (never pre-ticked). Same as Web's
/// `farrowingDaySuggestions` and the server's FARROWING_DAY_SUGGESTIONS.
List<RecommendedVaxItem> farrowingDaySuggestions(List<VaccinationRecord> plan) {
  final planned = {for (final r in plan) r.name.trim().toLowerCase()};
  return [
    for (final i in slotRecommendations(VaccinationRecord.typeSow, 'farrowing'))
      if (!planned.contains(i.name.toLowerCase())) i,
  ];
}

const List<RecommendedVaxItem> recommendedSowSchedule = [
  RecommendedVaxItem(timingKey: '4w-bf', name: 'E. coli Vaccine', category: _vaccine, type: _sow),
  RecommendedVaxItem(timingKey: '3w-bf', name: 'Mycoplasma Vaccine', category: _vaccine, type: _sow),
  RecommendedVaxItem(timingKey: '2w-bf', name: 'Mycoplasma E. coli Vaccine', category: _vaccine, type: _sow),
  RecommendedVaxItem(timingKey: '10d-bf', name: 'Deworming', category: _medication, type: _sow),
  RecommendedVaxItem(timingKey: '7d-bf', name: 'Transfer to Farrowing Pen', category: _practice, type: _sow),
  RecommendedVaxItem(timingKey: 'farrowing', name: 'Antibiotic Injection', category: _medication, type: _sow),
  RecommendedVaxItem(timingKey: '1w-af', name: 'Mycoplasma Vaccine', category: _vaccine, type: _sow),
  RecommendedVaxItem(timingKey: '2w-af', name: 'Parvo/Lepto Vaccine', category: _vaccine, type: _sow),
  RecommendedVaxItem(timingKey: '4w-af', name: 'Hog Cholera Vaccine', category: _vaccine, type: _sow),
  RecommendedVaxItem(timingKey: '30d-af', name: 'Deworming', category: _medication, type: _sow),
  RecommendedVaxItem(timingKey: '35d-af', name: 'Flushing', category: _practice, type: _sow),
];

const List<RecommendedVaxItem> recommendedPigletSchedule = [
  RecommendedVaxItem(timingKey: 'birth', name: 'Teeth Cutting', category: _practice, type: _piglet),
  RecommendedVaxItem(timingKey: 'birth', name: 'Tail Docking', category: _practice, type: _piglet),
  RecommendedVaxItem(timingKey: 'd3', name: 'Iron Injection', category: _medication, type: _piglet),
  RecommendedVaxItem(timingKey: 'd7', name: 'Mycoplasma Vaccine', category: _vaccine, type: _piglet),
  RecommendedVaxItem(timingKey: 'd10', name: 'Iron Injection', category: _medication, type: _piglet),
  RecommendedVaxItem(timingKey: 'd14', name: 'Castration', category: _practice, type: _piglet),
  RecommendedVaxItem(timingKey: 'd21', name: 'PRRS Vaccine', category: _vaccine, type: _piglet),
  RecommendedVaxItem(timingKey: 'd21', name: 'PCV Vaccine', category: _vaccine, type: _piglet),
  RecommendedVaxItem(timingKey: 'd24', name: 'PRDC Vaccine', category: _vaccine, type: _piglet),
  RecommendedVaxItem(timingKey: 'd28', name: 'Hog Cholera Vaccine', category: _vaccine, type: _piglet),
  RecommendedVaxItem(timingKey: 'd37', name: 'Deworming', category: _medication, type: _piglet),
];

/// Recommended items without a matching real record (by `timingKey` + exact
/// `name`) among [records], which the caller has already scoped to one
/// breeding/litter.
List<RecommendedVaxItem> pendingRecommendations(
  List<RecommendedVaxItem> schedule,
  List<VaccinationRecord> records,
) {
  final existing = {for (final r in records) '${r.timingKey ?? ''}::${r.name}'};
  return [
    for (final item in schedule)
      if (!existing.contains('${item.timingKey}::${item.name}')) item,
  ];
}

/// Pending recommendations grouped by their column's phase, in timeline
/// column order — each entry paired with its slot's display label.
List<({String phase, List<({RecommendedVaxItem item, String timingLabel})> entries})>
    groupPendingRecommendationsByPhase(
  List<TimelineCol> cols,
  List<RecommendedVaxItem> pending,
) {
  final groups = <({
    String phase,
    List<({RecommendedVaxItem item, String timingLabel})> entries
  })>[];
  for (final col in cols) {
    final items = pending.where((i) => i.timingKey == col.key).toList();
    if (items.isEmpty) continue;
    final entries = [
      for (final item in items) (item: item, timingLabel: col.fullLabel),
    ];
    if (groups.isNotEmpty && groups.last.phase == col.phase) {
      groups.last.entries.addAll(entries);
    } else {
      groups.add((phase: col.phase, entries: entries));
    }
  }
  return groups;
}

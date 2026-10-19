import '../models/breeding.dart';
import 'pregnancy_check.dart';

/// One heat check window on the calendar. Same as Web's `HeatWindowEntry`.
class HeatWindowEntry {
  const HeatWindowEntry({
    required this.id,
    required this.breedingId,
    required this.sowId,
    required this.sowNumber,
    required this.round,
    required this.from,
    required this.to,
    required this.date,
    required this.state,
    this.doneKey,
    this.doneDay,
    this.bad = false,
  });

  final String id;
  final String breedingId;
  final String sowId;
  final String sowNumber;
  final int round;
  final String from;
  final String to;

  /// The day it sits on: the window's first day; the check day once done;
  /// the last day once missed.
  final String date;

  /// 'upcoming' | 'due' | 'done' | 'missed'
  final String state;

  /// Done: what was found (heatRowNoHeat / heatRowHeat / …) and on which day.
  final String? doneKey;
  final int? doneDay;

  /// Done with a sign she isn't pregnant (heat seen / scan not pregnant).
  final bool bad;
}

/// The calendar's heat check windows (Day 18–24, Day 38–45) — the same rules
/// as the Gestation card, so the two always agree:
/// - a bred sow waiting for her check: each window once (upcoming / due — the
///   calendar marks each of its days — or missed, on its last day);
/// - a recorded check: shown done on its day (also after the decision);
/// - a sow with an open Heat Check task: the task is shown instead of her
///   open window — one item per job.
/// Same as Web's `heatWindowEntries`.
List<HeatWindowEntry> heatWindowEntries(
  List<Breeding> breedings,
  List<PregnancyCheck> checks,
  Set<String> sowsWithHeatTask,
  String today,
) {
  final out = <HeatWindowEntry>[];
  for (final b in breedings) {
    if (b.completed) continue;
    final waiting = b.pregnancyStatus == Breeding.statusPending;
    final mine = attemptChecks(checks, b.id, b.breedingDate);
    final rows = checkRowsOf(statusOfChecks(b.breedingDate, mine, today), mine);
    for (final row in rows) {
      HeatWindowEntry entry(String date, String state) => HeatWindowEntry(
            id: 'h-${b.id}-${row.round}',
            breedingId: b.id,
            sowId: b.sowId,
            sowNumber: b.sowNumber,
            round: row.round,
            from: row.window.from,
            to: row.window.to,
            date: date,
            state: state,
            doneKey: row.kind == 'done' ? row.doneKey : null,
            doneDay: row.kind == 'done' ? row.day : null,
            bad: row.kind == 'done' && row.bad,
          );
      if (row.kind == 'done') {
        out.add(entry(addCheckDays(b.breedingDate, row.day), 'done'));
      } else if (!waiting || row.kind == 'not-needed') {
        continue;
      } else if (row.kind == 'missed') {
        out.add(entry(row.window.to, 'missed'));
      } else if (!sowsWithHeatTask.contains(b.sowId)) {
        out.add(entry(row.window.from, row.kind));
      }
    }
  }
  return out;
}

/// The check a Heat Check task is for (1st / 2nd) and its window: the first
/// window its due day isn't past. A task covers that one check only — her
/// other check still shows as usual. Same as Web's `heatTaskWindow`.
({int round, String from, String to})? heatTaskWindow({
  required String? sowId,
  required String dueDate,
  required List<Breeding> breedings,
  required List<PregnancyCheck> checks,
  required String today,
}) {
  if (sowId == null) return null;
  final b = breedings
      .where((x) => x.sowId == sowId && !x.completed && dueDate.compareTo(x.breedingDate) >= 0)
      .firstOrNull;
  if (b == null) return null;
  final mine = attemptChecks(checks, b.id, b.breedingDate);
  final rows = checkRowsOf(statusOfChecks(b.breedingDate, mine, today), mine);
  if (rows.isEmpty) return null;
  final row = rows.where((r) => dueDate.compareTo(r.window.to) <= 0).firstOrNull ?? rows.last;
  return (round: row.round, from: row.window.from, to: row.window.to);
}

/// A late Heat Check task whose check window is still open: the window's
/// last day ("still time until …"), else null (then it's truly overdue).
/// Same as Web's `heatTaskOpenUntil`.
String? heatTaskOpenUntil({
  required String? sowId,
  required bool completed,
  required List<Breeding> breedings,
  required List<PregnancyCheck> checks,
  required String today,
}) {
  if (completed || sowId == null) return null;
  final b = breedings
      .where((x) => x.sowId == sowId && !x.completed && x.pregnancyStatus == Breeding.statusPending)
      .firstOrNull;
  if (b == null) return null;
  final w = nextCheckWindow(b.breedingDate, attemptChecks(checks, b.id, b.breedingDate), today);
  return today.compareTo(w.from) >= 0 && today.compareTo(w.to) <= 0 ? w.to : null;
}

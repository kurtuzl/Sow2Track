import '../models/breeding.dart';
import '../models/vaccination_record.dart';
import 'date_utils.dart';
import 'gestation.dart';

// A faithful port of the Web `web/src/lib/vaccinationTimeline.ts` — the same
// fixed timeline slots and the same pure date math, so Mobile and Web always
// place a record in the same slot and compute the same ranges.

/// Whole days from [a] to [b] (both `yyyy-MM-dd`); positive when [b] is later.
int vaxDaysBetween(String a, String b) {
  final da = parseDate(a);
  final db = parseDate(b);
  if (da == null || db == null) return 0;
  return calendarDaysBetween(da, db);
}

/// [date] (`yyyy-MM-dd`) shifted by [days] calendar days.
String vaxAddDays(String date, int days) {
  final d = parseDate(date) ?? nowInManila();
  return dateString(DateTime(d.year, d.month, d.day + days));
}

enum RecordUrgency { completed, overdue, dueSoon, planned }

/// Completed always wins; otherwise overdue (< today), due soon (today..+3
/// days), or planned (no date, or further out).
RecordUrgency recordUrgency(VaccinationRecord record, String today) {
  if (record.completed) return RecordUrgency.completed;
  final scheduled = record.scheduledDate;
  if (scheduled == null) return RecordUrgency.planned;
  final diff = vaxDaysBetween(today, scheduled);
  if (diff < 0) return RecordUrgency.overdue;
  if (diff <= 3) return RecordUrgency.dueSoon;
  return RecordUrgency.planned;
}

class TimelineCol {
  const TimelineCol({
    required this.key,
    required this.label,
    required this.subLabel,
    required this.offsetDays,
    required this.phase,
  });

  final String key;
  final String label;
  final String subLabel;

  /// Days from the reference date (farrowing date for a sow column, litter
  /// farrowing date for a piglet column).
  final int offsetDays;

  /// `before`/`farrowing`/`after` or `birth`/`early`/`mid`/`late`.
  final String phase;

  String get fullLabel => '$label $subLabel'.trim();
}

/// Phase band label keys — shared by the timeline and the Recommended
/// Schedule sheet so the two never drift into different wording.
const Map<String, String> phaseLabelKeys = {
  'before': 'beforeFarrowingPhase',
  'farrowing': 'farrowingPhase',
  'after': 'afterFarrowingPhase',
  'birth': 'pigletBirthPhase',
  'early': 'pigletEarlyPhase',
  'mid': 'pigletMidPhase',
  'late': 'pigletLaterPhase',
};

const List<TimelineCol> sowCols = [
  TimelineCol(
    key: '4w-bf',
    label: '4 Wks',
    subLabel: 'Before Farr.',
    offsetDays: -28,
    phase: 'before',
  ),
  TimelineCol(
    key: '3w-bf',
    label: '3 Wks',
    subLabel: 'Before Farr.',
    offsetDays: -21,
    phase: 'before',
  ),
  TimelineCol(
    key: '2w-bf',
    label: '2 Wks',
    subLabel: 'Before Farr.',
    offsetDays: -14,
    phase: 'before',
  ),
  TimelineCol(
    key: '10d-bf',
    label: '10 Days',
    subLabel: 'Before Farr.',
    offsetDays: -10,
    phase: 'before',
  ),
  TimelineCol(
    key: '7d-bf',
    label: '7 Days',
    subLabel: 'Before Farr.',
    offsetDays: -7,
    phase: 'before',
  ),
  TimelineCol(
    key: 'farrowing',
    label: 'Farrowing',
    subLabel: 'Day',
    offsetDays: 0,
    phase: 'farrowing',
  ),
  TimelineCol(
    key: '1w-af',
    label: '1 Wk',
    subLabel: 'After Farr.',
    offsetDays: 7,
    phase: 'after',
  ),
  TimelineCol(
    key: '2w-af',
    label: '2 Wks',
    subLabel: 'After Farr.',
    offsetDays: 14,
    phase: 'after',
  ),
  TimelineCol(
    key: '4w-af',
    label: '4 Wks',
    subLabel: 'After Farr.',
    offsetDays: 28,
    phase: 'after',
  ),
  TimelineCol(
    key: '30d-af',
    label: '30 Days',
    subLabel: 'After Farr.',
    offsetDays: 30,
    phase: 'after',
  ),
  TimelineCol(
    key: '35d-af',
    label: 'Day 31–35',
    subLabel: 'After Farr.',
    offsetDays: 33,
    phase: 'after',
  ),
];

const List<TimelineCol> pigletCols = [
  TimelineCol(
    key: 'birth',
    label: 'Birth',
    subLabel: 'Day 0',
    offsetDays: 0,
    phase: 'birth',
  ),
  TimelineCol(
    key: 'd3',
    label: 'Day 3',
    subLabel: '',
    offsetDays: 3,
    phase: 'early',
  ),
  TimelineCol(
    key: 'd7',
    label: 'Day 7',
    subLabel: 'Week 1',
    offsetDays: 7,
    phase: 'early',
  ),
  TimelineCol(
    key: 'd10',
    label: 'Day 10',
    subLabel: '',
    offsetDays: 10,
    phase: 'early',
  ),
  TimelineCol(
    key: 'd14',
    label: 'Day 14',
    subLabel: 'Week 2',
    offsetDays: 14,
    phase: 'mid',
  ),
  TimelineCol(
    key: 'd21',
    label: 'Day 21',
    subLabel: 'Week 3',
    offsetDays: 21,
    phase: 'mid',
  ),
  TimelineCol(
    key: 'd24',
    label: 'Day 24',
    subLabel: '',
    offsetDays: 24,
    phase: 'late',
  ),
  TimelineCol(
    key: 'd28',
    label: 'Day 28',
    subLabel: 'Week 4',
    offsetDays: 28,
    phase: 'late',
  ),
  TimelineCol(
    key: 'd30',
    label: 'Day 30',
    subLabel: '',
    offsetDays: 30,
    phase: 'late',
  ),
  TimelineCol(
    key: 'd37',
    label: 'Day 37',
    subLabel: 'Week 5',
    offsetDays: 37,
    phase: 'late',
  ),
];

/// A column's own span of day-offsets, derived from its neighbors: a
/// "before" column runs up to just before the next column, an "after"
/// column starts just after the previous one, farrowing (0) is one exact day.
({int start, int end}) _slotOffsetRange(List<TimelineCol> cols, int index) {
  final col = cols[index];
  if (col.offsetDays == 0) return (start: 0, end: 0);
  if (col.offsetDays < 0) {
    final next = index + 1 < cols.length ? cols[index + 1] : null;
    return (
      start: col.offsetDays,
      end: next != null ? next.offsetDays - 1 : col.offsetDays,
    );
  }
  final prev = index > 0 ? cols[index - 1] : null;
  return (
    start: prev != null ? prev.offsetDays + 1 : col.offsetDays,
    end: col.offsetDays,
  );
}

/// The column containing "today" relative to [refDate], or null when today
/// falls outside every column's range.
String? findTodayColKey(List<TimelineCol> cols, String refDate, String today) {
  final todayOffset = vaxDaysBetween(refDate, today);
  for (var i = 0; i < cols.length; i++) {
    final range = _slotOffsetRange(cols, i);
    if (todayOffset >= range.start && todayOffset <= range.end) {
      return cols[i].key;
    }
  }
  return null;
}

TimelineCol? _colOf(List<TimelineCol> cols, String timingKey) {
  for (final c in cols) {
    if (c.key == timingKey) return c;
  }
  return null;
}

/// e.g. "4 Wks Before Farr."; null for an unknown slot key.
String? timingLabelOf(List<TimelineCol> cols, String timingKey) =>
    _colOf(cols, timingKey)?.fullLabel;

/// A slot's own exact default date; null for an unknown slot key.
String? colDateOf(List<TimelineCol> cols, String timingKey, String refDate) {
  final col = _colOf(cols, timingKey);
  return col == null ? null : vaxAddDays(refDate, col.offsetDays);
}

/// A sow "After Farrowing" slot (1 Wk … Day 31–35). Planned during
/// gestation, these records have no date yet: it's set automatically from
/// the ACTUAL farrowing day when the farrowing is recorded (server side).
bool isAfterFarrowingKey(String type, String? timingKey) =>
    type == VaccinationRecord.typeSow &&
    sowCols.any((c) => c.key == timingKey && c.phase == 'after');

/// The sow timeline split by stage (same as Web): In Gestation shows Before
/// Farrowing + Farrowing Day; Lactating shows After Farrowing. Each slot keeps
/// its own date window (always computed against the full [sowCols]).
final List<TimelineCol> sowGestationCols = [
  for (final c in sowCols)
    if (c.phase != 'after') c,
];
final List<TimelineCol> sowAfterCols = [
  for (final c in sowCols)
    if (c.phase == 'after') c,
];

/// The date a slot can still be PLANNED for: its column date, or today once
/// that has passed but the window is still open. Null when the whole window
/// has passed — such a slot can only be recorded as done. Same rule as Web
/// and the server (planned dates are today or later).
String? planDateOf(
  List<TimelineCol> cols,
  String timingKey,
  String refDate,
  String today,
) {
  final colDate = colDateOf(cols, timingKey, refDate);
  final range = slotDateRangeOf(cols, timingKey, refDate);
  if (colDate == null || range == null) return null;
  if (colDate.compareTo(today) >= 0) return colDate;
  return range.maxDate.compareTo(today) >= 0 ? today : null;
}

/// The pickable date range for one timeline slot; null for an unknown key.
({String minDate, String maxDate})? slotDateRangeOf(
  List<TimelineCol> cols,
  String timingKey,
  String refDate,
) {
  final index = cols.indexWhere((c) => c.key == timingKey);
  if (index == -1) return null;
  final range = _slotOffsetRange(cols, index);
  return (
    minDate: vaxAddDays(refDate, range.start),
    maxDate: vaxAddDays(refDate, range.end),
  );
}

/// Collapses consecutive same-phase columns into runs, preserving order.
List<({String phase, List<TimelineCol> cols})> groupColsByPhase(
  List<TimelineCol> cols,
) {
  final groups = <({String phase, List<TimelineCol> cols})>[];
  for (final col in cols) {
    if (groups.isNotEmpty && groups.last.phase == col.phase) {
      groups.last.cols.add(col);
    } else {
      groups.add((phase: col.phase, cols: [col]));
    }
  }
  return groups;
}

// ── Gestation summary / piglet age ──────────────────────────────────────────

enum GestationPhase { completed, unknown, before, farrowing, overdue }

class GestationInfo {
  const GestationInfo({
    required this.gestationDay,
    required this.gestationLength,
    required this.gestationWeek,
    required this.daysToFarrowing,
    required this.progress,
    required this.phase,
  });

  final int gestationDay;
  final int gestationLength;
  final int gestationWeek;

  /// Null only when viewing a completed (history) cycle.
  final int? daysToFarrowing;
  final int progress;
  final GestationPhase phase;
}

GestationInfo computeGestationInfo(
  Breeding breeding,
  bool isHistory,
  String today,
) {
  final gestationLength = breeding.gestationDays > 0
      ? breeding.gestationDays
      : 115;
  final rawDay = vaxDaysBetween(breeding.breedingDate, today);
  final gestationDay = rawDay < 0 ? 0 : rawDay;
  // Shared helper, so the summary agrees with every other gestation-week
  // pill in the app (Day 0 reads as Week 1, never "Week 0").
  final week = gestationWeek(gestationDay);
  final daysToFarrowing = isHistory
      ? null
      : vaxDaysBetween(today, breeding.expectedFarrowingDate);
  final pct = (gestationDay / gestationLength * 100).round();
  final progress = pct > 100 ? 100 : pct;
  final GestationPhase phase;
  if (isHistory) {
    phase = GestationPhase.completed;
  } else if (daysToFarrowing == null) {
    phase = GestationPhase.unknown;
  } else if (daysToFarrowing > 0) {
    phase = GestationPhase.before;
  } else if (daysToFarrowing == 0) {
    phase = GestationPhase.farrowing;
  } else {
    phase = GestationPhase.overdue;
  }
  return GestationInfo(
    gestationDay: gestationDay,
    gestationLength: gestationLength,
    gestationWeek: week,
    daysToFarrowing: daysToFarrowing,
    progress: progress,
    phase: phase,
  );
}

({int ageInDays, int ageInWeeks}) computePigletAgeInfo(
  String farrowingDate,
  String today,
) {
  final raw = vaxDaysBetween(farrowingDate, today);
  final ageInDays = raw < 0 ? 0 : raw;
  return (ageInDays: ageInDays, ageInWeeks: ageInDays ~/ 7);
}

/// Most recent completed breeding with a farrowing date, or null.
Breeding? mostRecentFarrowingOf(List<Breeding> breedings) {
  Breeding? latest;
  for (final b in breedings) {
    final fd = b.farrowingDate;
    if (!b.completed || fd == null || fd.isEmpty) continue;
    if (latest == null || fd.compareTo(latest.farrowingDate!) > 0) latest = b;
  }
  return latest;
}

/// The Piglet view is only usable once the sow has a recorded farrowing.
bool canUsePigletView(Breeding? mostRecentFarrowing) =>
    mostRecentFarrowing != null &&
    mostRecentFarrowing.completed &&
    (mostRecentFarrowing.farrowingDate ?? '').isNotEmpty;

// ── Lifecycle (who can add / change records) ────────────────────────────────
// Same rules as the backend (utils/vaccinationRules.js, which enforces them)
// and Web (lib/vaccinationTimeline.ts):
//   gestation — an unfinished, CONFIRMED pregnancy: plan and complete sow
//               records for that cycle (no piglets yet);
//   lactating — farrowed within [lactationWindowDays] and not rebred:
//               after-farrowing sow records and piglet records;
//   none      — open / awaiting a check / unsuccessful / past weaning:
//               records are view-only.

/// Lactation ends with the last scheduled column (piglet "Day 37").
const int lactationWindowDays = 37;

enum SowLifecycle { gestation, lactating, none }

({SowLifecycle status, Breeding? breeding}) sowLifecycleOf(
  List<Breeding> breedings,
  String today,
) {
  for (final b in breedings) {
    if (!b.completed) {
      // Rebred (or awaiting a check): never lactating any more.
      return b.isConfirmed
          ? (status: SowLifecycle.gestation, breeding: b)
          : (status: SowLifecycle.none, breeding: b);
    }
  }
  final farrowed = mostRecentFarrowingOf(breedings);
  if (farrowed != null) {
    final age = vaxDaysBetween(farrowed.farrowingDate!, today);
    if (age >= 0 && age <= lactationWindowDays) {
      return (status: SowLifecycle.lactating, breeding: farrowed);
    }
  }
  return (status: SowLifecycle.none, breeding: null);
}

/// Earliest date a record can be marked done: the start of its timing
/// column's window, else its own scheduled date (null = no restriction).
String? completableFromOf({
  required String type,
  required String? timingKey,
  required String? scheduledDate,
  required String? refDate,
}) {
  if (timingKey != null && refDate != null) {
    final range = slotDateRangeOf(
      type == VaccinationRecord.typePiglet ? pigletCols : sowCols,
      timingKey,
      refDate,
    );
    if (range != null) return range.minDate;
  }
  return scheduledDate;
}

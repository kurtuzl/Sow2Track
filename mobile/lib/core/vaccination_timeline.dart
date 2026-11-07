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

  /// In the app language ("4 weeks bago" in Tagalog).
  String get fullLabel =>
      '${timelineWords(label, dateDisplayLanguage)} ${timelineWords(subLabel, dateDisplayLanguage)}'
          .trim();
}

/// A column's words in the app language. Tagalog keeps the Taglish "Day /
/// Week / weeks / days" (as the rest of the app) and says the plain words in
/// Tagalog: "4 weeks bago", "1 week pagkatapos", "Araw ng anak". Same as Web.
const Map<String, String> _timelineTl = {
  'before': 'bago',
  'after': 'pagkatapos',
  'Farrowing': 'Araw ng',
  'day': 'anak',
  'Birth': 'Kapanganakan',
};

String timelineWords(String text, String language) =>
    language == 'tl' ? (_timelineTl[text] ?? text) : text;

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

// Plain words, no abbreviations: "4 weeks before", "Farrowing day".
const List<TimelineCol> sowCols = [
  TimelineCol(
    key: '4w-bf',
    label: '4 weeks',
    subLabel: 'before',
    offsetDays: -28,
    phase: 'before',
  ),
  TimelineCol(
    key: '3w-bf',
    label: '3 weeks',
    subLabel: 'before',
    offsetDays: -21,
    phase: 'before',
  ),
  TimelineCol(
    key: '2w-bf',
    label: '2 weeks',
    subLabel: 'before',
    offsetDays: -14,
    phase: 'before',
  ),
  TimelineCol(
    key: '10d-bf',
    label: '10 days',
    subLabel: 'before',
    offsetDays: -10,
    phase: 'before',
  ),
  TimelineCol(
    key: '7d-bf',
    label: '7 days',
    subLabel: 'before',
    offsetDays: -7,
    phase: 'before',
  ),
  TimelineCol(
    key: 'farrowing',
    label: 'Farrowing',
    subLabel: 'day',
    offsetDays: 0,
    phase: 'farrowing',
  ),
  TimelineCol(
    key: '1w-af',
    label: '1 week',
    subLabel: 'after',
    offsetDays: 7,
    phase: 'after',
  ),
  TimelineCol(
    key: '2w-af',
    label: '2 weeks',
    subLabel: 'after',
    offsetDays: 14,
    phase: 'after',
  ),
  TimelineCol(
    key: '4w-af',
    label: '4 weeks',
    subLabel: 'after',
    offsetDays: 28,
    phase: 'after',
  ),
  TimelineCol(
    key: '30d-af',
    label: '30 days',
    subLabel: 'after',
    offsetDays: 30,
    phase: 'after',
  ),
  TimelineCol(
    key: '35d-af',
    label: 'Days 31–35',
    subLabel: 'after',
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

/// The sow "Farrowing Day" slot — done on the actual farrowing day.
bool isFarrowingDayKey(String type, String? timingKey) =>
    type == VaccinationRecord.typeSow && timingKey == 'farrowing';

/// Farrowing Day, After Farrowing or any piglet plan: planned during
/// gestation without a date, dated from the ACTUAL farrowing day when it's
/// recorded (same rule as Web and the server).
bool isDatedAtFarrowingKey(String type, String? timingKey) =>
    type == VaccinationRecord.typePiglet ||
    isFarrowingDayKey(type, timingKey) ||
    isAfterFarrowingKey(type, timingKey);

/// A cycle's open Farrowing Day plan (e.g. Antibiotic Injection) — shown on
/// the Sow in Gestation card and ticked off on Record Farrowing.
List<VaccinationRecord> farrowingDayPlanOf(
  List<VaccinationRecord> records,
  String breedingId,
) => [
  for (final r in records)
    if (r.breedingId == breedingId &&
        !r.completed &&
        isFarrowingDayKey(r.type, r.timingKey))
      r,
];

/// A before-farrowing plan the sow never reached: still open once that cycle
/// has farrowed (e.g. she farrowed early). Shown as "Missed", not overdue.
/// An open Farrowing Day / After Farrowing / piglet plan whose cycle hasn't
/// farrowed yet: it waits for the actual farrowing day — even an old one
/// saved with her expected date. Kept off Tasks and the Calendar (no one
/// knows the real day yet). Same as Web.
bool waitsForFarrowingDay(VaccinationRecord r, Breeding? breeding) =>
    !r.completed &&
    (r.breedingId ?? '').isNotEmpty &&
    isDatedAtFarrowingKey(r.type, r.timingKey) &&
    !((breeding?.completed ?? false) && breeding?.farrowingDate != null);

bool isMissedBeforeFarrowing(VaccinationRecord r, Breeding? breeding) =>
    !r.completed &&
    r.type == VaccinationRecord.typeSow &&
    (breeding?.completed ?? false) &&
    sowCols.any((c) => c.key == r.timingKey && c.phase == 'before');

// ── Transfer to Farrowing Pen ─────────────────────────────────────────────
// Planned automatically when the pregnancy is confirmed (server side), 7 Days
// Before farrowing; a normal Practice record recognised by name + slot (same
// rule as Web and the server). Done from its day, 7 days before farrowing.
const String penTransferName = 'Transfer to Farrowing Pen';

bool isPenTransfer({
  required String type,
  required String? timingKey,
  required String? name,
}) =>
    type == VaccinationRecord.typeSow &&
    timingKey == '7d-bf' &&
    (name ?? '').trim().toLowerCase() == penTransferName.toLowerCase();

// ── Clean Farrowing Pen ───────────────────────────────────────────────────
// Planned automatically with the pen move (server side), 10 Days Before
// farrowing — 3 days before she moves in, so the pen can dry. A normal
// Practice record recognised by name + slot (same as Web and the server).
const String penCleaningName = 'Clean Farrowing Pen';
const String penCleaningKey = '10d-bf';
const int penCleaningDaysBefore = 10;

/// The last day it can still be planned: the day before her pen move.
const int penCleaningLastDayBefore = 8;

/// A pen cleaned a little early still counts: from 14 days before farrowing.
const int penCleanFromDays = 14;

const String penTransferKey = '7d-bf';
const int penTransferDaysBefore = 7;
const int penTransferLastDayBefore = 1;

/// The pen cleaning or the pen move — part of every pregnancy: not editable
/// or deletable, never given as a task; done by whoever farrows her.
/// Planned automatically (the pen cleaning, the pen move, Weaning): never
/// edited or deleted — only marked done / undone. Same as the server and Web.
bool isLockedPlan({
  required String type,
  required String? timingKey,
  required String? name,
}) =>
    isPenPrep(type: type, timingKey: timingKey, name: name) ||
    isWeaningPlan(type: type, timingKey: timingKey, name: name);

bool isPenPrep({
  required String type,
  required String? timingKey,
  required String? name,
}) =>
    isPenTransfer(type: type, timingKey: timingKey, name: name) ||
    isPenCleaning(type: type, timingKey: timingKey, name: name);

bool isPenCleaning({
  required String type,
  required String? timingKey,
  required String? name,
}) =>
    type == VaccinationRecord.typeSow &&
    timingKey == penCleaningKey &&
    (name ?? '').trim().toLowerCase() == penCleaningName.toLowerCase();

/// The cycle's pen-cleaning plan (open first), or null when it has none.
VaccinationRecord? penCleaningOf(
  List<VaccinationRecord> records,
  String breedingId,
) {
  final mine = [
    for (final r in records)
      if (r.breedingId == breedingId &&
          isPenCleaning(type: r.type, timingKey: r.timingKey, name: r.name))
        r,
  ];
  for (final r in mine) {
    if (!r.completed) return r;
  }
  return mine.firstOrNull;
}

/// The cycle's pen-transfer record (open first), or null when it has none.
VaccinationRecord? penTransferOf(
  List<VaccinationRecord> records,
  String breedingId,
) {
  final mine = [
    for (final r in records)
      if (r.breedingId == breedingId &&
          isPenTransfer(type: r.type, timingKey: r.timingKey, name: r.name))
        r,
  ];
  for (final r in mine) {
    if (!r.completed) return r;
  }
  return mine.isEmpty ? null : mine.first;
}

enum PenTransferState { upcoming, due, overdue, done }

/// Where the pen transfer stands for a sow card. The target is ONE day — the
/// record's date, by default 7 days before the expected farrowing. It can be
/// marked moved from that day: "due" on it, "overdue" after it. Same as Web.
({
  String target,
  int daysBeforeFarrowing,
  int daysUntil,
  PenTransferState state,
  int overdueDays,
  bool canMarkMoved,
})
penTransferStatus(
  VaccinationRecord record,
  String expectedFarrowingDate,
  String today,
) {
  final target = record.scheduledDate ?? vaxAddDays(expectedFarrowingDate, -7);
  final state = record.completed
      ? PenTransferState.done
      : today.compareTo(target) > 0
      ? PenTransferState.overdue
      : today == target
      ? PenTransferState.due
      : PenTransferState.upcoming;
  return (
    target: target,
    daysBeforeFarrowing: vaxDaysBetween(target, expectedFarrowingDate),
    daysUntil: vaxDaysBetween(today, target),
    state: state,
    overdueDays: state == PenTransferState.overdue
        ? vaxDaysBetween(target, today)
        : 0,
    canMarkMoved: !record.completed && today.compareTo(target) >= 0,
  );
}

// ── One status for a Vaccination / Medication / Practice record ──────────
// The single source of the status every screen shows for a record — the
// Vaccination card and the sow card's pen line — so they can never drift
// apart. Same rules and words as Web's vaxRecordStatus.

enum VaxStatusKind { done, missed, waiting, overdue, today, dueSoon, planned }

typedef VaxStatus = ({
  VaxStatusKind kind,
  String labelKey,
  Map<String, Object>? labelValues,
  bool canDoEarly,

  /// Why Mark Done is unavailable right now (null = it's available).
  String? blockedKey,
  Map<String, Object>? blockedValues,
});

VaxStatus vaxRecordStatus(
  VaccinationRecord r, {
  required String today,
  String? completableFrom,
  bool awaitingFarrowing = false,
  bool missed = false,
  bool ended = false,
  bool notNeeded = false,
}) {
  VaxStatus s(
    VaxStatusKind kind,
    String key, {
    Map<String, Object>? values,
    bool early = false,
    String? blockedKey,
    Map<String, Object>? blockedValues,
  }) => (
    kind: kind,
    labelKey: key,
    labelValues: values,
    canDoEarly: early,
    blockedKey: blockedKey,
    blockedValues: blockedValues,
  );

  if (r.completed) {
    return s(
      VaxStatusKind.done,
      'vaxStatusDone',
      values: {'date': formatDate(r.completedDate)},
    );
  }
  if (missed) return s(VaxStatusKind.missed, 'vaxMissedStatus');
  // Flushing once she's bred again: not needed.
  if (notNeeded) return s(VaxStatusKind.missed, 'vaxNotNeededAlreadyBred');
  // Not done, and its cycle has ended: history, not a to-do.
  if (ended) return s(VaxStatusKind.missed, 'vaxNotDoneCycleEnded');
  if (awaitingFarrowing) {
    return s(
      VaxStatusKind.waiting,
      'vaxDateAfterFarrowing',
      blockedKey: 'vaxDoneAfterFarrowingLabel',
    );
  }
  final blocked =
      completableFrom != null && completableFrom.compareTo(today) > 0;
  final blockedKey = blocked ? 'vaxCompletableFromLabel' : null;
  final blockedValues = blocked
      ? <String, Object>{'date': formatDate(completableFrom)}
      : null;
  final scheduled = r.scheduledDate;
  if (scheduled == null) {
    return s(
      VaxStatusKind.planned,
      'vaxPlannedStatus',
      blockedKey: blockedKey,
      blockedValues: blockedValues,
    );
  }
  final n = vaxDaysBetween(today, scheduled);
  final early = n > 0 && !blocked && completableFrom != null;
  VaxStatus at(VaxStatusKind k, String key, [Map<String, Object>? v]) => s(
    k,
    key,
    values: v,
    early: early,
    blockedKey: blockedKey,
    blockedValues: blockedValues,
  );
  if (n < -1) return at(VaxStatusKind.overdue, 'vaxStatusOverdue', {'n': -n});
  if (n == -1) return at(VaxStatusKind.overdue, 'vaxStatusOverdueOne');
  if (n == 0) return at(VaxStatusKind.today, 'vaxStatusToday');
  if (n == 1) return at(VaxStatusKind.dueSoon, 'vaxStatusDueTomorrow');
  if (n <= 3) return at(VaxStatusKind.dueSoon, 'vaxStatusDueIn', {'n': n});
  return at(VaxStatusKind.planned, 'vaxStatusPlannedIn', {'n': n});
}

/// The sow's stage everywhere she's shown (Sow & Boar Management, Sow
/// Details): the Vaccination lifecycle, plus "Awaiting Check" for a bred sow
/// whose pregnancy isn't confirmed yet. Same as Web.
enum SowStage { gestation, lactating, awaiting, none }

/// Her last farrowing had no live piglets: her cycle ended at farrowing —
/// Open in the lists, like a weaned sow (her own after-farrowing care stays
/// open for the usual 37 days). Same as Web.
bool noLiveLitter(Breeding? b) =>
    b != null && b.completed && (b.farrowingDate ?? '').isNotEmpty && b.bornAlive == 0;

SowStage sowStageOf(List<Breeding> sowBreedings, String today) {
  final life = sowLifecycleOf(sowBreedings, today);
  final status = life.status;
  if (status == SowLifecycle.gestation) return SowStage.gestation;
  if (status == SowLifecycle.lactating && noLiveLitter(life.breeding)) return SowStage.none;
  if (status == SowLifecycle.lactating) return SowStage.lactating;
  for (final b in sowBreedings) {
    if (!b.completed) {
      return b.pregnancyStatus == 'pending' ? SowStage.awaiting : SowStage.none;
    }
  }
  return SowStage.none;
}

/// The three stages shown in lists and tabs — In Gestation, Lactating, Open
/// (same as Web). A sow bred but awaiting her pregnancy check counts as Open
/// (her chip still says "Awaiting Check").
enum SowStageGroup { gestation, lactating, open }

SowStageGroup sowStageGroupOf(SowStage stage) => switch (stage) {
  SowStage.gestation => SowStageGroup.gestation,
  SowStage.lactating => SowStageGroup.lactating,
  _ => SowStageGroup.open,
};

/// Her stage; a sow with no breeding records yet falls back to her saved
/// status (In Gestation or Open).
SowStage sowStageOrSaved(
  List<Breeding> sowBreedings,
  String today, {
  required bool savedInGestation,
}) {
  if (sowBreedings.isEmpty) {
    return savedInGestation ? SowStage.gestation : SowStage.none;
  }
  return sowStageOf(sowBreedings, today);
}

/// The stage group of one sow, from the farm's breedings. A sow with no
/// breeding records yet falls back to her saved status ([savedInGestation]).
SowStageGroup sowStageGroupFor(
  String sowId,
  List<Breeding> breedings,
  String today, {
  bool savedInGestation = false,
}) {
  final mine = [
    for (final b in breedings)
      if (b.sowId == sowId) b,
  ];
  if (mine.isEmpty) {
    return savedInGestation ? SowStageGroup.gestation : SowStageGroup.open;
  }
  return sowStageGroupOf(sowStageOf(mine, today));
}

/// A lactating sow's day of lactation and weaning date, else null. One
/// weaning date everywhere: her planned Weaning (30 days after).
({int day, int total, String weaningDate})? lactationOf(
  List<Breeding> sowBreedings,
  String today,
) {
  final life = sowLifecycleOf(sowBreedings, today);
  final farrowed = life.breeding?.farrowingDate;
  if (life.status != SowLifecycle.lactating || farrowed == null) return null;
  final day = vaxDaysBetween(farrowed, today);
  return (
    day: day,
    total: day > plannedWeaningDays ? day : plannedWeaningDays,
    weaningDate: vaxAddDays(farrowed, plannedWeaningDays),
  );
}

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

/// Her litter is weaned on or before [today] (same rule as the server).
bool isWeanedBy(Breeding? b, String today) {
  final w = b?.weanedOn ?? '';
  return w.isNotEmpty && w.compareTo(today) <= 0;
}

/// The Weaning plan — planned automatically when she farrows (live piglets),
/// sow "30 days after" (or an older piglet "Day 30" one). Marking it done
/// records her weaning. Same as the server and Web.
bool isWeaningPlan({
  required String type,
  required String? timingKey,
  String? name,
}) =>
    (name ?? '').trim().toLowerCase() == 'weaning' &&
    ((type == VaccinationRecord.typeSow && timingKey == '30d-af') ||
        (type == VaccinationRecord.typePiglet && timingKey == 'd30'));

/// Her last litter while it is still nursing (farrowed ≤ 37 days ago and not
/// weaned) — even if she has been bred again. Its care stays open until
/// weaning (same rule as the server and Web).
Breeding? litterOf(List<Breeding> breedings, String today) {
  final farrowed = mostRecentFarrowingOf(breedings);
  if (farrowed == null || isWeanedBy(farrowed, today)) return null;
  final age = vaxDaysBetween(farrowed.farrowingDate!, today);
  return age >= 0 && age <= lactationWindowDays ? farrowed : null;
}

/// Her latest litter while its care is still open: up to Day 37 after
/// farrowing, even once weaned (weaned piglets still get their shots, and she
/// her own care) or bred again. Same rule as the server and Web.
Breeding? litterCareOf(List<Breeding> breedings, String today) {
  final farrowed = mostRecentFarrowingOf(breedings);
  if (farrowed == null) return null;
  final age = vaxDaysBetween(farrowed.farrowingDate!, today);
  return age >= 0 && age <= lactationWindowDays ? farrowed : null;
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

/// Lactation ends with the last scheduled column (piglet "Day 37") — the
/// latest her litter counts as nursing when no weaning is recorded.
const int lactationWindowDays = 37;

/// Her litter's Weaning is planned this many days after farrowing (the
/// automatic Weaning plan) — the weaning date shown everywhere.
const int plannedWeaningDays = 30;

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
  // Weaned: her litter has ended — Open (same rule as the server).
  if (farrowed != null && !isWeanedBy(farrowed, today)) {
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
  String? name,
}) {
  if (refDate != null &&
      isPenCleaning(type: type, timingKey: timingKey, name: name)) {
    return vaxAddDays(refDate, -penCleanFromDays);
  }
  // Weaning is a farm event: weaned from Day 21 (the farm's rule — All
  // died / Gone early are recorded from her card any day). Same as Web.
  if (refDate != null &&
      isWeaningPlan(type: type, timingKey: timingKey, name: name)) {
    return vaxAddDays(refDate, 21);
  }
  // Never before its planned day (care follows the recommended schedule).
  if (scheduledDate != null && scheduledDate.isNotEmpty) return scheduledDate;
  // Not planned yet: the start of its timing column's window.
  if (timingKey != null && refDate != null) {
    final range = slotDateRangeOf(
      type == VaccinationRecord.typePiglet ? pigletCols : sowCols,
      timingKey,
      refDate,
    );
    if (range != null) return range.minDate;
  }
  return null;
}

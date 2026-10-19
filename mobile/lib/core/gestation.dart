import '../models/breeding.dart';
import 'date_utils.dart';

/// 1-based gestation week for [day] — Week 1 covers Days 1-7, Week 2 covers
/// Days 8-14, and so on. Day 0 (just bred) still reads as Week 1 rather than
/// "Week 0". Mirrors the Web client's own `gestationWeek` (lib/gestation.ts).
int gestationWeek(int day) {
  final week = (day / 7).ceil();
  return week < 1 ? 1 : week;
}

/// Total weeks spanned by a [gestationDays]-day cycle (e.g. 114 days -> 17
/// weeks). Mirrors the Web client's own `totalGestationWeeks`.
int totalGestationWeeks(int gestationDays) {
  final weeks = (gestationDays / 7).ceil();
  return weeks < 1 ? 1 : weeks;
}

/// Gestation day for the "X of Y days" / "Week X of Y" progress text, capped
/// at the cycle length so an overdue pregnancy reads "114 of 114 days"
/// (matching the 100%-capped bar) instead of "132 of 114". How far past the
/// due date it is goes in the countdown pill — see [farrowingCountdownText].
int cappedGestationDay(int day, int gestationDays) {
  if (day < 0) return 0;
  return day > gestationDays ? gestationDays : day;
}

/// Countdown pill text from the days remaining to the expected farrowing
/// date — same as Web's GestationCard: "{n} days left", "Due today", or
/// "Overdue · {n} days" once the date has passed. [t] is `context.t`.
String farrowingCountdownText(
  String Function(String key, [Map<String, Object>? values]) t,
  int daysRemaining,
) {
  if (daysRemaining < 0) {
    final over = -daysRemaining;
    return over == 1 ? t('overdueByOneDay') : t('overdueByDays', {'n': over});
  }
  if (daysRemaining == 0) return t('dueToday');
  return t('farrowCountdown', {'n': daysRemaining});
}

/// Sows commonly return to heat about this many days after an unsuccessful
/// breeding — guidance shown in the Rebreed form, never enforced. Same as
/// Web's `RETURN_TO_HEAT_MIN_DAYS` / `RETURN_TO_HEAT_MAX_DAYS`.
const int returnToHeatMinDays = 18;
const int returnToHeatMaxDays = 24;

enum ReturnToHeatPhase { before, window, beyond }

/// Return-to-heat indicator for the Rebreed form — see [returnToHeatStatus].
class ReturnToHeatStatus {
  const ReturnToHeatStatus({
    required this.daysElapsed,
    required this.windowStart,
    required this.windowEnd,
    required this.phase,
    required this.progress,
  });

  /// Whole days from the unsuccessful breeding to today (Philippine time), ≥ 0.
  final int daysElapsed;

  /// Unsuccessful breeding date + 18 and + 24 days (`yyyy-MM-dd`).
  final String windowStart;
  final String windowEnd;
  final ReturnToHeatPhase phase;

  /// 0–100 progress toward the end of the usual window (day 24).
  final int progress;
}

/// Informational only — never blocks a rebreeding date. Measured from the
/// unsuccessful breeding date to [today] (defaults to today in Philippine
/// time), independent of the date being entered. Before day 18 → before;
/// days 18–24 → window; after day 24 → beyond. Same as Web's
/// `returnToHeatStatus`.
ReturnToHeatStatus returnToHeatStatus(String failedBreedingDate, [String? today]) {
  final failed = parseDate(failedBreedingDate) ?? parseDate(todayString())!;
  final now = parseDate(today ?? todayString())!;
  // UTC calendar dates, so a device timezone with DST can't shift the count.
  final elapsed = DateTime.utc(now.year, now.month, now.day)
      .difference(DateTime.utc(failed.year, failed.month, failed.day))
      .inDays;
  final days = elapsed < 0 ? 0 : elapsed;
  String plus(int n) => dateString(DateTime(failed.year, failed.month, failed.day + n));
  final pct = (days / returnToHeatMaxDays * 100).round();
  return ReturnToHeatStatus(
    daysElapsed: days,
    windowStart: plus(returnToHeatMinDays),
    windowEnd: plus(returnToHeatMaxDays),
    phase: days < returnToHeatMinDays
        ? ReturnToHeatPhase.before
        : days <= returnToHeatMaxDays
            ? ReturnToHeatPhase.window
            : ReturnToHeatPhase.beyond,
    progress: pct > 100 ? 100 : pct,
  );
}

/// A sow bred within this many days of farrowing is still nursing her
/// piglets — New Breeding warns first (sows usually come into heat 3–7 days
/// after weaning, around Day 25–35). Mirrors Web's NURSING_WARNING_DAYS.
const int nursingWarningDays = 21;

/// "Day N after she farrowed" for a new breeding on [breedingDate], when
/// that's within [nursingWarningDays] of her latest farrowing; else null.
/// Same rule as Web's `nursingDayOf`.
int? nursingDayOf(List<Breeding> breedings, String sowId, String breedingDate) {
  final dates = [
    for (final b in breedings)
      if (b.sowId == sowId && b.farrowingDate != null && b.farrowingDate!.compareTo(breedingDate) <= 0)
        b.farrowingDate!,
  ]..sort();
  if (dates.isEmpty) return null;
  final day = calendarDaysBetween(parseDate(dates.last)!, parseDate(breedingDate)!);
  return day < nursingWarningDays ? day : null;
}

/// How each reason a pregnancy was lost reads (`sow-archived` is set when the
/// sow is archived). Mirrors Web's LOST_REASON_KEYS.
/// Her real gestation: Day 111–117 normal (avg 114), 105–110 early,
/// 118–125 late. Same as Web.
String? gestationTagOf(int? days) {
  if (days == null) return null;
  if (days < 111) return 'early';
  if (days > 117) return 'late';
  return 'normal';
}

const Map<String, String> lostReasonKeys = {
  'returned-to-heat': 'lostReasonReturnedToHeat',
  'aborted': 'lostReasonAborted',
  'negative-scan': 'lostReasonNegativeScan',
  'not-farrowed': 'lostReasonNotFarrowed',
  'other': 'lostReasonOther',
  'sow-archived': 'lostReasonSowArchived',
};

// ── Real-farm limits (same as the server and Web) ──────────────────────
// Sows farrow 105–125 days after breeding (the same range as "previous
// gestation days"); a litter has 1–30 piglets (over 25 is asked about); a
// pregnancy can't be told before Day 18 (the first heat check).
const int farrowMinDay = 105;
const int farrowMaxDay = 125;
const int maxLitter = 30;
const int bigLitter = 25;
const int confirmFromDay = 18;

/// Why she can't have farrowed on [farrowingDate] — `early` / `late` and
/// the day — or null when it's Day 105–125.
({String kind, int day})? farrowingDayIssue(String breedingDate, String farrowingDate) {
  final from = parseDate(breedingDate);
  final to = parseDate(farrowingDate);
  if (from == null || to == null) return null;
  final day = calendarDaysBetween(from, to);
  if (day < farrowMinDay) return (kind: 'early', day: day);
  if (day > farrowMaxDay) return (kind: 'late', day: day);
  return null;
}

/// The first day a pregnancy can be confirmed (Day 18).
String confirmFromDate(String breedingDate) {
  final d = parseDate(breedingDate)!;
  return dateString(DateTime(d.year, d.month, d.day + confirmFromDay));
}

/// Her latest farrowing date, or null — a new breeding must come after it.
String? lastFarrowingOf(List<Breeding> breedings, String sowId) {
  final dates = [
    for (final b in breedings)
      if (b.sowId == sowId && b.farrowingDate != null) b.farrowingDate!,
  ]..sort();
  return dates.isEmpty ? null : dates.last;
}

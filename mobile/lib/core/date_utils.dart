import 'package:intl/intl.dart';

/// The app follows Philippine Standard Time (UTC+8, no DST), matching the
/// Figma prototype's `dateUtils.ts`.
const Duration _phtOffset = Duration(hours: 8);

/// Wall-clock "now" in the Philippines. [now] (an instant) is for tests —
/// it defaults to the current time.
DateTime nowInManila([DateTime? now]) =>
    (now ?? DateTime.now()).toUtc().add(_phtOffset);

/// `yyyy-MM-dd` for a day (defaults to today in Manila) — the format the
/// backend expects for `breedingDate` / `farrowingDate`.
String dateString([DateTime? date]) =>
    DateFormat('yyyy-MM-dd').format(date ?? nowInManila());

String todayString() => dateString();

/// Now as `HH:mm` in the Philippines.
String nowTimeString() => DateFormat('HH:mm').format(nowInManila());

/// Past due: an earlier day — or today, once its time has passed.
bool isPastDue(String date, [String? time]) {
  final today = todayString();
  if (date.compareTo(today) < 0) return true;
  return date == today &&
      time != null &&
      time.isNotEmpty &&
      time.compareTo(nowTimeString()) <= 0;
}

/// Today, at a time that has already passed (forms can't plan for it).
bool isPastTimeToday(String date, String? time) =>
    date == todayString() &&
    time != null &&
    time.isNotEmpty &&
    time.compareTo(nowTimeString()) <= 0;

/// The next full hour today (`HH:00`) — a time that hasn't passed yet.
String nextFullHour() {
  final h = nowInManila().hour + 1;
  return h > 23 ? '23:59' : '${h.toString().padLeft(2, '0')}:00';
}

DateTime? parseDate(String? value) {
  if (value == null || value.isEmpty) return null;
  if (RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) {
    return DateTime.tryParse('${value}T00:00:00');
  }
  return DateTime.tryParse(value);
}

/// The app language for displayed dates — kept in sync by AuthController,
/// so every formatDate() call follows English / Tagalog.
String dateDisplayLanguage = 'en';

/// Displayed date: "Dec 25, 2026" (month name, so it can't be misread as
/// day/month), in the app language. Returns '' if unparseable. Same as Web.
String formatDate(String? value) =>
    formatDisplayDate(value, dateDisplayLanguage);

/// e.g. `Saturday, August 30, 2026` — the Home hero date line; in Tagalog
/// `Sabado, Agosto 30, 2026` (the app language).
String formatLongDate(DateTime date) {
  if (dateDisplayLanguage == 'tl') {
    return '${_filipinoDays[date.weekday - 1]}, '
        '${_filipinoMonths[date.month - 1]} ${date.day}, ${date.year}';
  }
  return DateFormat('EEEE, MMMM d, yyyy', 'en_US').format(date);
}

const List<String> _filipinoDays = [
  'Lunes',
  'Martes',
  'Miyerkules',
  'Huwebes',
  'Biyernes',
  'Sabado',
  'Linggo',
];

const List<String> _filipinoMonths = [
  'Enero',
  'Pebrero',
  'Marso',
  'Abril',
  'Mayo',
  'Hunyo',
  'Hulyo',
  'Agosto',
  'Setyembre',
  'Oktubre',
  'Nobyembre',
  'Disyembre',
];

/// e.g. `4:35 PM` — the Home hero clock.
String formatClockTime(DateTime date) => DateFormat('h:mm a').format(date);

/// A stored "HH:mm" time string (`Task.dueTime`'s own wire format — never a
/// full DateTime) as 12-hour clock with AM/PM, e.g. "09:00" -> "9:00 AM",
/// "00:00" -> "12:00 AM". Returns [value] unchanged if it isn't "HH:mm".
String formatTimeString12h(String? value) {
  if (value == null || value.isEmpty) return '';
  final match = RegExp(r'^(\d{1,2}):(\d{2})$').firstMatch(value);
  if (match == null) return value;
  final hour = int.parse(match.group(1)!);
  final minute = match.group(2)!;
  final period = hour >= 12 ? 'PM' : 'AM';
  final hour12 = hour % 12 == 0 ? 12 : hour % 12;
  return '$hour12:$minute $period';
}

enum TaskStatus { completed, overdue, upcoming }

/// The single shared "is this task overdue" definition — not completed, and
/// its due date is before today's Manila date, or it's today and its due
/// time ([dueTime], `HH:mm`) has passed (no time: late only once the day is
/// over). Used by `TaskController` / `MyTaskController` (which both
/// delegate their own `isOverdue` to this) and the Calendar screens, so they
/// never compute it differently. Same as Web.
TaskStatus taskStatus({
  required bool completed,
  required String dueDate,
  String? dueTime,
}) {
  if (completed) return TaskStatus.completed;
  final due = parseDate(dueDate);
  if (due == null) return TaskStatus.upcoming;
  final now = nowInManila();
  final today = DateTime(now.year, now.month, now.day);
  if (due.isBefore(today)) return TaskStatus.overdue;
  if (dueTime != null && dueTime.length >= 5 && due == today) {
    final hhmm =
        '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    if (dueTime.substring(0, 5).compareTo(hhmm) < 0) return TaskStatus.overdue;
  }
  return TaskStatus.upcoming;
}

// Used only when completedAt is missing — every completion path
// (TaskApi.complete / MyTaskApi.complete) always writes a real
// `completed_at = now()` timestamp server-side now, so this is a
// legacy-data safety net that should never actually trigger in practice. An
// empty string sorts before every real ISO timestamp, guaranteeing a record
// with no completedAt is always treated as the OLDEST entry and can never
// outrank a record with a real completedAt — deliberately NOT a dueDate
// fallback, since a future due date could otherwise make an
// unfinished-looking record sort above a genuinely-completed one.
const String _missingCompletedAtSortKey = '';

/// Most-recently-completed first (to the exact timestamp, not just the
/// date) — the single shared comparator every completed-task/history view
/// (`TaskController`/`MyTaskController`'s `completedTasks`,
/// `CaretakerDetailScreen`'s Task History) sorts by, mirroring Web's
/// `sortByCompletedDesc` (taskCategories.ts) so the two platforms can never
/// drift onto different comparators. `completedAt` is a full ISO-8601
/// timestamp (backend's `tasks.completed_at` is TIMESTAMPTZ), so two tasks
/// completed on the same calendar day still sort correctly by time of day.
/// Never sorts by dueDate, createdAt, title, or id.
int compareByCompletedAtDesc(String? aCompletedAt, String? bCompletedAt) =>
    (bCompletedAt ?? _missingCompletedAtSortKey).compareTo(
      aCompletedAt ?? _missingCompletedAtSortKey,
    );

/// Whole calendar days from [from] to [to] (both floored to midnight).
int calendarDaysBetween(DateTime from, DateTime to) {
  final a = DateTime(from.year, from.month, from.day);
  final b = DateTime(to.year, to.month, to.day);
  return b.difference(a).inDays;
}

/// Whole days from today (Manila) to a `yyyy-MM-dd` date — negative when it
/// has passed, 0 for today, 1 for tomorrow.
int daysFromToday(String isoDate) {
  final d = parseDate(isoDate);
  final today = parseDate(todayString())!;
  if (d == null) return 0;
  return DateTime.utc(
    d.year,
    d.month,
    d.day,
  ).difference(DateTime.utc(today.year, today.month, today.day)).inDays;
}

const List<String> _filipinoMonthsShort = [
  'Ene',
  'Peb',
  'Mar',
  'Abr',
  'May',
  'Hun',
  'Hul',
  'Ago',
  'Set',
  'Okt',
  'Nob',
  'Dis',
];

/// "Dec 25, 2026" (app language) for a `yyyy-MM-dd` date or an ISO
/// timestamp; '' when missing. Used wherever a date is shown on Sow in
/// Gestation and Sow & Boar Management, so it can't be misread as day/month.
/// Same as Web's formatDisplayDate.
String formatDisplayDate(String? value, String language) {
  final d = parseDate(value);
  if (d == null) return '';
  return formatReadableDate(dateString(d), language);
}

/// Month-name date for a `yyyy-MM-dd` value in the app language —
/// "Oct 2, 2026" (English) / "Okt 2, 2026" (Tagalog), same as Web.
/// Returns [isoDate] unchanged if it can't be parsed.
String formatReadableDate(String isoDate, String language) {
  final d = parseDate(isoDate);
  if (d == null) return isoDate;
  if (language == 'tl') {
    return '${_filipinoMonthsShort[d.month - 1]} ${d.day}, ${d.year}';
  }
  return DateFormat('MMM d, y', 'en_US').format(d);
}

import 'package:intl/intl.dart';

/// The app follows Philippine Standard Time (UTC+8, no DST), matching the
/// Figma prototype's `dateUtils.ts`.
const Duration _phtOffset = Duration(hours: 8);

DateTime nowInManila() => DateTime.now().toUtc().add(_phtOffset);

/// `yyyy-MM-dd` for a day (defaults to today in Manila) — the format the
/// backend expects for `breedingDate` / `farrowingDate`.
String dateString([DateTime? date]) =>
    DateFormat('yyyy-MM-dd').format(date ?? nowInManila());

String todayString() => dateString();

DateTime? parseDate(String? value) {
  if (value == null || value.isEmpty) return null;
  if (RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) {
    return DateTime.tryParse('${value}T00:00:00');
  }
  return DateTime.tryParse(value);
}

/// `MM/DD/YYYY` — matches the prototype's `formatDate`. Returns '' if unparseable.
String formatDate(String? value) {
  final d = parseDate(value);
  if (d == null) return '';
  return DateFormat('MM/dd/yyyy').format(d);
}

/// e.g. `Saturday, August 30, 2026` — the Home hero date line.
String formatLongDate(DateTime date) =>
    DateFormat('EEEE, MMMM d, yyyy').format(date);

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

/// The single shared "is this task overdue" definition — due date before
/// today's Manila calendar date, and not completed — used by `TaskController`
/// / `MyTaskController` (which both delegate their own `isOverdue` to this)
/// and the Calendar screens, so the three never compute it differently.
TaskStatus taskStatus({required bool completed, required String dueDate}) {
  if (completed) return TaskStatus.completed;
  final due = parseDate(dueDate);
  if (due == null) return TaskStatus.upcoming;
  final now = nowInManila();
  final today = DateTime(now.year, now.month, now.day);
  return due.isBefore(today) ? TaskStatus.overdue : TaskStatus.upcoming;
}

/// Whole calendar days from [from] to [to] (both floored to midnight).
int calendarDaysBetween(DateTime from, DateTime to) {
  final a = DateTime(from.year, from.month, from.day);
  final b = DateTime(to.year, to.month, to.day);
  return b.difference(a).inDays;
}

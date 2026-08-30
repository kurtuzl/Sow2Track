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

/// Whole calendar days from [from] to [to] (both floored to midnight).
int calendarDaysBetween(DateTime from, DateTime to) {
  final a = DateTime(from.year, from.month, from.day);
  final b = DateTime(to.year, to.month, to.day);
  return b.difference(a).inDays;
}

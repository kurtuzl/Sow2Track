// Readable due dates (same as Web): month-name dates in the app language and
// whole days from today (Manila) for the relative hint.

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/date_utils.dart';

void main() {
  test('formatReadableDate: English and Tagalog month names', () {
    expect(formatReadableDate('2026-10-02', 'en'), 'Oct 2, 2026');
    expect(formatReadableDate('2026-10-02', 'tl'), 'Okt 2, 2026');
    expect(formatReadableDate('2026-01-15', 'tl'), 'Ene 15, 2026');
    expect(formatReadableDate('not-a-date', 'en'), 'not-a-date');
  });

  test('daysFromToday: 0 today, positive ahead, negative behind', () {
    final t = parseDate(todayString())!;
    String shift(int n) => dateString(DateTime(t.year, t.month, t.day + n));
    expect(daysFromToday(todayString()), 0);
    expect(daysFromToday(shift(1)), 1);
    expect(daysFromToday(shift(7)), 7);
    expect(daysFromToday(shift(-6)), -6);
  });
}

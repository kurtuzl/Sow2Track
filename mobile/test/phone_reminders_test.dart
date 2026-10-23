// The phone's own reminders: planned again without losing track, and the
// server's pop-up for one the phone planned never shows twice.

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/services/phone_reminders.dart';

UpcomingReminder _r(String key, DateTime at, [String sig = '2026-10-23|23:00']) =>
    UpcomingReminder(eventKey: key, at: at, title: 't', body: 'b', sig: sig);

void main() {
  final now = DateTime.utc(2026, 10, 23, 2);

  test('a reminder always gets the same id', () {
    expect(reminderIdOf('taskReminder_t1'), reminderIdOf('taskReminder_t1'));
    expect(reminderIdOf('taskReminder_t1'), isNot(reminderIdOf('taskOverdue_t1')));
    expect(reminderIdOf('taskReminder_t1'), greaterThanOrEqualTo(0));
  });

  test('planning again: gone ones ahead are cancelled, recent past ones remembered', () {
    final old = {
      'kept': PlannedReminder(now.add(const Duration(hours: 3)), 's'),
      'gone': PlannedReminder(now.add(const Duration(hours: 5)), 's'),
      'justShown': PlannedReminder(now.subtract(const Duration(hours: 2)), 's'),
      'longAgo': PlannedReminder(now.subtract(const Duration(days: 3)), 's'),
    };
    final merged = mergePlan(old, [_r('kept', now.add(const Duration(hours: 3))), _r('new', now.add(const Duration(days: 1)))], now);
    expect(merged.cancel, ['gone']);
    expect(merged.keep.keys.toSet(), {'kept', 'new', 'justShown'});
  });

  test("the server's pop-up: skipped when this phone planned it, shown otherwise", () {
    final planned = {
      'taskReminder_t1': PlannedReminder(now.add(const Duration(hours: 1)), '2026-10-23|23:00'),
    };
    // Planned here (same due date/time) → the phone shows it, not the server.
    expect(shouldShowServerReminder(planned, 'taskReminder_t1', '2026-10-23|23:00', now), isFalse);
    // Not planned (added on the website while the app was closed) → show.
    expect(shouldShowServerReminder(planned, 'taskReminder_t2', '2026-10-23|23:00', now), isTrue);
    // Moved since it was planned → show (the new time's).
    expect(shouldShowServerReminder(planned, 'taskReminder_t1', '2026-10-24|08:00', now), isTrue);
    // A stale plan far later than the server's → show.
    final stale = {'k': PlannedReminder(now.add(const Duration(days: 3)), 's')};
    expect(shouldShowServerReminder(stale, 'k', 's', now), isTrue);
  });

  test('reads what the server sends', () {
    final r = UpcomingReminder.fromJson({
      'eventKey': 'careDue_v1',
      'at': '2026-10-24T22:00:00.000Z',
      'title': 'Vaccine due today',
      'body': 'Iron shot for S-3',
      'sig': '2026-10-25|',
    })!;
    expect(r.at, DateTime.utc(2026, 10, 24, 22));
    expect(r.farmId, isNull);
    // An Owner with several farms: its farm comes along (tapping opens it).
    expect(
      UpcomingReminder.fromJson({
        'eventKey': 'careDue_v2',
        'at': '2026-10-24T22:00:00.000Z',
        'title': 'Hilltop · Vaccine due today',
        'farmId': 'f2',
      })!.farmId,
      'f2',
    );
    expect(UpcomingReminder.fromJson({'eventKey': '', 'at': 'x'}), isNull);
  });
}

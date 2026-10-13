// The calendar's heat check windows and Expected Farrowing — same rules as
// Web (web/src/lib/heatCalendar.test.ts).

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/calendar/calendar_event.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/heat_calendar.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/task.dart';

Breeding _breeding(String bred, {String status = 'pending', bool completed = false}) => Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'BELLA',
      'breed': 'Landrace',
      'breedingDate': bred,
      'gestationDays': 114,
      'expectedFarrowingDate': addCheckDays(bred, 114),
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': status,
      'breedingAttempts': const [],
      'completed': completed,
      'ownerId': 'owner-1',
    });

PregnancyCheck _check(String bred, int day, String result) => PregnancyCheck(
      id: 'c$day',
      breedingId: 'b1',
      sowId: 's1',
      attemptDate: bred,
      checkDate: addCheckDays(bred, day),
      day: day,
      method: 'boar',
      result: result,
      checkedByUid: null,
      checkedByRole: 'Owner',
      checkedByName: 'Kurt',
    );

Task _heatTask({bool completed = false}) => Task.fromJson({
      'id': 't1',
      'title': 'Heat check - BELLA',
      'description': '',
      'category': 'heat-check',
      'action': 'heat_check',
      'sowId': 's1',
      'dueDate': todayString(),
      'dueTime': '06:00',
      'completed': completed,
      'completedAt': null,
      'ownerId': 'owner-1',
      'createdAt': '2026-09-01T00:00:00.000Z',
    });

void main() {
  const bred = '2026-09-21';
  String day(int n) => addCheckDays(bred, n);

  test('waiting: both windows on their first days; due in the window; missed on the last day', () {
    expect(
      [for (final e in heatWindowEntries([_breeding(bred)], const [], {}, day(10))) (e.round, e.state, e.date)],
      [(1, 'upcoming', day(18)), (2, 'upcoming', day(38))],
    );
    expect(heatWindowEntries([_breeding(bred)], const [], {}, day(20)).first.state, 'due');
    final late = heatWindowEntries([_breeding(bred)], const [], {}, day(26)).first;
    expect((late.state, late.date), ('missed', day(24)));
  });

  test('a recorded check is done on its day; a heat task replaces her open window', () {
    final checks = [_check(bred, 21, 'no-heat')];
    final out = heatWindowEntries([_breeding(bred)], checks, {}, day(22));
    expect((out.first.state, out.first.date, out.first.doneKey), ('done', day(21), 'heatRowNoHeat'));
    expect([for (final e in heatWindowEntries([_breeding(bred)], checks, {'s1'}, day(22))) e.state], ['done']);
  });

  test('after the decision only recorded checks stay; farrowed: nothing', () {
    final out = heatWindowEntries([_breeding(bred, status: 'unsuccessful')], [_check(bred, 20, 'heat')], {}, day(30));
    expect([for (final e in out) (e.state, e.bad)], [('done', true)]);
    expect(heatWindowEntries([_breeding(bred, completed: true)], [_check(bred, 20, 'no-heat')], {}, day(30)), isEmpty);
  });

  group('buildCalendarEvents', () {
    final recent = addCheckDays(todayString(), -20); // Day 20: in her 1st window

    test('Expected Farrowing: "if pregnant" while waiting; none once unsuccessful', () {
      final waiting = buildCalendarEvents(breedings: [_breeding(recent)], tasks: const [], sows: const []);
      expect(waiting.where((e) => e.type == CalEventType.farrowing).single.tentative, isTrue);
      final failed = buildCalendarEvents(
          breedings: [_breeding(recent, status: 'unsuccessful')], tasks: const [], sows: const []);
      expect(failed.where((e) => e.type == CalEventType.farrowing), isEmpty);
    });

    test('heat windows show under Heat Check — but not beside her open Heat Check task', () {
      final events = buildCalendarEvents(
          breedings: [_breeding(recent)], tasks: const [], sows: const [], checks: const []);
      final heat = events.where((e) => e.type == CalEventType.heat).toList();
      expect(heat.map((e) => e.heat!.state), ['due', 'upcoming']);
      expect(heat.every((e) => e.category == CalCategory.heatCheck), isTrue);
      expect(calendarEventOverdue(heat.first), isFalse);

      final withTask = buildCalendarEvents(
          breedings: [_breeding(recent)], tasks: [_heatTask()], sows: const [], checks: const []);
      expect(withTask.where((e) => e.type == CalEventType.heat), isEmpty);
    });
  });
}

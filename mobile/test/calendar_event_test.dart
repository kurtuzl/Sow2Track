import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/calendar/calendar_event.dart';
import 'package:mobile/calendar/widgets/month_grid.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';

Breeding _breeding({
  required String id,
  required String sowNumber,
  required String efd,
  bool completed = false,
}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': 'sow-$id',
      'sowNumber': sowNumber,
      'breed': 'Landrace',
      'breedingDate': '2026-05-01',
      'gestationDays': 114,
      'expectedFarrowingDate': efd,
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': completed,
      'ownerId': 'owner-1',
    });

Task _task({
  required String id,
  String title = 'Task',
  String category = 'general',
  String? sowId,
  required String dueDate,
  String dueTime = '09:00',
  bool completed = false,
}) =>
    Task.fromJson({
      'id': id,
      'title': title,
      'description': '',
      'category': category,
      'sowId': sowId,
      'dueDate': dueDate,
      'dueTime': dueTime,
      'completed': completed,
      'completedAt': null,
      'ownerId': 'owner-1',
      'createdAt': '2026-09-01T00:00:00.000Z',
    });

Sow _sow(String id, String tag) => Sow.fromJson({
      'id': id,
      'tagId': tag,
      'breed': 'Yorkshire',
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
    });

void main() {
  group('buildCalendarEvents', () {
    test('emits a farrowing-due event per non-completed breeding on its EFD', () {
      final events = buildCalendarEvents(
        breedings: [
          _breeding(id: '1', sowNumber: 'SW-001', efd: '2026-09-20'),
          _breeding(
              id: '2', sowNumber: 'SW-002', efd: '2026-08-01', completed: true),
        ],
        tasks: const [],
        sows: const [],
      );

      expect(events, hasLength(1));
      final e = events.single;
      expect(e.type, CalEventType.farrowing);
      expect(e.date, '2026-09-20');
      expect(e.title, 'SW-001 — Expected Farrowing');
      expect(e.sowNumber, 'SW-001');
      expect(e.category, TaskCategory.farrowing);
      expect(e.id, 'breeding-1');
      expect(e.sourceId, '1');
      expect(e.time, isNull);
    });

    test('task event carries title, related-sow tag, time and category', () {
      final events = buildCalendarEvents(
        breedings: const [],
        tasks: [
          _task(
              id: 't1',
              title: 'Vaccinate',
              category: 'health-monitoring',
              sowId: 'sow-7',
              dueTime: '14:30',
              dueDate: '2026-09-10'),
        ],
        sows: [_sow('sow-7', 'SW-007')],
      );

      final e = events.single;
      expect(e.type, CalEventType.task);
      expect(e.date, '2026-09-10');
      expect(e.title, 'Vaccinate');
      expect(e.sowNumber, 'SW-007'); // related sow tag pill
      expect(e.time, '14:30');
      expect(e.category, TaskCategory.healthMonitoring);
      expect(e.id, 'task-t1');
      expect(e.sowId, 'sow-7');
    });

    test('task event with no sow has a null sowNumber', () {
      final events = buildCalendarEvents(
        breedings: const [],
        tasks: [
          _task(
              id: 't2',
              title: 'Order feed',
              category: 'feeding',
              dueDate: '2026-09-11'),
        ],
        sows: const [],
      );

      final e = events.single;
      expect(e.title, 'Order feed');
      expect(e.sowNumber, isNull);
      expect(e.category, TaskCategory.feeding);
    });

    test('completed tasks are excluded', () {
      final events = buildCalendarEvents(
        breedings: const [],
        tasks: [
          _task(id: 't3', dueDate: '2026-09-01', completed: true),
          _task(id: 't4', dueDate: '2026-09-02'),
        ],
        sows: const [],
      );
      expect(events.map((e) => e.sourceId), ['t4']);
    });

    test('events are sorted by date ascending', () {
      final events = buildCalendarEvents(
        breedings: [_breeding(id: '1', sowNumber: 'SW-1', efd: '2026-12-01')],
        tasks: [
          _task(id: 'a', dueDate: '2026-09-15'),
          _task(id: 'b', dueDate: '2026-07-04'),
        ],
        sows: const [],
      );
      expect(events.map((e) => e.date),
          ['2026-07-04', '2026-09-15', '2026-12-01']);
    });
  });

  group('eventMatchesFilter', () {
    final farrowing = buildCalendarEvents(
      breedings: [_breeding(id: '1', sowNumber: 'SW-001', efd: '2026-09-20')],
      tasks: const [],
      sows: const [],
    ).single;

    test('null filter ("All") matches everything', () {
      expect(eventMatchesFilter(farrowing, null), isTrue);
    });

    test('category filter matches only its own category', () {
      expect(eventMatchesFilter(farrowing, TaskCategory.farrowing), isTrue);
      expect(eventMatchesFilter(farrowing, TaskCategory.feeding), isFalse);
    });
  });

  group('buildMonthGrid', () {
    test('September 2026: two leading blanks then 1..30, no adjacent months', () {
      final cells = buildMonthGrid(2026, 9);

      // Sept 1 2026 is a Tuesday → Sun, Mon are blank.
      expect(cells[0], isNull);
      expect(cells[1], isNull);
      expect(cells[2], 1);
      expect(cells.whereType<int>().toList(),
          List<int>.generate(30, (i) => i + 1));
      expect(cells.last, 30);
      expect(cells.length, 32); // 2 blanks + 30 days, no trailing padding
    });

    test('leading blank count equals the 1st-of-month weekday offset', () {
      // Nov 2026: Nov 1 2026 is a Sunday → zero leading blanks.
      final nov = buildMonthGrid(2026, 11);
      expect(nov.first, 1);
      expect(nov.whereType<int>().length, 30);
    });

    test('handles a December → January boundary (no Jan cells added)', () {
      final dec = buildMonthGrid(2026, 12);
      expect(dec.whereType<int>().toList(),
          List<int>.generate(31, (i) => i + 1));
      expect(dec.last, 31);
    });
  });
}

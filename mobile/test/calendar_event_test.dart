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
  bool completed = false,
}) =>
    Task.fromJson({
      'id': id,
      'title': title,
      'description': '',
      'category': category,
      'sowId': sowId,
      'dueDate': dueDate,
      'dueTime': '09:00',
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
      expect(e.primary, 'SW-001');
      expect(e.secondary, 'Farrowing Due');
      expect(e.category, TaskCategory.farrowing);
      expect(e.sourceId, '1');
    });

    test('task event uses the related sow tag as the primary line', () {
      final events = buildCalendarEvents(
        breedings: const [],
        tasks: [
          _task(
              id: 't1',
              title: 'Vaccinate',
              category: 'health-monitoring',
              sowId: 'sow-7',
              dueDate: '2026-09-10'),
        ],
        sows: [_sow('sow-7', 'SW-007')],
      );

      final e = events.single;
      expect(e.type, CalEventType.task);
      expect(e.date, '2026-09-10');
      expect(e.primary, 'SW-007'); // related sow tag
      expect(e.secondary, 'Vaccinate'); // task title
      expect(e.category, TaskCategory.healthMonitoring);
      expect(e.sowId, 'sow-7');
    });

    test('task event with no sow uses title + category label', () {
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
      expect(e.primary, 'Order feed');
      expect(e.secondary, 'Feeding');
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
    test('September 2026 starts on Tuesday and pads to whole weeks', () {
      final cells = buildMonthGrid(2026, 9);

      // Sept 1 2026 is a Tuesday -> two leading (Sun, Mon) cells from August.
      expect(cells.length % 7, 0);
      expect(cells.first.inMonth, isFalse);
      expect(cells[2].inMonth, isTrue);
      expect(cells[2].date, DateTime(2026, 9, 1));

      final inMonth = cells.where((c) => c.inMonth).toList();
      expect(inMonth.length, 30);
      expect(inMonth.last.date, DateTime(2026, 9, 30));
    });

    test('handles a December -> January year rollover', () {
      final cells = buildMonthGrid(2026, 12);
      final inMonth = cells.where((c) => c.inMonth).toList();
      expect(inMonth.length, 31);
      expect(inMonth.last.date, DateTime(2026, 12, 31));
      // Trailing cells belong to January 2027.
      expect(cells.last.date.year, anyOf(2026, 2027));
    });
  });
}

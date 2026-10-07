import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/models/task.dart';

void main() {
  group('TaskCategory.fromWire', () {
    test('maps each backend string to its enum value', () {
      expect(TaskCategory.fromWire('general'), TaskCategory.general);
      expect(TaskCategory.fromWire('feeding'), TaskCategory.feeding);
      expect(TaskCategory.fromWire('cleaning'), TaskCategory.cleaning);
      expect(
        TaskCategory.fromWire('health-monitoring'),
        TaskCategory.healthMonitoring,
      );
      expect(TaskCategory.fromWire('farrowing'), TaskCategory.farrowing);
    });

    test('falls back to general for unknown / null', () {
      expect(TaskCategory.fromWire('nope'), TaskCategory.general);
      expect(TaskCategory.fromWire(null), TaskCategory.general);
    });

    test('falls back to general for the removed "assisted-farrowing" category (legacy data safety)', () {
      expect(TaskCategory.fromWire('assisted-farrowing'), TaskCategory.general);
    });

    test('wire round-trips', () {
      for (final category in TaskCategory.values) {
        expect(TaskCategory.fromWire(category.wire), category);
      }
    });
  });

  group('Task.fromJson', () {
    test('maps the backend serializeTask shape', () {
      final task = Task.fromJson({
        'id': 'task-1',
        'title': 'Vaccinate herd',
        'description': 'Round 2',
        'category': 'health-monitoring',
        'sowId': 'sow-9',
        'dueDate': '2026-09-10',
        'dueTime': '14:30',
        'completed': false,
        'completedAt': null,
        'ownerId': 'owner-1',
        'createdAt': '2026-09-01T02:00:00.000Z',
      });

      expect(task.id, 'task-1');
      expect(task.title, 'Vaccinate herd');
      expect(task.category, TaskCategory.healthMonitoring);
      expect(task.sowId, 'sow-9');
      expect(task.dueDate, '2026-09-10');
      expect(task.dueTime, '14:30');
      expect(task.completed, isFalse);
      expect(task.completedAt, isNull);
      expect(task.createdAt, isNotNull);
    });

    test('treats null / empty sowId as no related sow', () {
      expect(Task.fromJson(_base({'sowId': null})).sowId, isNull);
      expect(Task.fromJson(_base({'sowId': ''})).sowId, isNull);
      expect(Task.fromJson(_base({'sowId': 'sow-3'})).sowId, 'sow-3');
    });

    test('defaults dueTime and keeps completedAt as a plain string', () {
      final task = Task.fromJson(_base({
        'dueTime': null,
        'completed': true,
        'completedAt': '2026-09-05',
      }));
      expect(task.dueTime, '09:00');
      expect(task.completed, isTrue);
      expect(task.completedAt, '2026-09-05');
    });

    test('reads the creator separately from the assignee and the completer', () {
      final task = Task.fromJson(_base({
        'assignedTo': 'c2', // reassigned by the Owner
        'createdBy': 'uid-c1',
        'createdByRole': 'caretaker',
        'createdByName': 'Juan',
        'completed': true,
        'completedByRole': 'owner',
        'completedByName': 'Kurt',
      }));
      expect(task.createdByCaretaker, isTrue);
      expect(task.createdByName, 'Juan');
      expect(task.assignedTo, 'c2');
      expect(task.completedByRole, 'owner');
    });

    test('an Owner-created / legacy task is not caretaker-created', () {
      expect(Task.fromJson(_base({'createdByRole': 'owner'})).createdByCaretaker, isFalse);
      expect(Task.fromJson(_base({})).createdByCaretaker, isFalse);
    });
  });
}

Map<String, dynamic> _base(Map<String, dynamic> overrides) => {
      'id': 't',
      'title': 'T',
      'description': '',
      'category': 'general',
      'sowId': null,
      'dueDate': '2026-09-01',
      'dueTime': '09:00',
      'completed': false,
      'completedAt': null,
      'ownerId': 'owner-1',
      'createdAt': '2026-09-01T00:00:00.000Z',
      ...overrides,
    };

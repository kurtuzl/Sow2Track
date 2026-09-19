import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/models/notification.dart';

void main() {
  group('AppNotificationType.fromWire', () {
    test('maps each backend string to its enum value', () {
      expect(
        AppNotificationType.fromWire('farrowingReminder'),
        AppNotificationType.farrowingReminder,
      );
      expect(
        AppNotificationType.fromWire('taskReminder'),
        AppNotificationType.taskReminder,
      );
      expect(
        AppNotificationType.fromWire('taskOverdue'),
        AppNotificationType.taskOverdue,
      );
      expect(
        AppNotificationType.fromWire('sowAttention'),
        AppNotificationType.sowAttention,
      );
    });

    test('returns null for unknown / null (never crashes the list)', () {
      expect(AppNotificationType.fromWire('somethingElse'), isNull);
      expect(AppNotificationType.fromWire(null), isNull);
    });
  });

  group('AppNotification.fromJson', () {
    test('maps the backend serializeNotification shape', () {
      final notification = AppNotification.fromJson({
        'id': 'farrowingReminder_breeding-1',
        'type': 'farrowingReminder',
        'sowId': 'sow-1',
        'breedingId': 'breeding-1',
        'taskId': null,
        'healthAssessmentId': null,
        'data': {'sowNumber': 'SW-001', 'days': 3},
        'read': false,
        'readAt': null,
        'createdAt': '2026-01-01T00:00:00.000Z',
      });

      expect(notification.id, 'farrowingReminder_breeding-1');
      expect(notification.type, AppNotificationType.farrowingReminder);
      expect(notification.sowId, 'sow-1');
      expect(notification.breedingId, 'breeding-1');
      expect(notification.taskId, isNull);
      expect(notification.sowNumber, 'SW-001');
      expect(notification.days, 3);
      expect(notification.read, isFalse);
      expect(notification.readAt, isNull);
      expect(notification.createdAt, isNotNull);
    });

    test('taskOverdue carries taskTitle and dueDate', () {
      final notification = AppNotification.fromJson({
        'id': 'taskOverdue_task-1',
        'type': 'taskOverdue',
        'sowId': null,
        'breedingId': null,
        'taskId': 'task-1',
        'healthAssessmentId': null,
        'data': {'taskTitle': 'Feed sows', 'dueDate': '2026-01-01'},
        'read': true,
        'readAt': '2026-01-02T00:00:00.000Z',
        'createdAt': '2026-01-01T00:00:00.000Z',
      });

      expect(notification.type, AppNotificationType.taskOverdue);
      expect(notification.taskTitle, 'Feed sows');
      expect(notification.dueDate, '2026-01-01');
      expect(notification.read, isTrue);
      expect(notification.readAt, isNotNull);
    });

    test('missing data map defaults to empty, never throws', () {
      final notification = AppNotification.fromJson({
        'id': 'n1',
        'type': 'sowAttention',
        'sowId': 'sow-1',
      });
      expect(notification.sowNumber, isNull);
      expect(notification.days, 0);
      expect(notification.read, isFalse);
    });
  });

  group('AppNotification.copyWith', () {
    test('toggles read without touching other fields', () {
      final original = AppNotification.fromJson({
        'id': 'n1',
        'type': 'sowAttention',
        'sowId': 'sow-1',
        'data': {'sowNumber': 'SW-002'},
        'read': false,
      });
      final updated = original.copyWith(read: true);
      expect(updated.read, isTrue);
      expect(updated.id, original.id);
      expect(updated.sowNumber, original.sowNumber);
    });
  });
}

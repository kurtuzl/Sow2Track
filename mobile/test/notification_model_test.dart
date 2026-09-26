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

    test('maps each Phase 11 Owner-notify-on-Caretaker-action type', () {
      expect(AppNotificationType.fromWire('caretakerJoined'), AppNotificationType.caretakerJoined);
      expect(
        AppNotificationType.fromWire('invitationDeclined'),
        AppNotificationType.invitationDeclined,
      );
      expect(
        AppNotificationType.fromWire('caretakerLeaveRequested'),
        AppNotificationType.caretakerLeaveRequested,
      );
      expect(AppNotificationType.fromWire('taskCompleted'), AppNotificationType.taskCompleted);
      expect(
        AppNotificationType.fromWire('farrowingRecorded'),
        AppNotificationType.farrowingRecorded,
      );
    });

    test('maps the Phase 12 farmInvitation type', () {
      expect(AppNotificationType.fromWire('farmInvitation'), AppNotificationType.farmInvitation);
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

    test('sowAttention carries riskLevel (Phase 11 — high or medium)', () {
      final notification = AppNotification.fromJson({
        'id': 'n1',
        'type': 'sowAttention',
        'sowId': 'sow-1',
        'data': {'sowNumber': 'SW-001', 'riskLevel': 'medium'},
      });
      expect(notification.riskLevel, 'medium');
    });

    test('caretakerLeaveRequested carries caretakerName and the sow/task counts', () {
      final notification = AppNotification.fromJson({
        'id': 'n1',
        'type': 'caretakerLeaveRequested',
        'data': {'caretakerName': 'Maria Santos', 'assignedSowCount': 3, 'activeTaskCount': 2},
      });
      expect(notification.type, AppNotificationType.caretakerLeaveRequested);
      expect(notification.caretakerName, 'Maria Santos');
      expect(notification.assignedSowCount, 3);
      expect(notification.activeTaskCount, 2);
    });

    test('farrowingRecorded carries caretakerName, sowNumber, and litter counts', () {
      final notification = AppNotification.fromJson({
        'id': 'n1',
        'type': 'farrowingRecorded',
        'sowId': 'sow-1',
        'breedingId': 'breeding-1',
        'data': {
          'caretakerName': 'Maria Santos',
          'sowNumber': 'SW-001',
          'bornAlive': 8,
          'totalBorn': 10,
        },
      });
      expect(notification.caretakerName, 'Maria Santos');
      expect(notification.sowNumber, 'SW-001');
      expect(notification.bornAlive, 8);
      expect(notification.totalBorn, 10);
    });

    test('farmInvitation carries caretakerId, farmName, and invitationOwnerName (Phase 12)', () {
      final notification = AppNotification.fromJson({
        'id': 'n1',
        'type': 'farmInvitation',
        'caretakerId': 'caretaker-b',
        'data': {'farmName': 'Blue Ridge Farm', 'ownerName': 'Juan Dela Cruz'},
      });
      expect(notification.type, AppNotificationType.farmInvitation);
      expect(notification.caretakerId, 'caretaker-b');
      expect(notification.farmName, 'Blue Ridge Farm');
      expect(notification.invitationOwnerName, 'Juan Dela Cruz');
    });

    test('caretakerId is null when the backend omits it (every other notification type)', () {
      final notification = AppNotification.fromJson({
        'id': 'n1',
        'type': 'sowAttention',
        'data': {'sowNumber': 'SW-001'},
      });
      expect(notification.caretakerId, isNull);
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

    test('preserves caretakerId (Phase 12)', () {
      final original = AppNotification.fromJson({
        'id': 'n1',
        'type': 'farmInvitation',
        'caretakerId': 'caretaker-b',
        'data': {'farmName': 'Blue Ridge Farm'},
        'read': false,
      });
      final updated = original.copyWith(read: true);
      expect(updated.caretakerId, 'caretaker-b');
    });
  });
}

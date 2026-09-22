import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/services/my_notification_api.dart';
import 'package:mobile/state/my_notification_controller.dart';

Future<String?> _noToken() async => null;

AppNotification _notification(String id, {bool read = false}) => AppNotification.fromJson({
      'id': id,
      'type': 'sowAttention',
      'sowId': 'sow-1',
      'data': {'sowNumber': 'SW-001'},
      'read': read,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyNotificationApi extends MyNotificationApi {
  _FakeMyNotificationApi(this._notifications, this._unreadCount)
      : super(ApiClient(tokenProvider: _noToken));

  final List<AppNotification> _notifications;
  final int _unreadCount;
  bool failMarkRead = false;
  bool failMarkAllRead = false;
  int listCalls = 0;
  final List<String> markReadCalls = [];
  int markAllReadCalls = 0;

  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async {
    listCalls += 1;
    return (notifications: _notifications, unreadCount: _unreadCount);
  }

  @override
  Future<AppNotification> markRead(String id) async {
    markReadCalls.add(id);
    if (failMarkRead) throw ApiException('nope');
    return _notification(id, read: true);
  }

  @override
  Future<int> markAllRead() async {
    markAllReadCalls += 1;
    if (failMarkAllRead) throw ApiException('nope');
    return _notifications.length;
  }
}

void main() {
  group('MyNotificationController.load', () {
    test('populates notifications and unreadCount', () async {
      final api = _FakeMyNotificationApi([_notification('n1'), _notification('n2')], 2);
      final controller = MyNotificationController(api: api);

      await controller.load();

      expect(controller.status, MyNotificationLoadStatus.ready);
      expect(controller.initialised, isTrue);
      expect(controller.notifications, hasLength(2));
      expect(controller.unreadCount, 2);
    });

    test('ensureLoaded only fetches once', () async {
      final api = _FakeMyNotificationApi([_notification('n1')], 1);
      final controller = MyNotificationController(api: api);

      await controller.ensureLoaded();
      await controller.ensureLoaded();

      expect(api.listCalls, 1);
    });

    test('surfaces an API error and stays uninitialised', () async {
      final controller = MyNotificationController(api: _FailingMyNotificationApi());

      await controller.load();

      expect(controller.status, MyNotificationLoadStatus.error);
      expect(controller.initialised, isFalse);
      expect(controller.error, isNotNull);
    });
  });

  group('MyNotificationController.markRead', () {
    test('optimistically marks read and decrements the unread count', () async {
      final api = _FakeMyNotificationApi([_notification('n1'), _notification('n2')], 2);
      final controller = MyNotificationController(api: api);
      await controller.load();

      await controller.markRead('n1');

      expect(controller.notifications.firstWhere((n) => n.id == 'n1').read, isTrue);
      expect(controller.unreadCount, 1);
      expect(api.markReadCalls, ['n1']);
    });

    test('reverts on failure', () async {
      final api = _FakeMyNotificationApi([_notification('n1')], 1)..failMarkRead = true;
      final controller = MyNotificationController(api: api);
      await controller.load();

      await controller.markRead('n1');

      expect(controller.notifications.first.read, isFalse);
      expect(controller.unreadCount, 1);
    });

    test('is a no-op for an already-read notification', () async {
      final api = _FakeMyNotificationApi([_notification('n1', read: true)], 0);
      final controller = MyNotificationController(api: api);
      await controller.load();

      await controller.markRead('n1');

      expect(api.markReadCalls, isEmpty);
    });
  });

  group('MyNotificationController.markAllRead', () {
    test('marks every notification read and zeroes the count', () async {
      final api = _FakeMyNotificationApi([_notification('n1'), _notification('n2')], 2);
      final controller = MyNotificationController(api: api);
      await controller.load();

      await controller.markAllRead();

      expect(controller.notifications.every((n) => n.read), isTrue);
      expect(controller.unreadCount, 0);
      expect(api.markAllReadCalls, 1);
    });

    test('reverts on failure', () async {
      final api = _FakeMyNotificationApi([_notification('n1'), _notification('n2')], 2)
        ..failMarkAllRead = true;
      final controller = MyNotificationController(api: api);
      await controller.load();

      await controller.markAllRead();

      expect(controller.notifications.every((n) => !n.read), isTrue);
      expect(controller.unreadCount, 2);
    });
  });

  group('MyNotificationController.reset', () {
    test('clears cached notifications and load state', () async {
      final api = _FakeMyNotificationApi([_notification('n1')], 1);
      final controller = MyNotificationController(api: api);
      await controller.load();

      controller.reset();

      expect(controller.notifications, isEmpty);
      expect(controller.unreadCount, 0);
      expect(controller.initialised, isFalse);
      expect(controller.status, MyNotificationLoadStatus.idle);
    });
  });
}

class _FailingMyNotificationApi extends MyNotificationApi {
  _FailingMyNotificationApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async {
    throw ApiException('boom', statusCode: 500);
  }
}

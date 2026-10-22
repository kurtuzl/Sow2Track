import 'package:flutter/foundation.dart';

import '../core/errors.dart';
import '../models/notification.dart';
import '../services/my_notification_api.dart';

/// Load state of the Caretaker's own notification list
/// (`GET /api/notifications/mine`).
enum MyNotificationLoadStatus { idle, loading, ready, error }

/// Owns the signed-in Caretaker's own in-app notification list — Phase 10.
/// Same lazy/on-demand generation, no push, no background scheduler as
/// Owner's [NotificationController] (`state/notification_controller.dart`),
/// which this mirrors exactly but never touches — a Caretaker's own separate
/// state stack, matching `MyHomeController`/`MySowConditionController`/
/// `MyCaretakerController`.
class MyNotificationController extends ChangeNotifier {
  MyNotificationController({required this.api});

  final MyNotificationApi api;

  MyNotificationLoadStatus _status = MyNotificationLoadStatus.idle;
  MyNotificationLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<AppNotification> _notifications = const [];
  List<AppNotification> get notifications => _notifications;

  int _unreadCount = 0;
  int get unreadCount => _unreadCount;

  /// Fetches the list (+ triggers generation). Pass [silent] for a background
  /// refresh (opening the sheet again, pull-to-refresh) so the list stays on
  /// screen while it reloads.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = MyNotificationLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final result = await api.list();
      // Unknown types are dropped, and the badge counts exactly what the
      // list can show.
      _notifications = knownNotifications(result.notifications);
      _unreadCount = _notifications.where((n) => !n.read).length;
      _initialised = true;
      _status = MyNotificationLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = MyNotificationLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops the cached list. Called by the composition root whenever the
  /// authenticated Firebase account changes (or signs out), so one account's
  /// notifications can never linger for another.
  void reset() {
    if (!_initialised &&
        _notifications.isEmpty &&
        _unreadCount == 0 &&
        _status == MyNotificationLoadStatus.idle) {
      return;
    }
    _notifications = const [];
    _unreadCount = 0;
    _initialised = false;
    _status = MyNotificationLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  /// Marks one notification read — optimistic, reverted inline on failure.
  Future<void> markRead(String id) async {
    final index = _notifications.indexWhere((n) => n.id == id);
    if (index == -1 || _notifications[index].read) return;

    final previous = _notifications[index];
    _notifications = [
      for (final n in _notifications) n.id == id ? n.copyWith(read: true) : n,
    ];
    _unreadCount = _unreadCount > 0 ? _unreadCount - 1 : 0;
    notifyListeners();

    try {
      await api.markRead(id);
    } catch (_) {
      _notifications = [
        for (final n in _notifications) n.id == id ? previous : n,
      ];
      _unreadCount += 1;
      notifyListeners();
    }
  }

  Future<void> markAllRead() async {
    final unread = _notifications.where((n) => !n.read).toList();
    if (unread.isEmpty) return;

    _notifications = [for (final n in _notifications) n.copyWith(read: true)];
    _unreadCount = 0;
    notifyListeners();

    try {
      await api.markAllRead();
    } catch (_) {
      final unreadIds = unread.map((n) => n.id).toSet();
      _notifications = [
        for (final n in _notifications)
          unreadIds.contains(n.id) ? n.copyWith(read: false) : n,
      ];
      _unreadCount = unread.length;
      notifyListeners();
    }
  }
}

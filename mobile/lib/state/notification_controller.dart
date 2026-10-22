import 'package:flutter/foundation.dart';

import '../core/errors.dart';
import '../models/notification.dart';
import '../services/notification_api.dart';

/// Load state of the notification list (`GET /api/notifications`).
enum NotificationLoadStatus { idle, loading, ready, error }

/// Owns the Owner's in-app notification list (Phase 4 — lazy/on-demand
/// generation, no push, no background scheduler; see the Phase 4 checkpoint
/// report). `load()`/`refresh()` are the only things that trigger the
/// backend to generate anything new — there is no polling here, matching the
/// "in-app only, on request" design.
class NotificationController extends ChangeNotifier {
  NotificationController({required this.notificationApi});

  final NotificationApi notificationApi;

  NotificationLoadStatus _status = NotificationLoadStatus.idle;
  NotificationLoadStatus get status => _status;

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
      _status = NotificationLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final result = await notificationApi.list();
      // Unknown types are dropped, and the badge counts exactly what the
      // list can show.
      _notifications = knownNotifications(result.notifications);
      _unreadCount = _notifications.where((n) => !n.read).length;
      _initialised = true;
      _status = NotificationLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = NotificationLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops the cached list. Called by the composition root whenever the
  /// authenticated Firebase account (or active farm) changes, so one
  /// account's/farm's notifications can never linger for another.
  void reset() {
    if (!_initialised &&
        _notifications.isEmpty &&
        _unreadCount == 0 &&
        _status == NotificationLoadStatus.idle) {
      return;
    }
    _notifications = const [];
    _unreadCount = 0;
    _initialised = false;
    _status = NotificationLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  /// Marks one notification read — optimistic, matching TaskController's
  /// mutate-then-reconcile style, but reverted inline on failure rather than
  /// via a full reload (the list otherwise stays put).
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
      await notificationApi.markRead(id);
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
      await notificationApi.markAllRead();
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

import '../core/api_client.dart';
import '../models/notification.dart';

/// Wraps `/api/notifications/mine*` (Caretaker-only on the backend). Mirrors
/// [NotificationApi]'s shape exactly, but every request carries the caller's
/// own caretaker identity server-side (resolved from the Firebase ID token —
/// never a client-supplied id) and only ever returns notifications scoped to
/// their own assigned sows / Phase 5 task visibility. Kept separate from
/// [NotificationApi], which is the Owner-side farm-wide client — the two
/// roles never share state. `list()` both triggers the backend's lazy/
/// on-demand generation and returns the current list in one request, same as
/// the Owner path — Phase 10 has no push notifications and no background
/// scheduler.
class MyNotificationApi {
  MyNotificationApi(this._client);

  final ApiClient _client;

  Future<({List<AppNotification> notifications, int unreadCount})> list() async {
    final data =
        await _client.get('/api/notifications/mine') as Map<String, dynamic>;
    final items = data['notifications'] as List<dynamic>? ?? const [];
    return (
      notifications: items
          .whereType<Map<String, dynamic>>()
          .map(AppNotification.fromJson)
          .toList(),
      unreadCount: (data['unreadCount'] as num?)?.toInt() ?? 0,
    );
  }

  Future<AppNotification> markRead(String id) async {
    final data = await _client.post('/api/notifications/mine/$id/read')
        as Map<String, dynamic>;
    return AppNotification.fromJson(data['notification'] as Map<String, dynamic>);
  }

  Future<int> markAllRead() async {
    final data = await _client.post('/api/notifications/mine/read-all')
        as Map<String, dynamic>;
    return (data['updated'] as num?)?.toInt() ?? 0;
  }
}

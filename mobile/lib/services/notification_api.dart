import '../core/api_client.dart';
import '../models/notification.dart';

/// Wraps `/api/notifications` (Owner-only, farm-scoped on the backend).
/// Mirrors the Web `web/src/lib/api/notifications.ts` client. `list()` both
/// triggers the backend's lazy/on-demand generation and returns the current
/// list in one request — Phase 4 has no push notifications and no background
/// scheduler (see the Phase 4 checkpoint report), so nothing generates while
/// the app is closed. Every request carries the Firebase ID token as a Bearer
/// header via [ApiClient].
class NotificationApi {
  NotificationApi(this._client);

  final ApiClient _client;

  Future<({List<AppNotification> notifications, int unreadCount})> list() async {
    final data = await _client.get('/api/notifications') as Map<String, dynamic>;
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
    final data =
        await _client.post('/api/notifications/$id/read') as Map<String, dynamic>;
    return AppNotification.fromJson(data['notification'] as Map<String, dynamic>);
  }

  Future<int> markAllRead() async {
    final data =
        await _client.post('/api/notifications/read-all') as Map<String, dynamic>;
    return (data['updated'] as num?)?.toInt() ?? 0;
  }
}

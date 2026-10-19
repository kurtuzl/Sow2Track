import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../core/api_client.dart';

/// Push pop-ups (Android, Firebase Cloud Messaging). After sign-in it asks
/// once for permission, saves this phone's device ID to the server
/// (`POST /api/users/push-token`) and keeps it fresh; on log out the server
/// forgets the phone. The server writes the pop-up text (the same as the 🔔
/// list), so a closed app still shows the full message. Tapping a pop-up
/// calls [onOpen] (the app opens the 🔔 list); one arriving while the app is
/// open shows too, and calls [onReceived] (the bell refreshes).
class PushService {
  PushService(this._client);

  final ApiClient _client;

  /// The Android channel the server sends to (pushSender.js).
  static const channelId = 'sow2track_alerts';
  static const _channelName = 'Sow2Track alerts';
  static const _icon = 'ic_stat_notify';

  VoidCallback? onOpen;
  VoidCallback? onReceived;

  final _local = FlutterLocalNotificationsPlugin();
  final _subs = <StreamSubscription<dynamic>>[];
  bool _started = false;
  String? _token;

  /// Signed in: ask once, save this phone, listen. Never throws.
  Future<void> start() async {
    if (_started) return;
    _started = true;
    try {
      await _local.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings(_icon)),
        onDidReceiveNotificationResponse: (_) => onOpen?.call(),
      );
      await _local
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
          ?.createNotificationChannel(
            const AndroidNotificationChannel(channelId, _channelName, importance: Importance.high),
          );

      final messaging = FirebaseMessaging.instance;
      final permission = await messaging.requestPermission();
      if (permission.authorizationStatus == AuthorizationStatus.denied) return;

      _token = await messaging.getToken();
      if (_token != null) await _save(_token!);
      _subs
        ..add(messaging.onTokenRefresh.listen((t) {
          _token = t;
          _save(t);
        }))
        ..add(FirebaseMessaging.onMessage.listen(_showWhileOpen))
        ..add(FirebaseMessaging.onMessageOpenedApp.listen((_) => onOpen?.call()));
      // Opened from a pop-up while the app was closed.
      if (await messaging.getInitialMessage() != null) onOpen?.call();
    } catch (error) {
      debugPrint('push: $error');
    }
  }

  /// Log out (while still signed in): the server forgets this phone.
  Future<void> stop() async {
    final token = _token;
    _started = false;
    _token = null;
    for (final s in _subs) {
      await s.cancel();
    }
    _subs.clear();
    if (token != null) {
      try {
        await _client.delete('/api/users/push-token', body: {'token': token});
      } catch (_) {}
    }
    try {
      await FirebaseMessaging.instance.deleteToken();
    } catch (_) {}
  }

  Future<void> _save(String token) async {
    try {
      await _client.post('/api/users/push-token', body: {'token': token});
    } catch (error) {
      debugPrint('push: could not save this phone: $error');
    }
  }

  // Android doesn't show a pop-up for an app that's open — show it ourselves.
  Future<void> _showWhileOpen(RemoteMessage message) async {
    onReceived?.call();
    final n = message.notification;
    if (n == null) return;
    await _local.show(
      id: message.messageId.hashCode,
      title: n.title,
      body: n.body,
      notificationDetails: const NotificationDetails(
        android: AndroidNotificationDetails(
          channelId,
          _channelName,
          importance: Importance.high,
          priority: Priority.high,
          icon: _icon,
        ),
      ),
    );
  }
}

import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/timezone.dart' as tz;

import '../core/api_client.dart';

/// One reminder the server says is coming (`GET /api/notifications/upcoming`,
/// Caretaker: `/mine/upcoming`): when, and the pop-up text as it will read
/// then. [sig] = the due date/time it was planned for.
class UpcomingReminder {
  const UpcomingReminder({
    required this.eventKey,
    required this.at,
    required this.title,
    required this.body,
    required this.sig,
    this.farmId,
  });

  final String eventKey;
  final DateTime at;
  final String title;
  final String body;
  final String sig;

  /// Its farm (an Owner with several farms): tapping it opens that farm.
  final String? farmId;

  static UpcomingReminder? fromJson(Map<String, dynamic> json) {
    final at = DateTime.tryParse(json['at'] as String? ?? '');
    final key = json['eventKey'] as String? ?? '';
    if (at == null || key.isEmpty) return null;
    return UpcomingReminder(
      eventKey: key,
      at: at,
      title: json['title'] as String? ?? '',
      body: json['body'] as String? ?? '',
      sig: json['sig'] as String? ?? '',
      farmId: json['farmId'] as String?,
    );
  }
}

/// What this phone planned: event key → when and for which due date/time.
class PlannedReminder {
  const PlannedReminder(this.at, this.sig);

  final DateTime at;
  final String sig;

  Map<String, Object> toJson() => {'at': at.millisecondsSinceEpoch, 'sig': sig};

  static PlannedReminder? fromJson(Object? json) {
    if (json is! Map) return null;
    final at = json['at'];
    if (at is! int) return null;
    return PlannedReminder(DateTime.fromMillisecondsSinceEpoch(at), json['sig'] as String? ?? '');
  }
}

/// The notification id for a reminder — the same every time (Dart's own
/// `hashCode` changes between runs), so planning again replaces it.
int reminderIdOf(String eventKey) {
  var hash = 0x811c9dc5;
  for (final unit in utf8.encode(eventKey)) {
    hash = ((hash ^ unit) * 0x01000193) & 0xffffffff;
  }
  return hash & 0x7fffffff;
}

/// Pure: the server's own pop-up for a reminder — shown only when this
/// phone didn't plan it (a task added on the website while the app was
/// closed …), or planned it for another due date/time (moved since).
bool shouldShowServerReminder(
  Map<String, PlannedReminder> planned,
  String eventKey,
  String sig,
  DateTime now,
) {
  final mine = planned[eventKey];
  if (mine == null || mine.sig != sig) return true;
  // Planned for much later than the server thinks: a stale plan.
  return mine.at.isAfter(now.add(const Duration(hours: 24)));
}

/// Pure: a new plan over the old one. [cancel] = planned ones that are gone
/// or moved and still ahead; [keep] = what to remember (the new plan, plus
/// ones that came in the last two days — so a late server pop-up for them
/// isn't shown again).
({List<String> cancel, Map<String, PlannedReminder> keep}) mergePlan(
  Map<String, PlannedReminder> old,
  List<UpcomingReminder> upcoming,
  DateTime now,
) {
  final next = {for (final r in upcoming) r.eventKey: PlannedReminder(r.at, r.sig)};
  final cancel = <String>[];
  final keep = <String, PlannedReminder>{...next};
  old.forEach((key, was) {
    if (next.containsKey(key)) return;
    if (was.at.isAfter(now)) {
      cancel.add(key);
    } else if (now.difference(was.at) < const Duration(days: 2)) {
      keep[key] = was;
    }
  });
  return (cancel: cancel, keep: keep);
}

/// Reminders this phone shows itself: task coming up / overdue, farrowing,
/// heat checks, care. The server says what's coming in the next days; the
/// phone schedules each one, so it comes on the minute — at night too, and
/// without internet. Planned again each time the app opens (and now and then
/// while it's open), and cleared on log out.
class PhoneReminders {
  PhoneReminders(this._client, this._local);

  final ApiClient _client;
  final FlutterLocalNotificationsPlugin _local;

  static const _plannedKey = 'phoneReminders.planned';
  static const _askedExactKey = 'phoneReminders.askedExact';

  /// The same channel as the server's pop-ups (one setting for both).
  static const _details = NotificationDetails(
    android: AndroidNotificationDetails(
      'sow2track_alerts',
      'Sow2Track alerts',
      importance: Importance.high,
      priority: Priority.high,
      icon: 'ic_stat_notify',
    ),
  );

  DateTime? _lastPlan;
  bool _planning = false;

  /// Plans the coming reminders. Not more than once every 10 minutes unless
  /// [force] (the app opened, a setting changed). Never throws.
  Future<void> plan({required bool caretaker, bool force = false}) async {
    final now = DateTime.now();
    final gap = force ? const Duration(seconds: 30) : const Duration(minutes: 10);
    if (_planning || (_lastPlan != null && now.difference(_lastPlan!) < gap)) return;
    _planning = true;
    _lastPlan = now;
    try {
      final data = await _client.get(
        caretaker ? '/api/notifications/mine/upcoming' : '/api/notifications/upcoming',
      ) as Map<String, dynamic>;
      final upcoming = [
        for (final item in (data['reminders'] as List? ?? const []))
          if (item is Map<String, dynamic>) UpcomingReminder.fromJson(item),
      ].whereType<UpcomingReminder>().toList();

      final prefs = await SharedPreferences.getInstance();
      final merged = mergePlan(_readPlanned(prefs), upcoming, now);
      for (final key in merged.cancel) {
        await _local.cancel(id: reminderIdOf(key));
      }
      final mode = await _scheduleMode(prefs);
      for (final r in upcoming) {
        await _local.zonedSchedule(
          id: reminderIdOf(r.eventKey),
          title: r.title,
          body: r.body,
          scheduledDate: tz.TZDateTime.from(r.at.toUtc(), tz.UTC),
          notificationDetails: _details,
          androidScheduleMode: mode,
          payload: r.farmId ?? '',
        );
      }
      await prefs.setString(
        _plannedKey,
        jsonEncode({for (final e in merged.keep.entries) e.key: e.value.toJson()}),
      );
    } catch (error) {
      debugPrint('reminders: could not plan: $error');
      _lastPlan = null; // try again next time
    } finally {
      _planning = false;
    }
  }

  /// Log out: nothing planned stays on this phone.
  Future<void> clear() async {
    _lastPlan = null;
    try {
      final prefs = await SharedPreferences.getInstance();
      for (final key in _readPlanned(prefs).keys) {
        await _local.cancel(id: reminderIdOf(key));
      }
      await prefs.remove(_plannedKey);
    } catch (error) {
      debugPrint('reminders: could not clear: $error');
    }
  }

  /// "Alarms & reminders": asked once; without it Android may show them a
  /// few minutes late (still shown).
  Future<AndroidScheduleMode> _scheduleMode(SharedPreferences prefs) async {
    final android = _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    if (android == null) return AndroidScheduleMode.inexactAllowWhileIdle;
    var exact = await android.canScheduleExactNotifications() ?? false;
    if (!exact && !(prefs.getBool(_askedExactKey) ?? false)) {
      await prefs.setBool(_askedExactKey, true);
      exact = await android.requestExactAlarmsPermission() ?? false;
    }
    return exact ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle;
  }

  static Map<String, PlannedReminder> _readPlanned(SharedPreferences prefs) {
    final raw = prefs.getString(_plannedKey);
    if (raw == null) return {};
    try {
      final map = jsonDecode(raw) as Map<String, dynamic>;
      return {
        for (final e in map.entries) e.key: ?PlannedReminder.fromJson(e.value),
      };
    } catch (_) {
      return {};
    }
  }

  /// The server's pop-up for a reminder (data only): shown unless this phone
  /// planned that one — then it's this phone's (shown at its time). Works
  /// with the app closed (from the background message handler).
  static Future<void> showServerReminder(
    FlutterLocalNotificationsPlugin local,
    Map<String, dynamic> data,
  ) async {
    final key = data['eventKey'] as String? ?? '';
    final sig = data['sig'] as String? ?? '';
    final now = DateTime.now();
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload(); // another isolate may have planned since
    final planned = _readPlanned(prefs);
    if (key.isNotEmpty && !shouldShowServerReminder(planned, key, sig, now)) return;
    final id = key.isEmpty ? now.millisecondsSinceEpoch & 0x7fffffff : reminderIdOf(key);
    // A stale plan of it (moved since) won't come later as well.
    await local.cancel(id: id);
    await local.show(
      id: id,
      title: data['title'] as String?,
      body: data['body'] as String?,
      notificationDetails: _details,
      payload: data['farmId'] as String? ?? '',
    );
    if (key.isNotEmpty) {
      planned[key] = PlannedReminder(now, sig);
      await prefs.setString(
        _plannedKey,
        jsonEncode({for (final e in planned.entries) e.key: e.value.toJson()}),
      );
    }
  }
}

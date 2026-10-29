import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';

import '../core/pregnancy_check.dart';
import '../services/pregnancy_check_api.dart';

/// Heat checks for the Owner's farm ([PregnancyCheckController]) or the
/// Caretaker's own sows ([MyPregnancyCheckController]). Loaded once, kept in
/// step on each save / removal. Never blocks a screen: a failed load just
/// shows no checks.
class PregnancyCheckController extends ChangeNotifier {
  PregnancyCheckController({required this.api, this.loadRemindersOn});

  final PregnancyCheckApi api;

  /// Reads the "Heat check reminders" setting and its time (null in tests:
  /// shown as on, 6 AM).
  final Future<({bool on, int hour})> Function()? loadRemindersOn;

  bool? _remindersOn;
  int? _reminderHour;

  /// The user's "Heat check reminders" setting — null until known (= on).
  bool? get remindersOn => _remindersOn;

  /// The hour they go out (Settings) — null until known (= 6 AM).
  int? get reminderHour => _reminderHour;

  void setRemindersOn(bool value, [int? hour]) {
    _remindersOn = value;
    if (hour != null) _reminderHour = hour;
    notifyListeners();
  }

  List<PregnancyCheck> _checks = const [];
  List<PregnancyCheck> get checks => _checks;

  List<OpenHeatTask> _openTasks = const [];

  /// Each sow's open Heat Check tasks (one per heat check), earliest first.
  List<OpenHeatTask> get openTasks => _openTasks;

  /// All of her open Heat Check tasks (1st / 2nd).
  List<OpenHeatTask> openTasksFor(String sowId) => [
    for (final t in _openTasks)
      if (t.sowId == sowId) t,
  ];

  /// Her open Heat Check task for the heat check she's on (the earliest).
  OpenHeatTask? openTaskFor(String sowId) {
    for (final t in _openTasks) {
      if (t.sowId == sowId) return t;
    }
    return null;
  }

  bool _initialised = false;

  /// The checks and open tasks have loaded (until then, who has her heat
  /// check isn't known yet).
  bool get initialised => _initialised;
  bool _loading = false;
  // Tried at least once — a failed load isn't retried on every rebuild.
  bool _attempted = false;

  List<PregnancyCheck> forBreeding(String breedingId) =>
      [for (final c in _checks) if (c.breedingId == breedingId) c];

  /// Loads once (screens call it on mount); [force] reloads.
  Future<void> ensureLoaded({bool force = false}) async {
    if (_loading || (!force && (_initialised || _attempted))) return;
    _loading = true;
    _attempted = true;
    try {
      final reminders = loadRemindersOn;
      if (reminders != null) {
        try {
          final prefs = await reminders();
          _remindersOn = prefs.on;
          _reminderHour = prefs.hour;
        } catch (_) {}
      }
      final overview = await api.overview();
      _checks = overview.checks;
      _openTasks = overview.openTasks;
      _initialised = true;
    } catch (_) {
      // Heat checks are extra — the screen still works without them.
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  Future<PregnancyCheck> record(
    String breedingId, {
    required String method,
    required String result,
    required String checkDate,
    String notes = '',
  }) async {
    final saved = await api.record(breedingId, method: method, result: result, checkDate: checkDate, notes: notes);
    _checks = [..._checks, saved];
    // Recording completes her Heat Check task.
    _openTasks = [for (final t in _openTasks) if (t.sowId != saved.sowId) t];
    notifyListeners();
    return saved;
  }

  /// A caretaker's decision (the caller reloads their breedings).
  Future<void> decide(String breedingId, {required bool confirmed}) =>
      api.decide(breedingId, confirmed: confirmed);

  /// Undo the caretaker's own decision (within 5 minutes).
  Future<void> undoDecide(String breedingId, {required bool confirmed}) =>
      api.undoDecide(breedingId, confirmed: confirmed);

  Future<void> remove(String id) async {
    await api.remove(id);
    _checks = [for (final c in _checks) if (c.id != id) c];
    notifyListeners();
    // The Heat Check task it completed is open again.
    ensureLoaded(force: true).ignore();
  }

  void reset() {
    _checks = const [];
    _openTasks = const [];
    _initialised = false;
    _attempted = false;
    notifyListeners();
  }
}

/// Watches [T] (null where it isn't provided) and loads it once.
T? watchPregnancyChecks<T extends PregnancyCheckController>(BuildContext context) {
  final c = context.watch<T?>();
  if (c != null && !c._attempted && !c._loading) {
    WidgetsBinding.instance.addPostFrameCallback((_) => c.ensureLoaded());
  }
  return c;
}

class MyPregnancyCheckController extends PregnancyCheckController {
  MyPregnancyCheckController({required super.api, super.loadRemindersOn});
}

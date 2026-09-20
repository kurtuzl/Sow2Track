import 'package:flutter/foundation.dart';

import '../core/date_utils.dart';
import '../core/errors.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../services/my_home_api.dart';
import '../services/my_task_api.dart';

/// Load state of the Caretaker's own task list (`GET /api/tasks/mine`).
enum MyTaskLoadStatus { idle, loading, ready, error }

/// Owns the signed-in Caretaker's own visible tasks — directly assigned to
/// them, or tied to one of their assigned sows (server-side rule, never
/// re-derived here) — plus their assigned sows (fetched via the existing,
/// Caretaker-safe `MyHomeApi.mySows()`, never the Owner-only `SowApi`) so the
/// task card can resolve a sow chip the same way Owner's `TaskController`
/// does. Entirely separate from [TaskController], which is the Owner-side
/// farm-wide state — a Caretaker account never touches that controller, and
/// an Owner account never touches this one.
class MyTaskController extends ChangeNotifier {
  MyTaskController({required this.api, required this.myHomeApi});

  final MyTaskApi api;
  final MyHomeApi myHomeApi;

  MyTaskLoadStatus _status = MyTaskLoadStatus.idle;
  MyTaskLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Task> _tasks = const [];
  List<Sow> _sows = const [];
  List<Task> get tasks => _tasks;

  /// Fetches the Caretaker's tasks (+ their assigned sows, for the sow chip).
  /// Pass [silent] for a background refresh (after a mutation or
  /// pull-to-refresh) so the list stays on screen.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = MyTaskLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([api.list(), myHomeApi.mySows()]);
      _tasks = _sortByDeadline(results[0] as List<Task>);
      _sows = results[1] as List<Sow>;
      _initialised = true;
      _status = MyTaskLoadStatus.ready;
      _error = null;
    } catch (error) {
      _error = describeError(error);
      _status = MyTaskLoadStatus.error;
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops cached state on sign-out / account switch, mirroring every other
  /// controller in the app.
  void reset() {
    if (!_initialised &&
        _tasks.isEmpty &&
        _sows.isEmpty &&
        _status == MyTaskLoadStatus.idle) {
      return;
    }
    _tasks = const [];
    _sows = const [];
    _initialised = false;
    _status = MyTaskLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  // ---- derived views (mirror Owner's TaskController) ----

  List<Task> get activeTasks => _tasks.where((t) => !t.completed).toList();
  List<Task> get completedTasks => _tasks.where((t) => t.completed).toList();

  Sow? sowById(String? id) {
    if (id == null) return null;
    for (final sow in _sows) {
      if (sow.id == id) return sow;
    }
    return null;
  }

  bool isOverdue(Task task) {
    if (task.completed) return false;
    final due = parseDate(task.dueDate);
    if (due == null) return false;
    final now = nowInManila();
    return due.isBefore(DateTime(now.year, now.month, now.day));
  }

  List<Task> get missingTasks => activeTasks.where(isOverdue).toList();

  static List<Task> _sortByDeadline(List<Task> tasks) {
    final list = [...tasks];
    list.sort((a, b) {
      final ka = '${a.dueDate}T${a.dueTime.isEmpty ? '00:00' : a.dueTime}';
      final kb = '${b.dueDate}T${b.dueTime.isEmpty ? '00:00' : b.dueTime}';
      return ka.compareTo(kb);
    });
    return list;
  }

  // ---- mutations: call the API, then silently reload so the UI reflects the
  //      server's canonical state. Errors propagate to the caller. ----

  Future<Task> complete(String id, {String? completionNotes}) async {
    final updated = await api.complete(id, completionNotes: completionNotes);
    await load(silent: true);
    return updated;
  }

  Future<Task> reopen(String id) async {
    final updated = await api.reopen(id);
    await load(silent: true);
    return updated;
  }
}

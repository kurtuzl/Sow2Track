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

  /// The caller's own assigned sows — for the create-task sheet's sow picker
  /// (never the farm-wide list; a Caretaker may only tie their own task to
  /// one of their own assigned sows, enforced server-side by `createMyTask`).
  List<Sow> get sows => _sows;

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
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = MyTaskLoadStatus.error;
      }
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

  /// Most-recently-completed first — the shared comparator
  /// (core/date_utils.dart), also used by `TaskController` and
  /// `CaretakerDetailScreen`'s Task History.
  List<Task> get completedTasks => _tasks.where((t) => t.completed).toList()
    ..sort((a, b) => compareByCompletedAtDesc(a.completedAt, b.completedAt));

  Sow? sowById(String? id) {
    if (id == null) return null;
    for (final sow in _sows) {
      if (sow.id == id) return sow;
    }
    return null;
  }

  /// Delegates to the shared taskStatus() (core/date_utils.dart), also used
  /// by the Calendar screens' own Status display, so "overdue" is defined
  /// once, not recalculated separately per controller/screen.
  bool isOverdue(Task task) =>
      taskStatus(completed: task.completed, dueDate: task.dueDate, dueTime: task.dueTime) == TaskStatus.overdue;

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

  Future<Task> saveNote(String id, String completionNotes) async {
    final updated = await api.saveNote(id, completionNotes);
    await load(silent: true);
    return updated;
  }

  Future<Task> reopen(String id) async {
    final updated = await api.reopen(id);
    await load(silent: true);
    return updated;
  }

  Future<Task> create({
    required String title,
    required String dueDate,
    String? description,
    TaskCategory? category,
    String? dueTime,
    String? sowId,
  }) async {
    final created = await api.create(
      title: title,
      dueDate: dueDate,
      description: description,
      category: category?.wire,
      dueTime: dueTime,
      sowId: sowId,
    );
    await load(silent: true);
    return created;
  }

  /// Edits a task the caller themselves created — backend rejects (404) a
  /// task merely assigned to them by the Owner. `sowId: null` clears it,
  /// mirroring Owner's `TaskController.updateTask`.
  Future<Task> update(
    String id, {
    required String title,
    required String dueDate,
    required String dueTime,
    required TaskCategory category,
    String? description,
    String? sowId,
  }) async {
    final updated = await api.update(
      id,
      title: title,
      dueDate: dueDate,
      dueTime: dueTime,
      category: category.wire,
      description: (description ?? '').trim(),
      sowId: sowId,
    );
    await load(silent: true);
    return updated;
  }

  Future<void> deleteTask(String id) async {
    await api.delete(id);
    await load(silent: true);
  }
}

import 'package:flutter/foundation.dart';

import '../core/date_utils.dart';
import '../core/errors.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../services/sow_api.dart';
import '../services/task_api.dart';

/// Load state of the task list (`GET /api/tasks`).
enum TaskLoadStatus { idle, loading, ready, error }

/// Owns the Owner's task list (`GET /api/tasks`) plus the herd (`GET /api/sows`)
/// used by the related-sow picker and the sow chips. All data is real and
/// shared with the Web app — there is no mobile-only store. Every mutation
/// re-runs `GET /api/tasks` so the UI always reflects the backend's canonical
/// state, mirroring `web/src/pages/tasks/TasksPage.tsx`.
class TaskController extends ChangeNotifier {
  TaskController({required this.taskApi, required this.sowApi});

  final TaskApi taskApi;
  final SowApi sowApi;

  TaskLoadStatus _status = TaskLoadStatus.idle;
  TaskLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Task> _tasks = const [];
  List<Sow> _sows = const [];
  List<Task> get tasks => _tasks;
  List<Sow> get sows => _sows;

  /// Non-archived sows — the only ones offered by the Create / Edit forms
  /// (matches the Web `activeSows` filter).
  List<Sow> get activeSows => _sows.where((s) => !s.archived).toList();

  // ---- list loading ----

  /// Fetches tasks (+ sows). Pass [silent] for a background refresh (after a
  /// mutation or pull-to-refresh) so the list stays on screen.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = TaskLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([taskApi.list(), sowApi.list()]);
      _tasks = _sortByDeadline(results[0] as List<Task>);
      _sows = results[1] as List<Sow>;
      _initialised = true;
      _status = TaskLoadStatus.ready;
      _error = null;
    } catch (error) {
      _error = describeError(error);
      _status = TaskLoadStatus.error;
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops the cached tasks / herd and load state. Called by the composition
  /// root whenever the authenticated Firebase account changes (or signs out) so
  /// one account's tasks can never linger in memory for another. Screens
  /// re-fetch on their next mount because [initialised] is now false.
  void reset() {
    if (!_initialised &&
        _tasks.isEmpty &&
        _sows.isEmpty &&
        _status == TaskLoadStatus.idle) {
      return;
    }
    _tasks = const [];
    _sows = const [];
    _initialised = false;
    _status = TaskLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  // ---- derived views (mirror Web TasksPage) ----

  List<Task> get activeTasks => _tasks.where((t) => !t.completed).toList();
  List<Task> get completedTasks => _tasks.where((t) => t.completed).toList();

  /// Active task whose due date is before Manila "today" — mirrors Web
  /// `isOverdue`.
  bool isOverdue(Task task) {
    if (task.completed) return false;
    final due = parseDate(task.dueDate);
    if (due == null) return false;
    final now = nowInManila();
    return due.isBefore(DateTime(now.year, now.month, now.day));
  }

  List<Task> get missingTasks => activeTasks.where(isOverdue).toList();

  Sow? sowById(String? id) {
    if (id == null) return null;
    for (final sow in _sows) {
      if (sow.id == id) return sow;
    }
    return null;
  }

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

  /// Creates one task per id in [sowIds] (mirrors the Web multi-select — one
  /// `POST /api/tasks` per selected sow), or a single unassigned task when
  /// [sowIds] is empty. Returns the number of tasks created.
  Future<int> createTasks({
    required String title,
    required String dueDate,
    required String dueTime,
    required TaskCategory category,
    String? description,
    List<String> sowIds = const [],
    String? assignedTo,
  }) async {
    final desc = (description ?? '').trim();
    final descOrNull = desc.isEmpty ? null : desc;

    if (sowIds.isEmpty) {
      await taskApi.create(
        title: title,
        dueDate: dueDate,
        dueTime: dueTime,
        category: category.wire,
        description: descOrNull,
        assignedTo: assignedTo,
      );
    } else {
      await Future.wait(
        sowIds
            .map((sowId) => taskApi.create(
                  title: title,
                  dueDate: dueDate,
                  dueTime: dueTime,
                  category: category.wire,
                  description: descOrNull,
                  sowId: sowId,
                  assignedTo: assignedTo,
                ))
            .toList(),
      );
    }
    await load(silent: true);
    return sowIds.isEmpty ? 1 : sowIds.length;
  }

  Future<void> updateTask(
    String id, {
    required String title,
    required String dueDate,
    required String dueTime,
    required TaskCategory category,
    String? description,
    String? sowId,
    String? assignedTo,
  }) async {
    await taskApi.update(
      id,
      title: title,
      dueDate: dueDate,
      dueTime: dueTime,
      category: category.wire,
      description: (description ?? '').trim(),
      sowId: sowId, // string sets it, null clears it
      assignedTo: assignedTo, // string sets it, null clears it
    );
    await load(silent: true);
  }

  /// Lightweight PATCH of only `assignedTo` — used by the "Assign Existing
  /// Task" sheet, which reassigns tasks without touching their other fields.
  /// Pass `null` to unassign.
  Future<void> assignTask(String id, String? caretakerId) async {
    await taskApi.update(id, assignedTo: caretakerId);
    await load(silent: true);
  }

  /// Toggles completion via `POST /api/tasks/:id/{complete,reopen}`. Returns the
  /// updated task (its new `completed` flag drives the caller's toast).
  Future<Task> toggleCompletion(Task task) async {
    final updated = task.completed
        ? await taskApi.reopen(task.id)
        : await taskApi.complete(task.id);
    await load(silent: true);
    return updated;
  }

  Future<void> deleteTask(String id) async {
    await taskApi.delete(id);
    await load(silent: true);
  }
}

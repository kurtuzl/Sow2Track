import 'package:flutter/foundation.dart';

import '../core/date_utils.dart';
import '../core/errors.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../models/vaccination_record.dart';
import '../services/sow_api.dart';
import '../services/task_api.dart';

/// Load state of the task list (`GET /api/tasks`).
enum TaskLoadStatus { idle, loading, ready, error }

/// Owns the Owner's task list (`GET /api/tasks`) plus the herd (`GET /api/sows`)
/// used by the related-sow picker and the sow chips, and — separately —
/// Owner Caretaker Management's own task data (`GET
/// /api/tasks/caretaker-management`, [caretakerManagementTasks]). All data is
/// real and shared with the Web app — there is no mobile-only store. Every
/// mutation re-runs both endpoints so both lists always reflect the backend's
/// canonical state, mirroring `web/src/pages/tasks/TasksPage.tsx` and
/// `web/src/pages/caretakers/CaretakersPage.tsx`.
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

  // ---- Owner Caretaker Management's own task data (`GET
  // /api/tasks/caretaker-management`) — every task assigned to a Caretaker,
  // regardless of completion status or who completed it. Deliberately a
  // separate list/load from `tasks`/`load()` above: those exclude every one
  // of these tasks by design (the Owner Tasks page's own scoping), so
  // `caretakers_screen.dart`/`caretaker_detail_screen.dart` must read from
  // here instead for workload counts and task history, never from `tasks`.
  TaskLoadStatus _caretakerManagementStatus = TaskLoadStatus.idle;
  TaskLoadStatus get caretakerManagementStatus => _caretakerManagementStatus;

  bool _caretakerManagementInitialised = false;
  bool get caretakerManagementInitialised => _caretakerManagementInitialised;

  String? _caretakerManagementError;
  String? get caretakerManagementError => _caretakerManagementError;

  List<Task> _caretakerManagementTasks = const [];
  List<Task> get caretakerManagementTasks => _caretakerManagementTasks;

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
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = TaskLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Fetches every Caretaker-assigned task on the farm, for Owner Caretaker
  /// Management's workload counts and "View Full Details" history. Pass
  /// [silent] for a background refresh so the screen stays on screen.
  Future<void> loadCaretakerManagement({bool silent = false}) async {
    if (!silent) {
      _caretakerManagementStatus = TaskLoadStatus.loading;
      _caretakerManagementError = null;
      notifyListeners();
    }
    try {
      final tasks = await taskApi.listCaretakerManagement();
      _caretakerManagementTasks = _sortByDeadline(tasks);
      _caretakerManagementInitialised = true;
      _caretakerManagementStatus = TaskLoadStatus.ready;
      _caretakerManagementError = null;
    } catch (error) {
      _caretakerManagementError = describeError(error);
      _caretakerManagementStatus = TaskLoadStatus.error;
    }
    notifyListeners();
  }

  Future<void> ensureCaretakerManagementLoaded() async {
    if (_caretakerManagementInitialised) return;
    await loadCaretakerManagement();
  }

  /// Drops the cached tasks / herd and load state. Called by the composition
  /// root whenever the authenticated Firebase account changes (or signs out) so
  /// one account's tasks can never linger in memory for another. Screens
  /// re-fetch on their next mount because [initialised] is now false.
  void reset() {
    if (!_initialised &&
        _tasks.isEmpty &&
        _sows.isEmpty &&
        _status == TaskLoadStatus.idle &&
        !_caretakerManagementInitialised &&
        _caretakerManagementTasks.isEmpty &&
        _caretakerManagementStatus == TaskLoadStatus.idle) {
      return;
    }
    _tasks = const [];
    _sows = const [];
    _initialised = false;
    _status = TaskLoadStatus.idle;
    _error = null;
    _caretakerManagementTasks = const [];
    _caretakerManagementInitialised = false;
    _caretakerManagementStatus = TaskLoadStatus.idle;
    _caretakerManagementError = null;
    notifyListeners();
  }

  // ---- derived views (mirror Web TasksPage) ----

  List<Task> get activeTasks => _tasks.where((t) => !t.completed).toList();

  /// Most-recently-completed first — the shared comparator
  /// (core/date_utils.dart), also used by `MyTaskController` and
  /// `CaretakerDetailScreen`'s Task History.
  List<Task> get completedTasks => _tasks.where((t) => t.completed).toList()
    ..sort((a, b) => compareByCompletedAtDesc(a.completedAt, b.completedAt));

  /// Active task whose due date is before Manila "today" — delegates to the
  /// shared taskStatus() (core/date_utils.dart), also used by the Calendar
  /// screens' own Status display, so "overdue" is defined once.
  bool isOverdue(Task task) =>
      taskStatus(completed: task.completed, dueDate: task.dueDate, dueTime: task.dueTime) == TaskStatus.overdue;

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
  //      server's canonical state. Errors propagate to the caller.
  //
  // Every mutation below refreshes BOTH `tasks` and `caretakerManagementTasks`
  // silently: a mutation from the Owner Tasks screen or from Owner Caretaker
  // Management can move a task between the two lists (e.g. assigning it to a
  // Caretaker), so both must always stay in sync regardless of which screen
  // triggered it. ----

  Future<void> _reloadBothSilently() =>
      Future.wait([load(silent: true), loadCaretakerManagement(silent: true)]);

  /// Creates one task per id in [sowIds] (mirrors the Web multi-select — one
  /// `POST /api/tasks` per selected sow), or a single unassigned task when
  /// [sowIds] is empty. Returns the number of tasks created.
  /// The ids made by the last [createTasks] — so the list can outline them.
  List<String> lastCreatedIds = const [];

  Future<int> createTasks({
    required String title,
    required String dueDate,
    required String dueTime,
    required TaskCategory category,
    String? description,
    List<String> sowIds = const [],
    String? assignedTo,
    // 'health_assessment' → one Health Assessment task per sow, titled by
    // [titleForSow] when the Owner left the title blank.
    String? action,
    String Function(String sowId)? titleForSow,
    // 'vaccination_record' task: the one sow's plan (its date is the due date).
    String? vaccinationRecordId,
  }) async {
    final desc = (description ?? '').trim();
    final descOrNull = desc.isEmpty ? null : desc;

    final List<Task> made;
    if (sowIds.isEmpty) {
      made = [await taskApi.create(
        title: title,
        dueDate: dueDate,
        dueTime: dueTime,
        category: category.wire,
        description: descOrNull,
        assignedTo: assignedTo,
        action: action,
      )];
    } else {
      made = await Future.wait(
        sowIds
            .map((sowId) => taskApi.create(
                  title: title.isEmpty && titleForSow != null ? titleForSow(sowId) : title,
                  dueDate: dueDate,
                  dueTime: dueTime,
                  category: category.wire,
                  description: descOrNull,
                  sowId: sowId,
                  assignedTo: assignedTo,
                  action: action,
                  vaccinationRecordId: vaccinationRecordId,
                ))
            .toList(),
      );
    }
    lastCreatedIds = [for (final t in made) t.id];
    await _reloadBothSilently();
    return sowIds.isEmpty ? 1 : sowIds.length;
  }

  /// One Vaccination, Medication & Practice task per plan — each named
  /// [titleOf] it and due on its date. Keeps whichever succeed (like "Apply
  /// all"); returns how many were created vs failed.
  Future<({int created, int failed, Object? firstError})> createPlanTasks({
    required List<VaccinationRecord> plans,
    required String Function(VaccinationRecord plan) titleOf,
    required String dueTime,
    required String assignedTo,
    String? description,
  }) async {
    final desc = (description ?? '').trim();
    Object? firstError;
    final results = await Future.wait([
      for (final p in plans)
        taskApi
            .create(
              title: titleOf(p),
              dueDate: p.scheduledDate ?? todayString(),
              dueTime: dueTime,
              category: TaskCategory.vaccination.wire,
              description: desc.isEmpty ? null : desc,
              sowId: p.sowId,
              assignedTo: assignedTo,
              action: Task.vaccinationRecordAction,
              vaccinationRecordId: p.id,
            )
            .then<bool>((_) => true)
            .catchError((Object e) {
              firstError ??= e;
              return false;
            }),
    ]);
    final created = results.where((ok) => ok).length;
    if (created > 0) await _reloadBothSilently();
    return (created: created, failed: results.length - created, firstError: firstError);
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
    await _reloadBothSilently();
  }

  /// Lightweight PATCH of only `assignedTo` — used by the "Assign Existing
  /// Task" sheet, which reassigns tasks without touching their other fields.
  /// Pass `null` to unassign.
  Future<void> assignTask(String id, String? caretakerId) async {
    await taskApi.update(id, assignedTo: caretakerId);
    await _reloadBothSilently();
  }

  /// Toggles completion via `POST /api/tasks/:id/{complete,reopen}`. Returns the
  /// updated task (its new `completed` flag drives the caller's toast).
  Future<Task> toggleCompletion(Task task) async {
    final updated = task.completed
        ? await taskApi.reopen(task.id)
        : await taskApi.complete(task.id);
    await _reloadBothSilently();
    return updated;
  }

  Future<void> deleteTask(String id) async {
    await taskApi.delete(id);
    await _reloadBothSilently();
  }
}

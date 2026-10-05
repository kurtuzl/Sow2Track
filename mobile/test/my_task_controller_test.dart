import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/state/my_task_controller.dart';

Future<String?> _noToken() async => null;

Sow _sow(String id) => Sow.fromJson({
      'id': id,
      'tagId': 'SW-$id',
      'breed': 'Landrace',
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'assignedTo': 'caretaker-1',
      'ownerId': 'owner-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

// Sentinel distinguishing "completedAt not passed" (auto-default applies)
// from "completedAt explicitly passed as null" (stays null — needed to test
// the legacy-data case of a completed task with no completedAt at all).
const Object _unsetCompletedAt = Object();

Task _task(
  String id, {
  String dueDate = '2026-06-01',
  String dueTime = '09:00',
  bool completed = false,
  String? sowId,
  String? assignedTo,
  String? completionNotes,
  String? completedBy,
  Object? completedAt = _unsetCompletedAt,
}) =>
    Task.fromJson({
      'id': id,
      'title': 'Task $id',
      'description': '',
      'category': 'general',
      'sowId': sowId,
      'dueDate': dueDate,
      'dueTime': dueTime,
      'completed': completed,
      'completedAt': identical(completedAt, _unsetCompletedAt)
          ? (completed ? '2026-06-01' : null)
          : completedAt as String?,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignedTo': assignedTo,
      'createdAt': '2026-01-01T00:00:00.000Z',
      'completionNotes': completionNotes,
      'completedBy': completedBy,
    });

class _FakeMyTaskApi extends MyTaskApi {
  _FakeMyTaskApi({this.tasks = const []}) : super(ApiClient(tokenProvider: _noToken));

  List<Task> tasks;
  Object? failWith;
  String? lastCompletedId;
  String? lastCompletionNotes;
  String? lastReopenedId;

  @override
  Future<List<Task>> list() async {
    if (failWith != null) throw failWith!;
    return tasks;
  }

  @override
  Future<Task> complete(String id, {String? completionNotes}) async {
    lastCompletedId = id;
    lastCompletionNotes = completionNotes;
    return _task(id, completed: true, completionNotes: completionNotes, completedBy: 'uid-1');
  }

  @override
  Future<Task> reopen(String id) async {
    lastReopenedId = id;
    return _task(id);
  }
}

class _FakeMyHomeApi extends MyHomeApi {
  _FakeMyHomeApi({this.sows = const []}) : super(ApiClient(tokenProvider: _noToken));

  List<Sow> sows;

  @override
  Future<List<Sow>> mySows() async => sows;
}

void main() {
  group('MyTaskController.load', () {
    test('zero tasks — ready with empty lists', () async {
      final c = MyTaskController(api: _FakeMyTaskApi(), myHomeApi: _FakeMyHomeApi());

      await c.load();

      expect(c.status, MyTaskLoadStatus.ready);
      expect(c.tasks, isEmpty);
      expect(c.activeTasks, isEmpty);
      expect(c.completedTasks, isEmpty);
    });

    test('active and completed tasks are split correctly', () async {
      final api = _FakeMyTaskApi(tasks: [
        _task('t1'),
        _task('t2', completed: true),
      ]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());

      await c.load();

      expect(c.activeTasks.map((t) => t.id), ['t1']);
      expect(c.completedTasks.map((t) => t.id), ['t2']);
    });

    test(
        'completedTasks orders most-recently-completed first, not by due date',
        () async {
      // Deliberately due-date-ascending in the OPPOSITE order of actual
      // completion order, so a due-date (or creation/id) based sort would
      // fail this assertion.
      final api = _FakeMyTaskApi(tasks: [
        _task('completed-first',
            dueDate: '2026-03-01', completed: true, completedAt: '2026-02-10T12:00:00.000Z'),
        _task('completed-last',
            dueDate: '2026-01-01', completed: true, completedAt: '2026-02-20T12:00:00.000Z'),
      ]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());

      await c.load();

      expect(c.completedTasks.map((t) => t.id), ['completed-last', 'completed-first']);
    });

    test(
        'completedTasks breaks SAME-DAY ties by time of day, newest time first',
        () async {
      // The exact scenario from the bug report: three tasks all completed on
      // 2026-10-05, at three different times, all sharing the same due date
      // too — only the time-of-day comparator can tell them apart.
      final api = _FakeMyTaskApi(tasks: [
        _task('postcore',
            dueDate: '2026-10-05', completed: true, completedAt: '2026-10-05T09:45:00.000Z'),
        _task('ligo',
            dueDate: '2026-10-05', completed: true, completedAt: '2026-10-05T08:20:00.000Z'),
        _task('return',
            dueDate: '2026-10-05', completed: true, completedAt: '2026-10-05T10:30:00.000Z'),
      ]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());

      await c.load();

      expect(c.completedTasks.map((t) => t.id), ['return', 'postcore', 'ligo']);
    });

    test(
        'a missing completedAt never outranks a task with a real completedAt',
        () async {
      final api = _FakeMyTaskApi(tasks: [
        _task('legacy', dueDate: '2026-12-31', completed: true, completedAt: null),
        _task('normal',
            dueDate: '2026-01-01', completed: true, completedAt: '2026-01-05T00:00:00.000Z'),
      ]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());

      await c.load();

      expect(c.completedTasks.map((t) => t.id), ['normal', 'legacy']);
    });

    test('surfaces an API error and stays uninitialised', () async {
      final api = _FakeMyTaskApi()..failWith = ApiException('nope', statusCode: 500);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());

      await c.load();

      expect(c.status, MyTaskLoadStatus.error);
      expect(c.initialised, isFalse);
    });

    test('resolves the sow chip via the Caretaker-safe MyHomeApi.mySows()', () async {
      final api = _FakeMyTaskApi(tasks: [_task('t1', sowId: 's1')]);
      final home = _FakeMyHomeApi(sows: [_sow('s1')]);
      final c = MyTaskController(api: api, myHomeApi: home);

      await c.load();

      expect(c.sowById('s1')?.tagId, 'SW-s1');
      expect(c.sowById('unknown'), isNull);
      expect(c.sowById(null), isNull);
    });
  });

  group('MyTaskController overdue / missing', () {
    test('an active, past-due task is missing; a completed one never is', () async {
      final api = _FakeMyTaskApi(tasks: [
        _task('overdue', dueDate: '2020-01-01'),
        _task('done', dueDate: '2020-01-01', completed: true),
        _task('future', dueDate: '2099-01-01'),
      ]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());
      await c.load();

      expect(c.missingTasks.map((t) => t.id), ['overdue']);
    });
  });

  group('MyTaskController.complete / reopen', () {
    test('complete() forwards notes and reloads', () async {
      final api = _FakeMyTaskApi(tasks: [_task('t1')]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());
      await c.load();

      final updated = await c.complete('t1', completionNotes: 'all good');

      expect(api.lastCompletedId, 't1');
      expect(api.lastCompletionNotes, 'all good');
      expect(updated.completed, isTrue);
    });

    test('complete() without notes passes null through', () async {
      final api = _FakeMyTaskApi(tasks: [_task('t1')]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());
      await c.load();

      await c.complete('t1');

      expect(api.lastCompletionNotes, isNull);
    });

    test('reopen() calls the API and reloads', () async {
      final api = _FakeMyTaskApi(tasks: [_task('t1', completed: true)]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());
      await c.load();

      final updated = await c.reopen('t1');

      expect(api.lastReopenedId, 't1');
      expect(updated.completed, isFalse);
    });
  });

  group('MyTaskController.reset', () {
    test('clears cached data and load state', () async {
      final api = _FakeMyTaskApi(tasks: [_task('t1')]);
      final c = MyTaskController(api: api, myHomeApi: _FakeMyHomeApi());
      await c.load();

      c.reset();

      expect(c.tasks, isEmpty);
      expect(c.initialised, isFalse);
      expect(c.status, MyTaskLoadStatus.idle);
    });
  });
}

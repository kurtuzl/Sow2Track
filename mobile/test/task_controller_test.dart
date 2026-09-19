import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/state/task_controller.dart';

Future<String?> _noToken() async => null;

Task _task({
  required String id,
  String title = 'Task',
  String category = 'general',
  String? sowId,
  required String dueDate,
  String dueTime = '09:00',
  bool completed = false,
}) =>
    Task.fromJson({
      'id': id,
      'title': title,
      'description': '',
      'category': category,
      'sowId': sowId,
      'dueDate': dueDate,
      'dueTime': dueTime,
      'completed': completed,
      'completedAt': completed ? '2026-01-01' : null,
      'ownerId': 'owner-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Sow _sow(String id) => Sow.fromJson({
      'id': id,
      'tagId': 'SW-$id',
      'breed': 'Landrace',
      'weight': '',
      'status': 'Open',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
    });

class _FakeTaskApi extends TaskApi {
  _FakeTaskApi(this._store) : super(ApiClient(tokenProvider: _noToken));

  List<Task> _store;
  int listCalls = 0;
  final List<Map<String, Object?>> creates = [];
  final List<Map<String, Object?>> updates = [];
  final List<String> completes = [];
  final List<String> reopens = [];
  final List<String> deletes = [];
  int _seq = 0;

  @override
  Future<List<Task>> list() async {
    listCalls++;
    return List.of(_store);
  }

  @override
  Future<Task> create({
    required String title,
    required String dueDate,
    String? description,
    String? category,
    String? dueTime,
    String? sowId,
    String? assignedTo,
  }) async {
    creates.add({
      'title': title,
      'dueDate': dueDate,
      'category': category,
      'dueTime': dueTime,
      'sowId': sowId,
      'description': description,
      'assignedTo': assignedTo,
    });
    final created = _task(
      id: 'new-${++_seq}',
      title: title,
      category: category ?? 'general',
      sowId: sowId,
      dueDate: dueDate,
      dueTime: dueTime ?? '09:00',
    );
    _store = [..._store, created];
    return created;
  }

  @override
  Future<Task> update(
    String id, {
    String? title,
    String? description,
    String? category,
    String? dueDate,
    String? dueTime,
    Object? sowId,
    Object? assignedTo,
  }) async {
    updates.add({
      'id': id,
      'title': title,
      'category': category,
      'dueDate': dueDate,
      'dueTime': dueTime,
      'sowId': sowId,
      'assignedTo': assignedTo,
    });
    _store = _store.map((t) {
      if (t.id != id) return t;
      return _task(
        id: t.id,
        title: title ?? t.title,
        category: category ?? t.category.wire,
        sowId: sowId is String ? sowId : null,
        dueDate: dueDate ?? t.dueDate,
        dueTime: dueTime ?? t.dueTime,
        completed: t.completed,
      );
    }).toList();
    return _store.firstWhere((t) => t.id == id);
  }

  @override
  Future<Task> complete(String id) async {
    completes.add(id);
    _store = _store
        .map((t) => t.id == id
            ? _task(
                id: t.id,
                title: t.title,
                category: t.category.wire,
                sowId: t.sowId,
                dueDate: t.dueDate,
                dueTime: t.dueTime,
                completed: true,
              )
            : t)
        .toList();
    return _store.firstWhere((t) => t.id == id);
  }

  @override
  Future<Task> reopen(String id) async {
    reopens.add(id);
    _store = _store
        .map((t) => t.id == id
            ? _task(
                id: t.id,
                title: t.title,
                category: t.category.wire,
                sowId: t.sowId,
                dueDate: t.dueDate,
                dueTime: t.dueTime,
                completed: false,
              )
            : t)
        .toList();
    return _store.firstWhere((t) => t.id == id);
  }

  @override
  Future<void> delete(String id) async {
    deletes.add(id);
    _store = _store.where((t) => t.id != id).toList();
  }
}

class _FakeSowApi extends SowApi {
  _FakeSowApi(this.store) : super(ApiClient(tokenProvider: _noToken));
  final List<Sow> store;
  @override
  Future<List<Sow>> list() async => List.of(store);
}

void main() {
  String daysFromNow(int offset) =>
      dateString(nowInManila().add(Duration(days: offset)));

  test('load populates tasks + sows and sorts by deadline (date then time)',
      () async {
    final api = _FakeTaskApi([
      _task(id: 'c', dueDate: '2026-09-10', dueTime: '08:00'),
      _task(id: 'a', dueDate: '2026-09-01', dueTime: '15:00'),
      _task(id: 'b', dueDate: '2026-09-01', dueTime: '09:00'),
    ]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi([_sow('1')]));

    await c.load();

    expect(c.initialised, isTrue);
    expect(c.status, TaskLoadStatus.ready);
    expect(c.tasks.map((t) => t.id), ['b', 'a', 'c']);
    expect(c.sows.single.id, '1');
  });

  test('active / completed / missing views mirror the Web filters', () async {
    final api = _FakeTaskApi([
      _task(id: 'future', dueDate: daysFromNow(3)),
      _task(id: 'overdue', dueDate: daysFromNow(-2)),
      _task(id: 'done', dueDate: daysFromNow(-5), completed: true),
    ]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi(const []));
    await c.load();

    expect(c.activeTasks.map((t) => t.id), containsAll(['future', 'overdue']));
    expect(c.completedTasks.map((t) => t.id), ['done']);
    expect(c.missingTasks.map((t) => t.id), ['overdue']);
    expect(c.isOverdue(c.tasks.firstWhere((t) => t.id == 'overdue')), isTrue);
    expect(c.isOverdue(c.tasks.firstWhere((t) => t.id == 'future')), isFalse);
  });

  test('createTasks with no sows POSTs one unassigned task and reloads',
      () async {
    final api = _FakeTaskApi([]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi(const []));
    await c.load();

    final n = await c.createTasks(
      title: 'Muck out pens',
      dueDate: '2026-09-12',
      dueTime: '07:30',
      category: TaskCategory.cleaning,
    );

    expect(n, 1);
    expect(api.creates.single['title'], 'Muck out pens');
    expect(api.creates.single['sowId'], isNull);
    expect(api.creates.single['category'], 'cleaning');
    expect(api.listCalls, 2); // initial + reload
    expect(c.tasks.single.title, 'Muck out pens');
  });

  test('createTasks fans out to one POST per selected sow', () async {
    final api = _FakeTaskApi([]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi(const []));
    await c.load();

    final n = await c.createTasks(
      title: 'Weigh piglets',
      dueDate: '2026-09-15',
      dueTime: '10:00',
      category: TaskCategory.general,
      sowIds: const ['sow-1', 'sow-2', 'sow-3'],
    );

    expect(n, 3);
    expect(api.creates.length, 3);
    expect(
      api.creates.map((c) => c['sowId']),
      containsAll(['sow-1', 'sow-2', 'sow-3']),
    );
    expect(c.tasks.length, 3);
  });

  test('updateTask PATCHes and clears the sow when sowId is null', () async {
    final api = _FakeTaskApi([
      _task(id: 't1', dueDate: '2026-09-01', sowId: 'sow-9'),
    ]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi(const []));
    await c.load();

    await c.updateTask(
      't1',
      title: 'Renamed',
      dueDate: '2026-09-02',
      dueTime: '11:00',
      category: TaskCategory.feeding,
      sowId: null,
    );

    expect(api.updates.single['title'], 'Renamed');
    expect(api.updates.single['sowId'], isNull);
    expect(c.tasks.single.title, 'Renamed');
    expect(c.tasks.single.sowId, isNull);
  });

  test('toggleCompletion completes then reopens, reloading each time', () async {
    final api = _FakeTaskApi([_task(id: 't1', dueDate: '2026-09-01')]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi(const []));
    await c.load();

    final done = await c.toggleCompletion(c.tasks.single);
    expect(done.completed, isTrue);
    expect(api.completes, ['t1']);
    expect(c.completedTasks.single.id, 't1');

    final reopened = await c.toggleCompletion(c.tasks.single);
    expect(reopened.completed, isFalse);
    expect(api.reopens, ['t1']);
    expect(c.activeTasks.single.id, 't1');
  });

  test('deleteTask DELETEs then reloads', () async {
    final api = _FakeTaskApi([
      _task(id: 't1', dueDate: '2026-09-01'),
      _task(id: 't2', dueDate: '2026-09-02'),
    ]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi(const []));
    await c.load();

    await c.deleteTask('t1');

    expect(api.deletes, ['t1']);
    expect(c.tasks.map((t) => t.id), ['t2']);
  });

  test('reset clears cached tasks / herd so the next screen reloads fresh',
      () async {
    final api = _FakeTaskApi([_task(id: 't1', dueDate: '2026-09-01')]);
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi([_sow('1')]));
    await c.load();
    expect(c.tasks, isNotEmpty);

    c.reset();

    expect(c.tasks, isEmpty);
    expect(c.sows, isEmpty);
    expect(c.initialised, isFalse);
    expect(c.status, TaskLoadStatus.idle);

    await c.ensureLoaded();
    expect(c.tasks, isNotEmpty);
    expect(api.listCalls, 2);
  });

  test('load surfaces an API error and stays uninitialised', () async {
    final api = _ThrowingTaskApi();
    final c = TaskController(taskApi: api, sowApi: _FakeSowApi(const []));

    await c.load();

    expect(c.status, TaskLoadStatus.error);
    expect(c.initialised, isFalse);
    expect(c.error, isNotNull);
  });
}

class _ThrowingTaskApi extends TaskApi {
  _ThrowingTaskApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Task>> list() async => throw ApiException('boom', statusCode: 500);
}

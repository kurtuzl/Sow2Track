import '../core/api_client.dart';
import '../models/task.dart';

/// Sentinel for [MyTaskApi.update]'s `sowId`: distinguishes "caller did not
/// touch this field" (omit from the request) from "caller cleared it" (send
/// `null`). Mirrors `TaskApi`'s identical-purpose sentinel.
const Object _unset = Object();

/// Wraps `/api/tasks/mine` + its `/:id/{complete,reopen}` actions
/// (Caretaker-only on the backend) — the signed-in Caretaker's own visible
/// tasks (directly assigned, or tied to one of their assigned sows). Every
/// request carries the Firebase ID token via [ApiClient]; the caretaker
/// identity and farm scope are resolved entirely server-side from that
/// token, never from anything sent here. Entirely separate from [TaskApi],
/// which wraps the farm-wide, Owner-only `/api/tasks`.
class MyTaskApi {
  MyTaskApi(this._client);

  final ApiClient _client;

  Future<List<Task>> list() async {
    final data = await _client.get('/api/tasks/mine') as Map<String, dynamic>;
    final items = data['tasks'] as List<dynamic>? ?? const [];
    return items.whereType<Map<String, dynamic>>().map(Task.fromJson).toList();
  }

  /// `POST /api/tasks/mine` — the caller creates a task for themselves.
  /// Deliberately has NO `assignedTo` parameter: the backend always forces
  /// `assignedTo`/`createdBy` to the caller's own identity server-side and
  /// never reads either from the request body, so there is nothing for this
  /// client to even offer.
  Future<Task> create({
    required String title,
    required String dueDate,
    String? description,
    String? category,
    String? dueTime,
    String? sowId,
  }) =>
      _one(_client.post('/api/tasks/mine', body: {
        'title': title,
        'dueDate': dueDate,
        'description': ?description,
        'category': ?category,
        'dueTime': ?dueTime,
        'sowId': ?sowId,
      }));

  /// `PATCH /api/tasks/mine/:id` — the caller edits a task THEY created.
  /// Backend rejects this (404) for a task merely assigned to them by the
  /// Owner. No `assignedTo` parameter, same reasoning as [create].
  Future<Task> update(
    String id, {
    String? title,
    String? description,
    String? category,
    String? dueDate,
    String? dueTime,
    Object? sowId = _unset,
  }) =>
      _one(_client.patch('/api/tasks/mine/$id', body: {
        'title': ?title,
        'description': ?description,
        'category': ?category,
        'dueDate': ?dueDate,
        'dueTime': ?dueTime,
        if (!identical(sowId, _unset)) 'sowId': sowId,
      }));

  /// `DELETE /api/tasks/mine/:id` — the caller deletes a task THEY created.
  /// Backend rejects this (404) for a task merely assigned to them by the
  /// Owner.
  Future<void> delete(String id) => _client.delete('/api/tasks/mine/$id');

  Future<Task> complete(String id, {String? completionNotes}) => _one(
        _client.post(
          '/api/tasks/mine/$id/complete',
          body: {'completionNotes': ?completionNotes},
        ),
      );

  /// `PATCH /api/tasks/mine/:id/note` — the note on a task I finished
  /// (only the note changes).
  Future<Task> saveNote(String id, String completionNotes) => _one(
        _client.patch('/api/tasks/mine/$id/note', body: {'completionNotes': completionNotes}),
      );

  Future<Task> reopen(String id) =>
      _one(_client.post('/api/tasks/mine/$id/reopen'));

  Future<Task> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return Task.fromJson(data['task'] as Map<String, dynamic>);
  }
}

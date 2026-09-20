import '../core/api_client.dart';
import '../models/task.dart';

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

  Future<Task> complete(String id, {String? completionNotes}) => _one(
        _client.post(
          '/api/tasks/mine/$id/complete',
          body: {'completionNotes': ?completionNotes},
        ),
      );

  Future<Task> reopen(String id) =>
      _one(_client.post('/api/tasks/mine/$id/reopen'));

  Future<Task> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return Task.fromJson(data['task'] as Map<String, dynamic>);
  }
}

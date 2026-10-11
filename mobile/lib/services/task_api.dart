import '../core/api_client.dart';
import '../models/task.dart';

/// Sentinel for [TaskApi.update]'s `sowId`/`assignedTo`: distinguishes "caller
/// did not touch this field" (omit from the request) from "caller cleared it"
/// (send `null`).
const Object _unset = Object();

/// Wraps `/api/tasks` (Owner-only on the backend). Mirrors the Web
/// `web/src/lib/api/tasks.ts` client. Every request carries the Firebase ID
/// token as a Bearer header via [ApiClient].
class TaskApi {
  TaskApi(this._client);

  final ApiClient _client;

  Future<List<Task>> list() async {
    final data = await _client.get('/api/tasks') as Map<String, dynamic>;
    final items = data['tasks'] as List<dynamic>? ?? const [];
    return items.whereType<Map<String, dynamic>>().map(Task.fromJson).toList();
  }

  /// `GET /api/tasks/caretaker-management` — every task assigned to a
  /// Caretaker (Owner-assigned or Caretaker self-created), regardless of
  /// completion status or who completed it. The Owner Caretaker Management
  /// screens' own data source — deliberately separate from [list], which
  /// excludes every one of these tasks.
  Future<List<Task>> listCaretakerManagement() async {
    final data =
        await _client.get('/api/tasks/caretaker-management') as Map<String, dynamic>;
    final items = data['tasks'] as List<dynamic>? ?? const [];
    return items.whereType<Map<String, dynamic>>().map(Task.fromJson).toList();
  }

  Future<Task> create({
    required String title,
    required String dueDate,
    String? description,
    String? category,
    String? dueTime,
    String? sowId,
    String? assignedTo,
    String? action,
    String? vaccinationRecordId,
  }) =>
      _one(_client.post('/api/tasks', body: {
        'title': title,
        'dueDate': dueDate,
        'description': ?description,
        'category': ?category,
        'dueTime': ?dueTime,
        'sowId': ?sowId,
        'assignedTo': ?assignedTo,
        // 'health_assessment' for a Health Assessment task,
        // 'vaccination_record' (+ the plan) for a planned vaccine/medicine.
        'action': ?action,
        'vaccinationRecordId': ?vaccinationRecordId,
      }));

  Future<Task> update(
    String id, {
    String? title,
    String? description,
    String? category,
    String? dueDate,
    String? dueTime,
    Object? sowId = _unset,
    Object? assignedTo = _unset,
  }) =>
      _one(_client.patch('/api/tasks/$id', body: {
        'title': ?title,
        'description': ?description,
        'category': ?category,
        'dueDate': ?dueDate,
        'dueTime': ?dueTime,
        if (!identical(sowId, _unset)) 'sowId': sowId,
        if (!identical(assignedTo, _unset)) 'assignedTo': assignedTo,
      }));

  Future<Task> complete(String id) =>
      _one(_client.post('/api/tasks/$id/complete'));

  Future<Task> reopen(String id) => _one(_client.post('/api/tasks/$id/reopen'));

  Future<void> delete(String id) => _client.delete('/api/tasks/$id');

  Future<Task> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return Task.fromJson(data['task'] as Map<String, dynamic>);
  }
}

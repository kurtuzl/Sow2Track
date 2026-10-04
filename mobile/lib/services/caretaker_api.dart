import '../core/api_client.dart';
import '../models/caretaker.dart';

/// Wraps `/api/caretakers` (Owner-only on the backend). Mirrors the
/// [TaskApi]/`task_api.dart` pattern. Every request carries the Firebase ID
/// token (+ `X-Farm-Id`) via [ApiClient].
class CaretakerApi {
  CaretakerApi(this._client);

  final ApiClient _client;

  Future<List<Caretaker>> list() async {
    final data = await _client.get('/api/caretakers') as Map<String, dynamic>;
    final items = data['caretakers'] as List<dynamic>? ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(Caretaker.fromJson)
        .toList();
  }

  Future<Caretaker> invite({required String email}) => _one(
        _client.post('/api/caretakers', body: {'email': email}),
      );

  Future<Caretaker> resend(String id) =>
      _one(_client.post('/api/caretakers/$id/resend'));

  Future<void> delete(String id) => _client.delete('/api/caretakers/$id');

  /// Phase 9 — declines a caretaker's pending leave request; they remain
  /// active. Approving one is the existing [delete] above (it already
  /// unassigns every task/sow and removes the relationship).
  Future<Caretaker> declineLeaveRequest(String id) =>
      _one(_client.post('/api/caretakers/$id/leave/decline'));

  /// Phase 3 (Caretaker Access redesign) — grants/revokes this caretaker's
  /// Farrowing permission. Entirely independent of sow assignment; never
  /// call this from the Assign Sows flow, and never call sow-assignment
  /// endpoints from here.
  Future<Caretaker> setFarrowingPermission(String id, bool canRecordFarrowing) =>
      _one(_client.patch(
        '/api/caretakers/$id/farrowing-permission',
        body: {'canRecordFarrowing': canRecordFarrowing},
      ));

  Future<Caretaker> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return Caretaker.fromJson(data['caretaker'] as Map<String, dynamic>);
  }
}

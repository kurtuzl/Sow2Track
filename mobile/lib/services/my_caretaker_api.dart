import '../core/api_client.dart';
import '../models/caretaker.dart';

/// Wraps `/api/caretakers/me*` (Caretaker-only on the backend) — the signed-in
/// Caretaker's own relationship record, and accepting/declining their own
/// pending invitation. Kept separate from [CaretakerApi], which is the
/// Owner-side management client (`/api/caretakers` list/invite/resend/etc.) —
/// the two roles never share state.
class MyCaretakerApi {
  MyCaretakerApi(this._client);

  final ApiClient _client;

  /// Throws [ApiException] with `statusCode == 404` when this account has no
  /// caretaker invitation.
  Future<Caretaker> fetchMine() => _one(_client.get('/api/caretakers/me'));

  Future<Caretaker> accept() => _one(_client.post('/api/caretakers/me/accept'));

  Future<Caretaker> decline() =>
      _one(_client.post('/api/caretakers/me/decline'));

  /// Phase 9 — requests to leave the current farm. Only sets a pending
  /// leaveRequest on the caller's own record; the Owner must approve or
  /// decline before anything else changes.
  Future<Caretaker> requestLeave() =>
      _one(_client.post('/api/caretakers/me/leave'));

  /// Phase 9 — cancels the caller's own pending leave request.
  Future<Caretaker> cancelLeaveRequest() =>
      _one(_client.delete('/api/caretakers/me/leave'));

  Future<Caretaker> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return Caretaker.fromJson(data['caretaker'] as Map<String, dynamic>);
  }
}

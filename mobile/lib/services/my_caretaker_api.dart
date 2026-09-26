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

  /// Phase 12 — looks up ONE SPECIFIC invitation by its own id, the mechanism
  /// [FarmInvitationScreen] (pushed from a farmInvitation notification tap)
  /// uses to resolve that invitation's LIVE current state, rather than
  /// whichever record [fetchMine] would happen to pick. Throws
  /// [ApiException] with `statusCode == 404` when the id doesn't exist or
  /// doesn't belong to this account.
  Future<Caretaker> fetchById(String id) =>
      _one(_client.get('/api/caretakers/me/$id'));

  /// Phase 12 — accepts one specific invitation by id. Throws
  /// [ApiException] with `statusCode == 409` when it is no longer pending
  /// (stale notification) or when the caller is already active on another
  /// farm (the one-farm rule).
  Future<Caretaker> acceptById(String id) =>
      _one(_client.post('/api/caretakers/me/$id/accept'));

  /// Phase 12 — declines one specific invitation by id. Throws
  /// [ApiException] with `statusCode == 409` when it is no longer pending.
  Future<Caretaker> declineById(String id) =>
      _one(_client.post('/api/caretakers/me/$id/decline'));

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

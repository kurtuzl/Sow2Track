import '../core/api_client.dart';
import '../models/breeding.dart';
import '../models/health_assessment.dart';
import '../models/sow.dart';

/// Wraps `/api/{sows,breedings,health-assessments}/mine` (Caretaker-only on
/// the backend) — the signed-in Caretaker's own assigned sows and their
/// breedings/health-assessments. Every request carries the Firebase ID token
/// via [ApiClient]; the caretaker identity and farm scope are resolved
/// entirely server-side from that token, never from anything sent here.
class MyHomeApi {
  MyHomeApi(this._client);

  final ApiClient _client;

  Future<List<Sow>> mySows() async {
    final data = await _client.get('/api/sows/mine') as Map<String, dynamic>;
    final items = data['sows'] as List<dynamic>? ?? const [];
    return items.whereType<Map<String, dynamic>>().map(Sow.fromJson).toList();
  }

  Future<List<Breeding>> myBreedings() async {
    final data = await _client.get('/api/breedings/mine') as Map<String, dynamic>;
    final items = data['breedings'] as List<dynamic>? ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(Breeding.fromJson)
        .toList();
  }

  Future<List<HealthAssessment>> myHealthAssessments() async {
    final data =
        await _client.get('/api/health-assessments/mine') as Map<String, dynamic>;
    final items = data['assessments'] as List<dynamic>? ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(HealthAssessment.fromJson)
        .toList();
  }

  /// Phase 7 — records a farrowing for one of the caretaker's own farrowable
  /// breedings (`farrowingAccess` + assigned sow, both re-verified
  /// server-side regardless of what the UI shows).
  Future<Breeding> recordFarrowing(
    String breedingId, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String? notes,
  }) async {
    final data = await _client.post(
      '/api/breedings/mine/$breedingId/farrow',
      body: {
        'farrowingDate': farrowingDate,
        'totalBorn': totalBorn,
        'bornAlive': bornAlive,
        'stillborn': stillborn,
        'mummified': mummified,
        'notes': ?notes,
      },
    ) as Map<String, dynamic>;
    return Breeding.fromJson(data['breeding'] as Map<String, dynamic>);
  }
}

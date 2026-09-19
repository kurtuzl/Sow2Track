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
}

import '../core/api_client.dart';
import '../models/assessment_history.dart';
import '../models/health_assessment.dart';

/// Wraps `/api/health-assessments` (Owner-only on the backend). Mirrors the Web
/// `web/src/lib/api/healthAssessments.ts` client. Every request carries the
/// Firebase ID token as a Bearer header via [ApiClient].
///
/// `sowId`, `sowNumber`, `assessmentDate`, `gestationDay` and the risk result
/// are all derived server-side — the client only sends `breedingId`, the six
/// checklist answers, and the optional notes / photos.
class HealthAssessmentApi {
  HealthAssessmentApi(this._client);

  final ApiClient _client;

  Future<List<HealthAssessment>> list() async {
    final data =
        await _client.get('/api/health-assessments') as Map<String, dynamic>;
    final items = data['assessments'] as List<dynamic>? ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(HealthAssessment.fromJson)
        .toList();
  }

  Future<HealthAssessment> create({
    required String breedingId,
    required String appetite,
    required String activityLevel,
    required String movement,
    required String physicalCondition,
    required String behavior,
    required String otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
  }) =>
      _one(_client.post('/api/health-assessments', body: {
        'breedingId': breedingId,
        'appetite': appetite,
        'activityLevel': activityLevel,
        'movement': movement,
        'physicalCondition': physicalCondition,
        'behavior': behavior,
        'otherSigns': otherSigns,
        'notes': ?notes,
        'photos': ?photos,
        'actionTaken': ?actionTaken,
      }));

  Future<HealthAssessment> update(
    String id, {
    String? appetite,
    String? activityLevel,
    String? movement,
    String? physicalCondition,
    String? behavior,
    String? otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
  }) =>
      _one(_client.patch('/api/health-assessments/$id', body: {
        'appetite': ?appetite,
        'activityLevel': ?activityLevel,
        'movement': ?movement,
        'physicalCondition': ?physicalCondition,
        'behavior': ?behavior,
        'otherSigns': ?otherSigns,
        'notes': ?notes,
        'photos': ?photos,
        'actionTaken': ?actionTaken,
      }));

  /// Condition History for one gestation cycle — includes undone assessments
  /// (flagged), each with the task it completed and its audit trail.
  Future<List<AssessmentHistoryEntry>> history(String breedingId) async {
    final data = await _client.get(
      '/api/health-assessments/history?breedingId=${Uri.encodeQueryComponent(breedingId)}',
    ) as Map<String, dynamic>;
    return (data['history'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(AssessmentHistoryEntry.fromJson)
        .toList();
  }

  Future<void> delete(String id) =>
      _client.delete('/api/health-assessments/$id');

  Future<HealthAssessment> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return HealthAssessment.fromJson(data['assessment'] as Map<String, dynamic>);
  }
}

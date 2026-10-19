import '../core/api_client.dart';
import '../models/assessment_history.dart';
import '../models/assessment_recheck.dart';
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

  /// One assessment's photos (lists send only the count).
  Future<List<String>> photos(String id) async {
    final data = await _client.get('/api/health-assessments/$id/photos') as Map<String, dynamic>;
    return (data['photos'] as List<dynamic>? ?? const []).whereType<String>().toList();
  }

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
    String? taskId,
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
        // A Health Assessment task this completes ("Do Assessment").
        'taskId': ?taskId,
      }));

  /// Health Assessment v2: any active sow, at any stage — [answers] from
  /// `checklistBody`; the server decides her stage, the cycle and the result.
  Future<HealthAssessment> createV2({
    required String sowId,
    required Map<String, dynamic> answers,
    String? notes,
    List<String>? photos,
    String? taskId,
  }) =>
      _one(_client.post('/api/health-assessments', body: {
        'formVersion': 2,
        'sowId': sowId,
        ...answers,
        'notes': ?notes,
        'photos': ?photos,
        'taskId': ?taskId,
      }));

  /// Edits a v2 assessment's answers ([answers] from `checklistBody`).
  Future<HealthAssessment> updateV2(String id, Map<String, dynamic> answers, {String? notes}) =>
      _one(_client.patch('/api/health-assessments/$id', body: {...answers, 'notes': ?notes}));

  /// A never-bred sow's (Open-stage) assessments — they have no cycle.
  Future<List<AssessmentHistoryEntry>> historyForSow(String sowId) async {
    final data = await _client.get(
      '/api/health-assessments/history?sowId=${Uri.encodeQueryComponent(sowId)}',
    ) as Map<String, dynamic>;
    return (data['history'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(AssessmentHistoryEntry.fromJson)
        .toList();
  }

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

  /// Schedule recheck: the sow's open Health Assessment task, or whether this
  /// assessment can schedule one.
  Future<AssessmentRecheckState> recheck(String id) async {
    final data = await _client.get('/api/health-assessments/$id/recheck')
        as Map<String, dynamic>;
    return AssessmentRecheckState.fromJson(data);
  }

  /// Creates the follow-up Health Assessment task.
  Future<AssessmentRecheck> scheduleRecheck(
    String id, {
    required String dueDate,
    required String dueTime,
    required String title,
    required String description,
    // Owner: 'me' (their own task) or a caretaker id. A caretaker caller
    // gets it themself (leave it null).
    String? assignTo,
  }) async {
    final data = await _client.post('/api/health-assessments/$id/recheck', body: {
      'assignTo': ?assignTo,
      'dueDate': dueDate,
      'dueTime': dueTime,
      'title': title,
      'description': description,
    }) as Map<String, dynamic>;
    return AssessmentRecheck.fromJson(data['recheck'] as Map<String, dynamic>);
  }

  Future<void> delete(String id) =>
      _client.delete('/api/health-assessments/$id');

  Future<HealthAssessment> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return HealthAssessment.fromJson(data['assessment'] as Map<String, dynamic>);
  }
}

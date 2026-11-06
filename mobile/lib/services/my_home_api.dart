import '../core/api_client.dart';
import '../models/assessment_history.dart';
import '../models/assessment_recheck.dart';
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

  /// One of their assessments' photos (lists send only the count).
  Future<List<String>> myAssessmentPhotos(String id) async {
    final data = await _client.get('/api/health-assessments/mine/$id/photos') as Map<String, dynamic>;
    return (data['photos'] as List<dynamic>? ?? const []).whereType<String>().toList();
  }

  Future<List<Sow>> mySows() async {
    final data = await _client.get('/api/sows/mine') as Map<String, dynamic>;
    final items = data['sows'] as List<dynamic>? ?? const [];
    return items.whereType<Map<String, dynamic>>().map(Sow.fromJson).toList();
  }

  /// One sow, read-only, VIEW-gated by farm membership alone — assignment is
  /// NOT required (`GET /api/sows/farm-visible/:id`). Used only by the Sow
  /// Detail screen's single-sow fetch; the sibling farm-wide LIST endpoint
  /// (`GET /api/sows/farm-visible`) is no longer called by this app — the
  /// Caretaker Sow Management screen shows only [mySows] — but stays on the
  /// backend, untouched, since this id-based fetch still depends on it being
  /// VIEW- rather than assignment-gated.
  Future<Sow> farmVisibleSowById(String id) async {
    final data = await _client.get('/api/sows/farm-visible/$id')
        as Map<String, dynamic>;
    return Sow.fromJson(data['sow'] as Map<String, dynamic>);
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
  /// breedings (assigned sow, re-verified server-side regardless of what the
  /// UI shows — Requirement 18 removed the separate access flag).
  Future<Breeding> recordFarrowing(
    String breedingId, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String? notes,
    List<String> completeVaccinationIds = const [],
    List<String> recordGivenNames = const [],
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
        // Farrowing-day plan given at farrowing — marked done on that date.
        if (completeVaccinationIds.isNotEmpty)
          'completeVaccinationIds': completeVaccinationIds,
        // Suggested care (not planned) ticked as given — recorded done.
        if (recordGivenNames.isNotEmpty) 'recordGivenNames': recordGivenNames,
      },
    ) as Map<String, dynamic>;
    return Breeding.fromJson(data['breeding'] as Map<String, dynamic>);
  }

  /// Phase 8 — creates a new health assessment for one of the caretaker's own
  /// assigned sows' active breedings (re-verified server-side regardless of
  /// what the UI shows). Mirrors [HealthAssessmentApi.create]'s parameters.
  Future<HealthAssessment> createMyAssessment({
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
  }) async {
    final data = await _client.post('/api/health-assessments/mine', body: {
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
      // Opened from a Health Assessment task: this submission completes it
      // (same transaction, server-side).
      'taskId': ?taskId,
    }) as Map<String, dynamic>;
    return HealthAssessment.fromJson(data['assessment'] as Map<String, dynamic>);
  }

  /// Condition History for one gestation cycle of an assigned sow — includes
  /// undone assessments (flagged), each with its task + audit trail.
  Future<List<AssessmentHistoryEntry>> myAssessmentHistory(String breedingId) async {
    final data = await _client.get(
      '/api/health-assessments/mine/history?breedingId=${Uri.encodeQueryComponent(breedingId)}',
    ) as Map<String, dynamic>;
    return (data['history'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(AssessmentHistoryEntry.fromJson)
        .toList();
  }

  /// Schedule recheck: the sow's open Health Assessment task, or whether this
  /// assessment can schedule one.
  Future<AssessmentRecheckState> myRecheck(String id) async {
    final data = await _client.get('/api/health-assessments/mine/$id/recheck')
        as Map<String, dynamic>;
    return AssessmentRecheckState.fromJson(data);
  }

  /// Creates the follow-up Health Assessment task for the sow's caretaker (the caller).
  Future<AssessmentRecheck> scheduleMyRecheck(
    String id, {
    required String dueDate,
    required String dueTime,
    required String title,
    required String description,
    // Unused — a caretaker's recheck is always their own.
    String? assignTo,
  }) async {
    final data = await _client.post('/api/health-assessments/mine/$id/recheck', body: {
      'dueDate': dueDate,
      'dueTime': dueTime,
      'title': title,
      'description': description,
    }) as Map<String, dynamic>;
    return AssessmentRecheck.fromJson(data['recheck'] as Map<String, dynamic>);
  }

  /// Health Assessment v2 for one of the caretaker's own sows, at any stage.
  Future<HealthAssessment> createMyAssessmentV2({
    required String sowId,
    required Map<String, dynamic> answers,
    String? notes,
    List<String>? photos,
    String? taskId,
  }) async {
    final data = await _client.post('/api/health-assessments/mine', body: {
      'formVersion': 2,
      'sowId': sowId,
      ...answers,
      'notes': ?notes,
      'photos': ?photos,
      'taskId': ?taskId,
    }) as Map<String, dynamic>;
    return HealthAssessment.fromJson(data['assessment'] as Map<String, dynamic>);
  }

  /// Edits a v2 assessment of one of the caretaker's own sows.
  Future<HealthAssessment> updateMyAssessmentV2(String id, Map<String, dynamic> answers, {String? notes}) async {
    final data = await _client.patch('/api/health-assessments/mine/$id', body: {...answers, 'notes': ?notes})
        as Map<String, dynamic>;
    return HealthAssessment.fromJson(data['assessment'] as Map<String, dynamic>);
  }

  /// A never-bred sow's (Open-stage) assessments — they have no cycle.
  Future<List<AssessmentHistoryEntry>> myHistoryForSow(String sowId) async {
    final data = await _client.get(
      '/api/health-assessments/mine/history?sowId=${Uri.encodeQueryComponent(sowId)}',
    ) as Map<String, dynamic>;
    return (data['history'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(AssessmentHistoryEntry.fromJson)
        .toList();
  }

  /// Phase 8 — edits an existing health assessment for one of the caretaker's
  /// own assigned sows (re-verified server-side). Mirrors
  /// [HealthAssessmentApi.update]'s parameters.
  Future<HealthAssessment> updateMyAssessment(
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
  }) async {
    final data = await _client.patch('/api/health-assessments/mine/$id', body: {
      'appetite': ?appetite,
      'activityLevel': ?activityLevel,
      'movement': ?movement,
      'physicalCondition': ?physicalCondition,
      'behavior': ?behavior,
      'otherSigns': ?otherSigns,
      'notes': ?notes,
      'photos': ?photos,
      'actionTaken': ?actionTaken,
    }) as Map<String, dynamic>;
    return HealthAssessment.fromJson(data['assessment'] as Map<String, dynamic>);
  }

  /// How her litter ended (weaned / all piglets died / taken from her) —
  /// recorded by a caretaker; the Owner is told.
  Future<void> recordWeaning(
    String breedingId, {
    required String weanedOn,
    required String reason,
    int? weanedCount,
    String? takenTo,
    String? takenSowId,
    String? why,
    String? note,
    String? backPen,
  }) async {
    await _client.post(
      '/api/breedings/mine/$breedingId/wean',
      body: {
        'weanedOn': weanedOn,
        'reason': reason,
        'weanedCount': ?weanedCount,
        'takenTo': ?takenTo,
        'takenSowId': ?takenSowId,
        'why': ?why,
        'note': ?note,
        'backPen': ?backPen,
      },
    );
  }

  /// Undo the caretaker's own farrowing (within 5 minutes): she's back in
  /// gestation, the care ticked at farrowing back to planned.
  Future<void> undoMyFarrowing(String breedingId) =>
      _client.delete('/api/breedings/mine/$breedingId/farrow');

  /// Undo the caretaker's own litter end (within 5 minutes).
  Future<void> undoMyWeaning(String breedingId) =>
      _client.delete('/api/breedings/mine/$breedingId/wean');
}

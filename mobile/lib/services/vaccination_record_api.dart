import '../core/api_client.dart';
import '../models/vaccination_record.dart';

/// Wraps the Owner `/api/vaccination-records` endpoints — the same ones the
/// Web `web/src/lib/api/vaccinationRecords.ts` client uses. (The Caretaker
/// `/mine` routes are deliberately not used here.)
class VaccinationRecordApi {
  VaccinationRecordApi(this._client);

  final ApiClient _client;

  Future<List<VaccinationRecord>> list() async {
    final data =
        await _client.get('/api/vaccination-records') as Map<String, dynamic>;
    final items = data['records'] as List<dynamic>? ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(VaccinationRecord.fromJson)
        .toList();
  }

  /// Exactly one of [breedingId] / [sowId] scopes the record on the backend:
  /// `breedingId` for a cycle-linked record, `sowId` alone for a
  /// `type: 'sow'` record with no cycle. Sending both is accepted too.
  Future<VaccinationRecord> create({
    String? sowId,
    String? breedingId,
    required String type,
    required String category,
    required String name,
    String? notes,
    String? timingKey,
    String? scheduledDate,
    bool isAdHoc = false,
    String? completedDate,
    String? completedBy,
    String? completionNotes,
  }) =>
      _one(_client.post('/api/vaccination-records', body: {
        'sowId': ?sowId,
        'breedingId': ?breedingId,
        'type': type,
        'category': category,
        'name': name,
        'notes': ?notes,
        'timingKey': ?timingKey,
        'isAdHoc': isAdHoc,
        'scheduledDate': ?scheduledDate,
        'completedDate': ?completedDate,
        'completedBy': ?completedBy,
        'completionNotes': ?completionNotes,
      }));

  /// [scheduledDate] is only sent when [setScheduledDate] is true, so a
  /// caller can explicitly clear it (null) or leave it untouched.
  Future<VaccinationRecord> update(
    String id, {
    String? name,
    String? category,
    String? notes,
    bool setScheduledDate = false,
    String? scheduledDate,
    String? completedDate,
    String? completedBy,
    String? completionNotes,
  }) =>
      _one(_client.patch('/api/vaccination-records/$id', body: {
        'name': ?name,
        'category': ?category,
        'notes': ?notes,
        if (setScheduledDate) 'scheduledDate': scheduledDate,
        'completedDate': ?completedDate,
        'completedBy': ?completedBy,
        'completionNotes': ?completionNotes,
      }));

  Future<VaccinationRecord> complete(String id) =>
      _one(_client.post('/api/vaccination-records/$id/complete'));

  Future<VaccinationRecord> undo(String id) =>
      _one(_client.post('/api/vaccination-records/$id/undo'));

  Future<void> delete(String id) =>
      _client.delete('/api/vaccination-records/$id');

  Future<VaccinationRecord> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return VaccinationRecord.fromJson(data['record'] as Map<String, dynamic>);
  }
}

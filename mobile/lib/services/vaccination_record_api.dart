import '../core/api_client.dart';
import '../models/previous_plan.dart';
import '../models/vaccination_record.dart';

/// Wraps the `/api/vaccination-records` endpoints — the same ones the Web
/// `web/src/lib/api/vaccinationRecords.ts` client uses. The default
/// constructor targets the Owner routes; [VaccinationRecordApi.mine] targets
/// the Caretaker `/mine` twins (same request/response shapes), which the
/// backend scopes to sows assigned to the caller on every call.
class VaccinationRecordApi {
  VaccinationRecordApi(this._client) : _base = '/api/vaccination-records';

  /// Caretaker self-service: `/api/vaccination-records/mine[/:id[/…]]`.
  VaccinationRecordApi.mine(this._client)
      : _base = '/api/vaccination-records/mine';

  final ApiClient _client;
  final String _base;

  Future<List<VaccinationRecord>> list() async {
    final data =
        await _client.get(_base) as Map<String, dynamic>;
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
      _one(_client.post(_base, body: {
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
      _one(_client.patch('$_base/$id', body: {
        'name': ?name,
        'category': ?category,
        'notes': ?notes,
        if (setScheduledDate) 'scheduledDate': scheduledDate,
        'completedDate': ?completedDate,
        'completedBy': ?completedBy,
        'completionNotes': ?completionNotes,
      }));

  /// [pen]: "Transfer to Farrowing Pen" — the pen she is in now (optional).
  Future<VaccinationRecord> complete(String id, {String? pen}) =>
      _one(_client.post('$_base/$id/complete', body: pen == null ? null : {'pen': pen}));

  /// "Record as done" on an ended cycle: the day it was actually done.
  Future<VaccinationRecord> recordDone(String id, String completedDate) =>
      _one(_client.post('$_base/$id/complete', body: {'completedDate': completedDate}));

  Future<VaccinationRecord> undo(String id) =>
      _one(_client.post('$_base/$id/undo'));

  Future<void> delete(String id) =>
      _client.delete('$_base/$id');

  /// Owner: the plans a caretaker task can be made for — one sow's, or (no
  /// [sowId]) the whole farm's: open, dated, the sow's current cycle, no task
  /// yet (`GET /linkable[?sowId=]`).
  Future<List<VaccinationRecord>> linkable([String? sowId]) async {
    final data = await _client.get(
      sowId == null
          ? '$_base/linkable'
          : '$_base/linkable?sowId=${Uri.encodeQueryComponent(sowId)}',
    ) as Map<String, dynamic>;
    final items = data['records'] as List<dynamic>? ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(VaccinationRecord.fromJson)
        .toList();
  }

  /// Owner: sows pregnant again, each with what was planned for her last
  /// farrowed cycle (`GET /previous-plans`).
  Future<List<PreviousPlan>> previousPlans() async {
    final data = await _client.get('$_base/previous-plans') as Map<String, dynamic>;
    final items = data['plans'] as List<dynamic>? ?? const [];
    return items.whereType<Map<String, dynamic>>().map(PreviousPlan.fromJson).toList();
  }

  /// Owner: plans the ticked [items] from her last cycle on this pregnancy
  /// (`POST /previous-plans/:breedingId`). Returns the created records.
  Future<List<VaccinationRecord>> applyPreviousPlan(
    String breedingId,
    List<PreviousPlanItem> items,
  ) async {
    final data = await _client.post(
      '$_base/previous-plans/$breedingId',
      body: {'items': [for (final i in items) i.toPickJson()]},
    ) as Map<String, dynamic>;
    final records = data['records'] as List<dynamic>? ?? const [];
    return records.whereType<Map<String, dynamic>>().map(VaccinationRecord.fromJson).toList();
  }

  Future<VaccinationRecord> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    return VaccinationRecord.fromJson(data['record'] as Map<String, dynamic>);
  }
}

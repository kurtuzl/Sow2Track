import '../core/api_client.dart';
import '../models/sow.dart';

/// Sentinel for [SowApi.update]'s `assignedTo`: distinguishes "caller did not
/// touch assignedTo" (omit from the request) from "caller cleared it"
/// (send `null`). Mirrors `TaskApi.update`'s identical `_unset` for `sowId`.
const Object _unset = Object();

/// Wraps `GET/POST/PATCH/DELETE /api/sows` (Owner-only on the backend).
class SowApi {
  SowApi(this._client);

  final ApiClient _client;

  Future<List<Sow>> list() async {
    final data = await _client.get('/api/sows') as Map<String, dynamic>;
    final sows = data['sows'] as List<dynamic>? ?? const [];
    return sows.whereType<Map<String, dynamic>>().map(Sow.fromJson).toList();
  }

  Future<Sow> getById(String id) async {
    final data = await _client.get('/api/sows/$id') as Map<String, dynamic>;
    return Sow.fromJson(data['sow'] as Map<String, dynamic>);
  }

  Future<Sow> create({
    required String tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    final data = await _client.post('/api/sows', body: {
      'tagId': tagId,
      'idType': ?idType,
      'looks': ?looks,
      'pen': ?pen,
      'breed': ?breed,
      'weight': ?weight,
      'notes': ?notes,
      'previousGestationDays': ?previousGestationDays,
    }) as Map<String, dynamic>;
    return Sow.fromJson(data['sow'] as Map<String, dynamic>);
  }

  /// [previousGestationDays] sets the sow's previous-record value when
  /// provided; leave both it and [clearPreviousGestationDays] unset to leave
  /// the field untouched (the default, used by every caller that doesn't
  /// touch this field — e.g. archive/restore). Pass
  /// `clearPreviousGestationDays: true` to explicitly remove an existing
  /// value (the Edit Sow form unchecking "Has Previous Gestation Record").
  /// [assignedTo]: a `Caretaker.id` to assign, or `null` to unassign; leave
  /// unset to leave the current assignment untouched (the default, used by
  /// every caller that doesn't touch this field).
  Future<Sow> update(
    String id, {
    String? tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    bool clearPreviousGestationDays = false,
    String? idType,
    String? looks,
    String? pen,
    bool? archived,
    String? archiveReason,
    String? archiveNote,
    String? leftOn,
    String? archiveWhy,
    Object? assignedTo = _unset,
  }) async {
    final data = await _client.patch('/api/sows/$id', body: {
      'tagId': ?tagId,
      'idType': ?idType,
      'looks': ?looks,
      'pen': ?pen,
      'breed': ?breed,
      'weight': ?weight,
      'notes': ?notes,
      if (clearPreviousGestationDays)
        'previousGestationDays': null
      else
        'previousGestationDays': ?previousGestationDays,
      'archived': ?archived,
      'archiveReason': ?archiveReason,
      'archiveNote': ?archiveNote,
      'leftOn': ?leftOn,
      'archiveWhy': ?archiveWhy,
      if (!identical(assignedTo, _unset)) 'assignedTo': assignedTo,
    }) as Map<String, dynamic>;
    return Sow.fromJson(data['sow'] as Map<String, dynamic>);
  }

  Future<void> delete(String id) => _client.delete('/api/sows/$id');

  /// She goes with all her records — the Owner saw the warning and typed the
  /// code.
  Future<void> deleteWithRecords(String id) => _client.delete('/api/sows/$id?withRecords=true');

  /// What deleting her with all her records would erase (for the warning).
  Future<SowDeleteImpact> deleteImpact(String id) async {
    final data = await _client.get('/api/sows/$id/delete-impact') as Map<String, dynamic>;
    return SowDeleteImpact.fromJson(data['impact'] as Map<String, dynamic>);
  }
}

/// Counts shown in the "Delete her and all her records?" warning.
class SowDeleteImpact {
  const SowDeleteImpact({
    this.breedings = 0,
    this.farrowings = 0,
    this.healthChecks = 0,
    this.careRecords = 0,
    this.heatChecks = 0,
    this.openTasks = 0,
  });

  factory SowDeleteImpact.fromJson(Map<String, dynamic> json) {
    int n(String key) => (json[key] as num?)?.toInt() ?? 0;
    return SowDeleteImpact(
      breedings: n('breedings'),
      farrowings: n('farrowings'),
      healthChecks: n('healthChecks'),
      careRecords: n('careRecords'),
      heatChecks: n('heatChecks'),
      openTasks: n('openTasks'),
    );
  }

  final int breedings;
  final int farrowings;
  final int healthChecks;
  final int careRecords;
  final int heatChecks;
  final int openTasks;

  bool get isEmpty => breedings + healthChecks + careRecords + heatChecks + openTasks == 0;
}

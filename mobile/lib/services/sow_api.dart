import '../core/api_client.dart';
import '../models/sow.dart';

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
  }) async {
    final data = await _client.post('/api/sows', body: {
      'tagId': tagId,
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
  Future<Sow> update(
    String id, {
    String? tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    bool clearPreviousGestationDays = false,
    bool? archived,
  }) async {
    final data = await _client.patch('/api/sows/$id', body: {
      'tagId': ?tagId,
      'breed': ?breed,
      'weight': ?weight,
      'notes': ?notes,
      if (clearPreviousGestationDays)
        'previousGestationDays': null
      else
        'previousGestationDays': ?previousGestationDays,
      'archived': ?archived,
    }) as Map<String, dynamic>;
    return Sow.fromJson(data['sow'] as Map<String, dynamic>);
  }

  Future<void> delete(String id) => _client.delete('/api/sows/$id');
}

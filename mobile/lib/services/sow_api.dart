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
  }) async {
    final data = await _client.post('/api/sows', body: {
      'tagId': tagId,
      'breed': ?breed,
      'weight': ?weight,
      'notes': ?notes,
    }) as Map<String, dynamic>;
    return Sow.fromJson(data['sow'] as Map<String, dynamic>);
  }

  Future<Sow> update(
    String id, {
    String? tagId,
    String? breed,
    String? weight,
    String? notes,
    bool? archived,
  }) async {
    final data = await _client.patch('/api/sows/$id', body: {
      'tagId': ?tagId,
      'breed': ?breed,
      'weight': ?weight,
      'notes': ?notes,
      'archived': ?archived,
    }) as Map<String, dynamic>;
    return Sow.fromJson(data['sow'] as Map<String, dynamic>);
  }

  Future<void> delete(String id) => _client.delete('/api/sows/$id');
}

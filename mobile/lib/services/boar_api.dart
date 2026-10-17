import '../core/api_client.dart';
import '../models/boar.dart';

/// Wraps `GET/POST/PATCH/DELETE /api/boars` (Owner-only on the backend).
/// Mirrors [SowApi].
class BoarApi {
  BoarApi(this._client);

  final ApiClient _client;

  Future<List<Boar>> list() async {
    final data = await _client.get('/api/boars') as Map<String, dynamic>;
    final boars = data['boars'] as List<dynamic>? ?? const [];
    return boars.whereType<Map<String, dynamic>>().map(Boar.fromJson).toList();
  }

  Future<Boar> getById(String id) async {
    final data = await _client.get('/api/boars/$id') as Map<String, dynamic>;
    return Boar.fromJson(data['boar'] as Map<String, dynamic>);
  }

  Future<Boar> create({
    required String boarNumber,
    String? breed,
    String? weight,
    String? notes,
    String? registrationDate,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    final data = await _client.post('/api/boars', body: {
      'boarNumber': boarNumber,
      'idType': ?idType,
      'looks': ?looks,
      'pen': ?pen,
      'breed': ?breed,
      'weight': ?weight,
      'notes': ?notes,
      'registrationDate': ?registrationDate,
    }) as Map<String, dynamic>;
    return Boar.fromJson(data['boar'] as Map<String, dynamic>);
  }

  Future<Boar> update(
    String id, {
    String? boarNumber,
    String? breed,
    String? weight,
    String? notes,
    String? registrationDate,
    bool? archived,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    final data = await _client.patch('/api/boars/$id', body: {
      'boarNumber': ?boarNumber,
      'idType': ?idType,
      'looks': ?looks,
      'pen': ?pen,
      'breed': ?breed,
      'weight': ?weight,
      'notes': ?notes,
      'registrationDate': ?registrationDate,
      'archived': ?archived,
    }) as Map<String, dynamic>;
    return Boar.fromJson(data['boar'] as Map<String, dynamic>);
  }

  Future<void> delete(String id) => _client.delete('/api/boars/$id');

  /// He was used in breedings and the Owner typed the code — those breedings
  /// stay on the sows and keep his number.
  Future<void> deleteWithRecords(String id) => _client.delete('/api/boars/$id?withRecords=true');
}

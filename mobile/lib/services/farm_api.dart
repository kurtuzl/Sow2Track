import '../core/api_client.dart';
import '../models/farm.dart';

/// Wraps `GET/POST/PATCH /api/farms` and `PATCH /api/users/me` (Owner-only).
class FarmApi {
  FarmApi(this._client);

  final ApiClient _client;

  /// Every farm the caller owns (active + archived) plus the selected farmId.
  /// The first call bootstraps the owner's default farm and migrates existing
  /// records.
  Future<({List<Farm> farms, String currentFarmId})> list() async {
    final data = await _client.get('/api/farms') as Map<String, dynamic>;
    final farms = (data['farms'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(Farm.fromJson)
        .toList();
    return (
      farms: farms,
      currentFarmId: data['currentFarmId'] as String? ?? '',
    );
  }

  Future<Farm> create({
    required String name,
    String? location,
    String? contactNumber,
    String? description,
  }) async {
    final data = await _client.post('/api/farms', body: {
      'name': name,
      'location': ?location,
      'contactNumber': ?contactNumber,
      'description': ?description,
    }) as Map<String, dynamic>;
    return Farm.fromJson(data['farm'] as Map<String, dynamic>);
  }

  Future<Farm> update(
    String id, {
    String? name,
    String? location,
    String? contactNumber,
    String? description,
    String? status,
  }) async {
    final data = await _client.patch('/api/farms/$id', body: {
      'name': ?name,
      'location': ?location,
      'contactNumber': ?contactNumber,
      'description': ?description,
      'status': ?status,
    }) as Map<String, dynamic>;
    return Farm.fromJson(data['farm'] as Map<String, dynamic>);
  }

  /// Set the Owner's currently-selected farm.
  Future<String> select(String farmId) async {
    final data = await _client
        .patch('/api/users/me', body: {'farmId': farmId}) as Map<String, dynamic>;
    return data['farmId'] as String? ?? farmId;
  }

  /// Permanently delete a farm. Archiving first is NOT required. The backend
  /// only allows this when the farm has zero remaining sows/boars/breedings/
  /// tasks/health assessments — otherwise it throws with a message to show
  /// the Owner.
  Future<void> delete(String id) => _client.delete('/api/farms/$id');
}

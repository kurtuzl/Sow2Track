import '../core/api_client.dart';
import '../models/breeding.dart';

/// Wraps the breeding / gestation / farrowing endpoints under `/api/breedings`
/// (Owner-only on the backend).
class BreedingApi {
  BreedingApi(this._client);

  final ApiClient _client;

  Future<List<Breeding>> list() async {
    final data = await _client.get('/api/breedings') as Map<String, dynamic>;
    final items = data['breedings'] as List<dynamic>? ?? const [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(Breeding.fromJson)
        .toList();
  }

  Future<Breeding> create({
    required String sowId,
    required String sowNumber,
    required String breedingDate,
    required String boarId,
    int? gestationDays,
    String? breed,
    String? notes,
  }) => _one(
    _client.post(
      '/api/breedings',
      body: {
        'sowId': sowId,
        'sowNumber': sowNumber,
        'breedingDate': breedingDate,
        'boarId': boarId,
        'gestationDays': ?gestationDays,
        'breed': ?breed,
        'notes': ?notes,
      },
    ),
  );

  Future<Breeding> update(
    String id, {
    String? breedingDate,
    int? gestationDays,
    String? boarId,
    String? notes,
  }) => _one(
    _client.patch(
      '/api/breedings/$id',
      body: {
        'breedingDate': ?breedingDate,
        'gestationDays': ?gestationDays,
        'boarId': ?boarId,
        'notes': ?notes,
      },
    ),
  );

  Future<Breeding> confirmPregnancy(String id) =>
      _one(_client.post('/api/breedings/$id/confirm'));

  /// "Not pregnant" — with why ('heat-seen' / 'other').
  Future<Breeding> markUnsuccessful(String id, {String? reason}) => _one(
    _client.post('/api/breedings/$id/unsuccessful', body: {'reason': ?reason}),
  );

  /// Undo "Not pregnant" — back to Awaiting Check.
  Future<Breeding> undoUnsuccessful(String id) =>
      _one(_client.post('/api/breedings/$id/undo-unsuccessful'));

  /// Undo "Confirm Pregnant" — back to Awaiting Check; the plans it made go.
  Future<Breeding> undoConfirm(String id) =>
      _one(_client.post('/api/breedings/$id/undo-confirm'));

  /// Undo "Pregnancy lost" — pregnant again, her plans and tasks back.
  Future<Breeding> undoLost(String id) =>
      _one(_client.post('/api/breedings/$id/undo-lost'));

  /// A confirmed pregnancy lost before farrowing — kept as a failed breeding.
  /// [note]: "other" — what happened, in the Owner's words.
  Future<Breeding> markLost(
    String id, {
    required String lostDate,
    required String reason,
    String? note,
    String? backPen,
  }) => _one(
    _client.post(
      '/api/breedings/$id/lost',
      body: {'lostDate': lostDate, 'reason': reason, 'note': ?note, 'backPen': ?backPen},
    ),
  );

  Future<Breeding> rebreed(
    String id, {
    required String breedingDate,
    String? boarId,
  }) => _one(
    _client.post(
      '/api/breedings/$id/rebreed',
      body: {'breedingDate': breedingDate, 'boarId': ?boarId},
    ),
  );

  /// Her litter's weaning (also when her piglets died or were moved): she
  /// can be bred again.
  Future<Breeding> wean(
    String id,
    String weanedOn, {
    String reason = 'weaned',
    int? weanedCount,
    String? takenTo,
    String? takenSowId,
    String? why,
    String? note,
    String? backPen,
  }) => _one(
    _client.post(
      '/api/breedings/$id/wean',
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
    ),
  );

  /// Remove her litter's end (a mistake): nursing again, Weaning plan back.
  Future<Breeding> clearWean(String id) =>
      _one(_client.delete('/api/breedings/$id/wean'));

  /// Her weaned piglets were sold ([sold]), or not after all: their plans
  /// left are not needed / back.
  Future<void> setPigletsSold(String id, bool sold) async {
    final path = '/api/breedings/$id/piglets-sold';
    if (sold) {
      await _client.post(path);
    } else {
      await _client.delete(path);
    }
  }

  Future<Breeding> recordFarrowing(
    String id, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String? notes,
    List<String> completeVaccinationIds = const [],
    List<String> recordGivenNames = const [],
  }) => _one(
    _client.post(
      '/api/breedings/$id/farrow',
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
    ),
  );

  /// Corrects a recorded farrowing (Owner) — same as Web's updateFarrowing.
  Future<Breeding> updateFarrowing(
    String id, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String notes = '',
  }) => _one(
    _client.patch(
      '/api/breedings/$id',
      body: {
        'farrowingDate': farrowingDate,
        'totalBorn': totalBorn,
        'bornAlive': bornAlive,
        'stillborn': stillborn,
        'mummified': mummified,
        'farrowingNotes': notes,
      },
    ),
  );

  /// Hands this pregnancy's farrowing to the sow's caretaker, or takes it
  /// back (null). Same as Web.
  Future<Breeding> setFarrowingHandler(String id, String? caretakerId) => _one(
    _client.post(
      '/api/breedings/$id/farrowing-handler',
      body: {'caretakerId': caretakerId},
    ),
  );

  /// [outcome]: 'still-pregnant' (back to In Gestation, up to Day 125) or
  /// 'not-farrowed' (Needs Rebreeding from [lostDate]).
  Future<Breeding> deleteFarrowingRecord(
    String id, {
    String outcome = 'still-pregnant',
    String? lostDate,
  }) => _one(
    _client.delete(
      '/api/breedings/$id/farrow',
      body: {'outcome': outcome, 'lostDate': ?lostDate},
    ),
  );

  Future<void> delete(String id) => _client.delete('/api/breedings/$id');

  /// "Delete this cycle" — the Owner typed the code; it goes with its
  /// farrowing, heat checks, health checks and care.
  Future<void> deleteWithRecords(String id) =>
      _client.delete('/api/breedings/$id?withRecords=true');

  /// What moved with the last edit (care plans, heat check tasks, days).
  ({int plans, int heatTasks, int days})? lastMoved;

  Future<Breeding> _one(Future<dynamic> request) async {
    final data = await request as Map<String, dynamic>;
    final moved = data['moved'];
    lastMoved = moved is Map
        ? (
            plans: (moved['plans'] as num?)?.toInt() ?? 0,
            heatTasks: (moved['heatTasks'] as num?)?.toInt() ?? 0,
            days: (moved['days'] as num?)?.toInt() ?? 0,
          )
        : null;
    return Breeding.fromJson(data['breeding'] as Map<String, dynamic>);
  }
}

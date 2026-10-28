import '../core/api_client.dart';
import '../core/pregnancy_check.dart';

/// Heat checks / scans for breedings waiting for their pregnancy check. The
/// default constructor targets the Owner routes; [PregnancyCheckApi.mine]
/// targets the Caretaker's own sows. Recording a check never changes the
/// breeding — Confirm / Unsuccessful stay the Owner's decision.
class PregnancyCheckApi {
  PregnancyCheckApi(this._client) : mine = false;

  PregnancyCheckApi.mine(this._client) : mine = true;

  final ApiClient _client;
  final bool mine;

  String get _base => mine ? '/api/breedings/mine' : '/api/breedings';

  Future<List<PregnancyCheck>> list() async => (await overview()).checks;

  /// The checks plus each sow's open Heat Check task.
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async {
    final data = await _client.get('$_base/pregnancy-checks') as Map<String, dynamic>;
    final items = data['checks'] as List<dynamic>? ?? const [];
    final tasks = data['openTasks'] as List<dynamic>? ?? const [];
    return (
      checks: items.whereType<Map<String, dynamic>>().map(PregnancyCheck.fromJson).toList(),
      openTasks: tasks.whereType<Map<String, dynamic>>().map(OpenHeatTask.fromJson).toList(),
    );
  }

  Future<PregnancyCheck> record(
    String breedingId, {
    required String method,
    required String result,
    required String checkDate,
    String notes = '',
  }) async {
    final data = await _client.post('$_base/$breedingId/pregnancy-checks', body: {
      'method': method,
      'result': result,
      'checkDate': checkDate,
      'notes': notes,
    }) as Map<String, dynamic>;
    return PregnancyCheck.fromJson(data['check'] as Map<String, dynamic>);
  }

  /// Caretaker with the Owner's "Decide Pregnancy" switch on: Confirm Pregnant
  /// ([confirmed]) or mark Unsuccessful, on their own sow.
  Future<void> decide(String breedingId, {required bool confirmed}) =>
      _client.post('/api/breedings/mine/$breedingId/${confirmed ? 'confirm' : 'unsuccessful'}');

  /// Undo the caretaker's own decision (within 5 minutes).
  Future<void> undoDecide(String breedingId, {required bool confirmed}) => _client.post(
    '/api/breedings/mine/$breedingId/${confirmed ? 'undo-confirm' : 'undo-unsuccessful'}',
  );

  /// Owner only (a mistaken entry).
  /// The Owner removes any check; a caretaker undoes their own (5 minutes).
  Future<void> remove(String id) => _client.delete('$_base/pregnancy-checks/$id');
}

import 'package:flutter/foundation.dart';

import '../core/errors.dart';
import '../models/farm.dart';
import '../services/farm_api.dart';

enum FarmLoadStatus { idle, loading, ready, error }

/// Owns the Owner's farms and the currently-selected farm (Multiple Farms
/// feature). The selection is server-authoritative (`users/{uid}.farmId`, echoed
/// by `GET /api/farms`); this controller mirrors it in memory and every request
/// carries it via `ApiClient.farmIdProvider` → `X-Farm-Id`.
///
/// [onFarmChanged] is invoked whenever the active farm changes (initial load or
/// a switch) so the composition root can drop the other controllers' caches and
/// let screens re-fetch farm-specific data.
class FarmController extends ChangeNotifier {
  FarmController({required this.farmApi, this.onFarmChanged});

  final FarmApi farmApi;
  final VoidCallback? onFarmChanged;

  FarmLoadStatus _status = FarmLoadStatus.idle;
  FarmLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Farm> _farms = const [];
  List<Farm> get farms => _farms;
  List<Farm> get activeFarms => _farms.where((f) => f.active).toList();
  List<Farm> get archivedFarms => _farms.where((f) => f.archived).toList();

  String? _currentFarmId;
  String? get currentFarmId => _currentFarmId;
  Farm? get currentFarm {
    for (final f in _farms) {
      if (f.id == _currentFarmId) return f;
    }
    return null;
  }

  /// Owner has 2+ active farms but none is validly selected — the mobile Figma
  /// shows FarmSelectionScreen. With server-side bootstrap this is rare.
  bool get needsSelection =>
      _initialised &&
      activeFarms.length > 1 &&
      !activeFarms.any((f) => f.id == _currentFarmId);

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = FarmLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final result = await farmApi.list();
      _farms = result.farms;
      final changed = _currentFarmId != result.currentFarmId;
      _currentFarmId = result.currentFarmId.isEmpty ? null : result.currentFarmId;
      _initialised = true;
      _status = FarmLoadStatus.ready;
      _error = null;
      notifyListeners();
      if (changed) onFarmChanged?.call();
    } catch (error) {
      _error = describeError(error);
      _status = FarmLoadStatus.error;
      notifyListeners();
    }
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops cached farm state. Called by the composition root when the
  /// authenticated account changes (or signs out).
  void reset() {
    if (!_initialised && _farms.isEmpty && _currentFarmId == null) return;
    _farms = const [];
    _currentFarmId = null;
    _initialised = false;
    _status = FarmLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  /// Change the active farm. Optimistic: the id switches immediately (so the
  /// next requests are already scoped), then the server selection is persisted.
  Future<void> switchFarm(String farmId) async {
    if (farmId == _currentFarmId) return;
    final previous = _currentFarmId;
    _currentFarmId = farmId;
    notifyListeners();
    onFarmChanged?.call();
    try {
      await farmApi.select(farmId);
    } catch (error) {
      _currentFarmId = previous;
      notifyListeners();
      onFarmChanged?.call();
      rethrow;
    }
  }

  Future<Farm> createFarm({
    required String name,
    String? location,
    String? contactNumber,
    String? description,
  }) async {
    final farm = await farmApi.create(
      name: name,
      location: location,
      contactNumber: contactNumber,
      description: description,
    );
    await load(silent: true);
    return farm;
  }

  Future<void> updateFarm(
    String id, {
    String? name,
    String? location,
    String? contactNumber,
    String? description,
  }) async {
    await farmApi.update(
      id,
      name: name,
      location: location,
      contactNumber: contactNumber,
      description: description,
    );
    await load(silent: true);
  }

  Future<void> archiveFarm(String id) async {
    await farmApi.update(id, status: 'archived');
    await load(silent: true);
  }

  Future<void> restoreFarm(String id) async {
    await farmApi.update(id, status: 'active');
    await load(silent: true);
  }

  /// Permanently delete an empty farm — archiving first is not required.
  /// Rejects (rethrows, with a message to show the Owner) if the farm still
  /// has records.
  Future<void> deleteFarm(String id) async {
    await farmApi.delete(id);
    await load(silent: true);
  }
}

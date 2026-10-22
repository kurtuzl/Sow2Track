import 'package:flutter/foundation.dart';

import '../core/errors.dart';
import '../models/caretaker.dart';
import '../services/caretaker_api.dart';

/// Load state of the caretaker list (`GET /api/caretakers`).
enum CaretakerLoadStatus { idle, loading, ready, error }

/// Owns the Owner's caretaker list (`GET /api/caretakers`). Mirrors the
/// [TaskController]/`task_controller.dart` pattern: every mutation re-runs
/// `GET /api/caretakers` so the UI always reflects the backend's canonical
/// state.
class CaretakerController extends ChangeNotifier {
  CaretakerController({required this.caretakerApi});

  final CaretakerApi caretakerApi;

  CaretakerLoadStatus _status = CaretakerLoadStatus.idle;
  CaretakerLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Caretaker> _caretakers = const [];
  List<Caretaker> get caretakers => _caretakers;

  List<Caretaker> get pending => _caretakers
      .where((c) => c.status == CaretakerStatus.pending)
      .toList();
  List<Caretaker> get active =>
      _caretakers.where((c) => c.status == CaretakerStatus.active).toList();

  Caretaker? byId(String? id) {
    if (id == null) return null;
    for (final caretaker in _caretakers) {
      if (caretaker.id == id) return caretaker;
    }
    return null;
  }

  // ---- list loading ----

  /// Fetches caretakers. Pass [silent] for a background refresh (after a
  /// mutation) so the list stays on screen.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = CaretakerLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      _caretakers = await caretakerApi.list();
      _initialised = true;
      _status = CaretakerLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = CaretakerLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops the cached caretakers / load state. Called by the composition root
  /// whenever the authenticated Firebase account changes (or signs out), or
  /// the active farm switches, so one account/farm's caretakers can never
  /// linger in memory. Screens re-fetch on their next mount.
  void reset() {
    if (!_initialised &&
        _caretakers.isEmpty &&
        _status == CaretakerLoadStatus.idle) {
      return;
    }
    _caretakers = const [];
    _initialised = false;
    _status = CaretakerLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  // ---- mutations: call the API, then silently reload so the UI reflects the
  //      server's canonical state. Errors propagate to the caller. ----

  Future<void> invite(String email) async {
    await caretakerApi.invite(email: email);
    await load(silent: true);
  }

  /// Turns a caretaker's Care Planning on or off.
  Future<void> setCarePermission(String id, bool canManageCare) async {
    await caretakerApi.setCarePermission(id, canManageCare);
    await load(silent: true);
  }

  /// Turns a caretaker's Decide Pregnancy on or off.
  Future<void> setPregnancyPermission(String id, bool canDecidePregnancy) async {
    await caretakerApi.setPregnancyPermission(id, canDecidePregnancy);
    await load(silent: true);
  }

  Future<void> resend(String id) async {
    await caretakerApi.resend(id);
    await load(silent: true);
  }

  Future<void> remove(String id) async {
    await caretakerApi.delete(id);
    await load(silent: true);
  }

  /// Phase 9 — declines a pending leave request. The caretaker stays active.
  /// Approving one is [remove] above (the existing removal path).
  Future<void> declineLeaveRequest(String id) async {
    await caretakerApi.declineLeaveRequest(id);
    await load(silent: true);
  }
}

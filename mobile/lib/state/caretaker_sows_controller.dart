import 'package:flutter/foundation.dart';

import '../core/errors.dart';
import '../models/sow.dart';
import '../services/my_home_api.dart';

/// Load state of the farm-wide "All Sows" list (`GET /api/sows/farm-visible`).
enum CaretakerSowsLoadStatus { idle, loading, ready, error }

/// Phase 4 (Caretaker Access redesign) — VIEW: owns the Caretaker's farm-wide
/// "All Sows" list, independent of assignment. Deliberately separate from
/// [MyHomeController], which keeps its own distinct "my assigned sows only"
/// (`GET /api/sows/mine`) meaning — the two are never merged or
/// cross-filtered on the client; each tab in the new Sows screen uses the
/// controller/endpoint that actually matches its own meaning.
///
/// Single-sow detail ([fetchDetail]) is a stateless passthrough rather than a
/// cached id-keyed list — the Sow Detail screen owns its own local
/// loading/error state for the one fetch it needs, same as this app's other
/// one-off detail fetches. Still routed through this controller (never a raw
/// HTTP call in a widget), per this project's UI -> Controller -> API
/// service -> Backend convention.
class CaretakerSowsController extends ChangeNotifier {
  CaretakerSowsController({required this.api});

  final MyHomeApi api;

  CaretakerSowsLoadStatus _status = CaretakerSowsLoadStatus.idle;
  CaretakerSowsLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Sow> _sows = const [];
  List<Sow> get sows => _sows;

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = CaretakerSowsLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      _sows = await api.farmVisibleSows();
      _initialised = true;
      _status = CaretakerSowsLoadStatus.ready;
      _error = null;
    } catch (error) {
      _error = describeError(error);
      _status = CaretakerSowsLoadStatus.error;
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Fetches one sow, read-only, VIEW-gated by farm membership alone — never
  /// requires assignment. Throws on failure (wrong farm, archived, not
  /// found); the caller (the Sow Detail screen) handles that itself, same as
  /// every other one-off fetch in this app.
  Future<Sow> fetchDetail(String id) => api.farmVisibleSowById(id);

  void reset() {
    if (!_initialised &&
        _sows.isEmpty &&
        _status == CaretakerSowsLoadStatus.idle) {
      return;
    }
    _sows = const [];
    _initialised = false;
    _status = CaretakerSowsLoadStatus.idle;
    _error = null;
    notifyListeners();
  }
}

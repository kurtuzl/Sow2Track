import 'package:flutter/foundation.dart';

import '../core/errors.dart';
import '../models/boar.dart';
import '../models/breeding.dart';
import '../services/boar_api.dart';
import '../services/breeding_api.dart';

/// Load state of the boar list (`GET /api/boars`).
enum BoarLoadStatus { idle, loading, ready, error }

/// Owns the boar herd for the Sow & Boar Management screen — Figma
/// `pages/SowProfile.tsx` (Boars tab) and its in-page Boar Details view. All
/// data is real: `GET/POST/PATCH/DELETE /api/boars` via [BoarApi] and
/// `GET /api/breedings` via [BreedingApi] for the per-boar Breeding History and
/// attempt counts. Mirrors [SowController].
class BoarController extends ChangeNotifier {
  BoarController({required this.boarApi, required this.breedingApi});

  final BoarApi boarApi;
  final BreedingApi breedingApi;

  BoarLoadStatus _status = BoarLoadStatus.idle;
  BoarLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Boar> _boars = const [];
  List<Boar> get boars => _boars;

  List<Breeding> _breedings = const [];
  List<Breeding> get breedings => _breedings;

  // ---- list loading ----

  /// Fetches the boar herd and the breedings (for attempt counts / history).
  /// Pass [silent] for a background refresh so the list stays on screen.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = BoarLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([boarApi.list(), breedingApi.list()]);
      _boars = results[0] as List<Boar>;
      _breedings = results[1] as List<Breeding>;
      _initialised = true;
      _status = BoarLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = BoarLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops every cached boar / breeding record and load state. Called by the
  /// composition root whenever the authenticated Firebase account changes.
  void reset() {
    if (!_initialised &&
        _boars.isEmpty &&
        _breedings.isEmpty &&
        _status == BoarLoadStatus.idle) {
      return;
    }
    _boars = const [];
    _breedings = const [];
    _initialised = false;
    _status = BoarLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  // ---- derived views (mirror SowProfile.tsx, Boars tab) ----

  List<Boar> get activeBoars => _boars.where((b) => !b.archived).toList();
  List<Boar> get archivedBoars => _boars.where((b) => b.archived).toList();

  bool _matches(Boar boar, String query) {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return true;
    return [
      boar.boarNumber,
      boar.looks,
      boar.pen,
    ].any((v) => v.toLowerCase().contains(q));
  }

  List<Boar> filterActive(String query) =>
      activeBoars.where((b) => _matches(b, query)).toList();

  List<Boar> filterArchived(String query) =>
      archivedBoars.where((b) => _matches(b, query)).toList();

  Boar? boarById(String id) {
    for (final boar in _boars) {
      if (boar.id == id) return boar;
    }
    return null;
  }

  /// Total breeding attempts recorded against each boar, keyed by boar id.
  Map<String, int> get attemptCounts {
    final map = <String, int>{};
    for (final br in _breedings) {
      final attempts = br.breedingAttempts;
      if (attempts.isNotEmpty) {
        for (final a in attempts) {
          final boarId = a.boarId;
          if (boarId != null && boarId.isNotEmpty) {
            map[boarId] = (map[boarId] ?? 0) + 1;
          }
        }
      } else if (br.boarId.isNotEmpty) {
        map[br.boarId] = (map[br.boarId] ?? 0) + 1;
      }
    }
    return map;
  }

  int attemptCountFor(String boarId) => attemptCounts[boarId] ?? 0;

  int get totalBreedingAttempts =>
      attemptCounts.values.fold(0, (a, b) => a + b);

  /// Every breeding this boar was used in — directly or via a breeding attempt.
  /// Active first, then newest by breeding date (matches Figma `BoarDetails`).
  List<Breeding> breedingsForBoar(String boarId) {
    final list = _breedings
        .where((b) =>
            b.boarId == boarId ||
            b.breedingAttempts.any((a) => a.boarId == boarId))
        .toList()
      ..sort((a, b) {
        if (!a.completed && b.completed) return -1;
        if (a.completed && !b.completed) return 1;
        return b.breedingDate.compareTo(a.breedingDate);
      });
    return list;
  }

  /// Resolve a stored boarId to its human-readable number; fall back to the raw
  /// value for legacy free-text records.
  String labelFor(String? boarId) {
    if (boarId == null || boarId.isEmpty) return '';
    return boarById(boarId)?.boarNumber ?? boarId;
  }

  // ---- mutations: run the API call, then silently reload ----

  Future<Boar> createBoar({
    required String boarNumber,
    String? breed,
    String? weight,
    String? notes,
    String? registrationDate,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    final boar = await boarApi.create(
      boarNumber: boarNumber,
      idType: idType,
      looks: looks,
      pen: pen,
      breed: breed,
      weight: weight,
      notes: notes,
      registrationDate: registrationDate,
    );
    await load(silent: true);
    return boar;
  }

  Future<Boar> updateBoar(
    String id, {
    String? boarNumber,
    String? breed,
    String? weight,
    String? notes,
    String? registrationDate,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    final boar = await boarApi.update(
      id,
      boarNumber: boarNumber,
      idType: idType,
      looks: looks,
      pen: pen,
      breed: breed,
      weight: weight,
      notes: notes,
      registrationDate: registrationDate,
    );
    await load(silent: true);
    return boar;
  }

  Future<void> archiveBoar(String id) async {
    await boarApi.update(id, archived: true);
    await load(silent: true);
  }

  Future<void> restoreBoar(String id) async {
    await boarApi.update(id, archived: false);
    await load(silent: true);
  }

  Future<void> deleteBoar(String id) async {
    await boarApi.delete(id);
    await load(silent: true);
  }

  /// Used in breedings: those stay on the sows, with his number.
  Future<void> deleteBoarWithRecords(String id) async {
    await boarApi.deleteWithRecords(id);
    await load(silent: true);
  }
}

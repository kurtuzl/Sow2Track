import 'package:flutter/foundation.dart';

import '../core/date_utils.dart';
import '../core/errors.dart';
import '../models/breeding.dart';
import '../models/sow.dart';
import '../services/breeding_api.dart';
import '../services/sow_api.dart';

/// Load state of the sow list (`GET /api/sows`).
enum SowLoadStatus { idle, loading, ready, error }

/// Owns the herd for the Sow Management screens — Figma `pages/SowProfile.tsx`
/// (list) and `pages/SowDetails.tsx`. All data is real: `GET/POST/PATCH/DELETE
/// /api/sows` via [SowApi] and `GET /api/breedings` via [BreedingApi] for the
/// Reproductive History. Every mutation re-runs `GET /api/sows` so the UI always
/// reflects the server's canonical state, mirroring the web client.
class SowController extends ChangeNotifier {
  SowController({required this.sowApi, required this.breedingApi});

  final SowApi sowApi;
  final BreedingApi breedingApi;

  SowLoadStatus _status = SowLoadStatus.idle;
  SowLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Sow> _sows = const [];
  List<Sow> get sows => _sows;

  /// Cache of the most recent `GET /api/breedings` result — refreshed by
  /// [load] (every sow's breedings, for the herd list's own card stats) and
  /// again, more narrowly, whenever a Sow Details screen loads its
  /// Reproductive History via [loadSowBreedings].
  List<Breeding> _breedings = const [];
  List<Breeding> get breedings => _breedings;

  // ---- list loading ----

  /// Fetches the herd and every breeding (for each card's reproductive
  /// summary — total farrowings, previous gestation, last farrowing, live
  /// gestation progress). Pass [silent] for a background refresh (after a
  /// mutation or pull-to-refresh) so the list stays on screen instead of
  /// flashing the full-screen spinner.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = SowLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([sowApi.list(), breedingApi.list()]);
      _sows = results[0] as List<Sow>;
      _breedings = results[1] as List<Breeding>;
      _initialised = true;
      _status = SowLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = SowLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops every cached herd / breeding record and load state. Called by the
  /// composition root whenever the authenticated Firebase account changes (or
  /// signs out) so one account's data can never linger in memory for another.
  /// Screens re-fetch on their next mount because [initialised] is now false.
  void reset() {
    if (!_initialised &&
        _sows.isEmpty &&
        _breedings.isEmpty &&
        _status == SowLoadStatus.idle) {
      return;
    }
    _sows = const [];
    _breedings = const [];
    _initialised = false;
    _status = SowLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  // ---- derived views (mirror SowProfile.tsx) ----

  List<Sow> get activeSows => _sows.where((s) => !s.archived).toList();
  List<Sow> get archivedSows => _sows.where((s) => s.archived).toList();

  bool _matches(Sow sow, String query) {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return true;
    // Her ID (tag / notch number or name), how she looks, her pen.
    return [
      sow.tagId,
      sow.looks,
      sow.pen,
    ].any((v) => v.toLowerCase().contains(q));
  }

  List<Sow> filterActive(String query) =>
      activeSows.where((s) => _matches(s, query)).toList();

  List<Sow> filterArchived(String query) =>
      archivedSows.where((s) => _matches(s, query)).toList();

  /// Active sows currently carrying a confirmed pregnancy (backend keeps
  /// `sow.status` in sync via the breeding flow).
  int get inGestationCount =>
      activeSows.where((s) => s.status == Sow.statusInGestation).length;

  int get openCount =>
      activeSows.where((s) => s.status == Sow.statusOpen).length;

  Sow? sowById(String id) {
    for (final sow in _sows) {
      if (sow.id == id) return sow;
    }
    return null;
  }

  // ---- Reproductive History (Sow Details) ----

  /// Fresh `GET /api/breedings`, filtered to [sowId]. The Reproductive History
  /// list is displayed strictly by cycle number, highest first; the widget
  /// assigns the cycle numbers (via [Breeding.compareChronology]) and does the
  /// final ordering. Sorted here with the same key reversed so the list already
  /// arrives newest-cycle-first.
  Future<List<Breeding>> loadSowBreedings(String sowId) async {
    _breedings = await breedingApi.list();
    final list = _breedings.where((b) => b.sowId == sowId).toList()
      ..sort((a, b) => Breeding.compareChronology(b, a));
    return list;
  }

  /// Elapsed gestation days for [b], from the breeding date in Philippine time
  /// (same computation as `BreedingController`).
  int gestationDay(Breeding b) {
    final start = parseDate(b.breedingDate);
    if (start == null) return 0;
    final days = calendarDaysBetween(start, nowInManila());
    return days < 0 ? 0 : days;
  }

  int progressPercent(Breeding b) {
    if (b.gestationDays <= 0) return 0;
    final pct = (gestationDay(b) / b.gestationDays * 100).round();
    if (pct < 0) return 0;
    return pct > 100 ? 100 : pct;
  }

  // ---- mutations: run the API call, then silently reload the list ----

  Future<Sow> createSow({
    required String tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    final sow = await sowApi.create(
      tagId: tagId,
      idType: idType,
      looks: looks,
      pen: pen,
      breed: breed,
      weight: weight,
      notes: notes,
      previousGestationDays: previousGestationDays,
    );
    await load(silent: true);
    return sow;
  }

  Future<Sow> updateSow(
    String id, {
    String? tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    bool clearPreviousGestationDays = false,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    final sow = await sowApi.update(
      id,
      tagId: tagId,
      idType: idType,
      looks: looks,
      pen: pen,
      breed: breed,
      weight: weight,
      notes: notes,
      previousGestationDays: previousGestationDays,
      clearPreviousGestationDays: clearPreviousGestationDays,
    );
    await load(silent: true);
    return sow;
  }

  /// [reason]: why she's leaving (sold / culled / died / other); [leftOn]:
  /// the day she left; [why]: what happened (Died / Culled, optional).
  Future<void> archiveSow(
    String id, {
    String? reason,
    String? note,
    String? leftOn,
    String? why,
  }) async {
    await sowApi.update(
      id,
      archived: true,
      archiveReason: reason,
      archiveNote: note,
      leftOn: leftOn,
      archiveWhy: why,
    );
    await load(silent: true);
  }

  Future<void> restoreSow(String id) async {
    await sowApi.update(id, archived: false);
    await load(silent: true);
  }

  Future<void> deleteSow(String id) async {
    await sowApi.delete(id);
    await load(silent: true);
  }

  /// She and all her records (the Owner typed the code).
  Future<void> deleteSowWithRecords(String id) async {
    await sowApi.deleteWithRecords(id);
    await load(silent: true);
  }

  /// What deleting her with all her records would erase.
  Future<SowDeleteImpact> deleteImpact(String id) => sowApi.deleteImpact(id);

  /// Assigns [id] to [caretakerId], or clears the assignment when
  /// [caretakerId] is null. Mirrors `TaskController.assignTask`.
  Future<Sow> assignSow(String id, String? caretakerId) async {
    final sow = await sowApi.update(id, assignedTo: caretakerId);
    await load(silent: true);
    return sow;
  }
}

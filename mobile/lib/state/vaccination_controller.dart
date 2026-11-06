import 'package:flutter/foundation.dart';

import '../core/errors.dart';
import '../models/previous_plan.dart';
import '../models/vaccination_record.dart';
import '../services/vaccination_record_api.dart';

enum VaxLoadStatus { idle, loading, ready, error }

/// Owns the Owner's vaccination/medication/practice records for the Sow
/// Condition screen's "Vaccination, Medication, & Practice" tab — the same
/// `/api/vaccination-records` data the Web `VaccinationTab` uses. Sows and
/// breedings come from [HealthAssessmentController], which the Sow Condition
/// screen already loads. Every mutation patches the local list with the
/// server's returned record, mirroring Web's `upsertLocal`/`removeLocal`.
class VaccinationController extends ChangeNotifier {
  VaccinationController({required this.api});

  final VaccinationRecordApi api;

  VaxLoadStatus _status = VaxLoadStatus.idle;
  VaxLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<VaccinationRecord> _records = const [];
  List<VaccinationRecord> get records => _records;

  /// Id of the record whose Mark Done / Undo / Delete is in flight.
  String? _busyId;
  String? get busyId => _busyId;

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = VaxLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      _records = await api.list();
      _initialised = true;
      _status = VaxLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = VaxLoadStatus.error;
      }
    }
    notifyListeners();
  }

  // ---- "Use last cycle's plan" (Owner) ----

  List<PreviousPlan> _previousPlans = const [];
  bool _previousPlansRequested = false;
  bool get previousPlansRequested => _previousPlansRequested;

  /// What can be planned again on [breedingId] from her last cycle, or null.
  PreviousPlan? previousPlanFor(String breedingId) =>
      _previousPlans.where((p) => p.breedingId == breedingId).firstOrNull;

  /// Never fails — no offers on an error.
  Future<List<PreviousPlan>> loadPreviousPlans() async {
    _previousPlansRequested = true;
    try {
      _previousPlans = await api.previousPlans();
    } catch (_) {
      _previousPlans = const [];
    }
    notifyListeners();
    return _previousPlans;
  }

  /// Plans the ticked [items]; returns how many were planned.
  Future<int> applyPreviousPlan(String breedingId, List<PreviousPlanItem> items) async {
    final created = await api.applyPreviousPlan(breedingId, items);
    for (final r in created) {
      upsertLocal(r);
    }
    await loadPreviousPlans();
    return created.length;
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops every cached record — called on account or farm change.
  void reset() {
    if (!_initialised && _records.isEmpty && _status == VaxLoadStatus.idle) {
      return;
    }
    _records = const [];
    _previousPlans = const [];
    _previousPlansRequested = false;
    _initialised = false;
    _status = VaxLoadStatus.idle;
    _error = null;
    _busyId = null;
    notifyListeners();
  }

  void upsertLocal(VaccinationRecord record) {
    final exists = _records.any((r) => r.id == record.id);
    _records = exists
        ? [for (final r in _records) r.id == record.id ? record : r]
        : [record, ..._records];
    notifyListeners();
  }

  /// [pen]: "Transfer to Farrowing Pen" — the pen she is in now (optional).
  Future<void> complete(VaccinationRecord record, {String? pen}) =>
      _busy(record.id, () async => upsertLocal(await api.complete(record.id, pen: pen)));

  /// "Record as done" on an ended cycle, on the day it was actually done.
  Future<void> recordDone(VaccinationRecord record, String completedDate) =>
      _busy(record.id, () async => upsertLocal(await api.recordDone(record.id, completedDate)));

  Future<void> undo(VaccinationRecord record) =>
      _busy(record.id, () async => upsertLocal(await api.undo(record.id)));

  Future<void> delete(String id) => _busy(id, () async {
        await api.delete(id);
        _records = [for (final r in _records) if (r.id != id) r];
      });

  /// Runs [action] with [id] marked busy; rethrows so the caller can show
  /// its own error snack.
  Future<void> _busy(String id, Future<void> Function() action) async {
    _busyId = id;
    notifyListeners();
    try {
      await action();
    } finally {
      _busyId = null;
      notifyListeners();
    }
  }

  /// Creates every request in [creates] concurrently, keeping whichever
  /// succeed — mirrors Web's `Promise.allSettled` bulk "Apply All". Returns
  /// how many were created vs failed.
  Future<({int created, int failed})> createMany(
    List<Future<VaccinationRecord> Function()> creates,
  ) async {
    final results = await Future.wait([
      for (final create in creates)
        create().then<VaccinationRecord?>((r) => r).catchError((_) => null),
    ]);
    var created = 0;
    for (final r in results) {
      if (r != null) {
        upsertLocal(r);
        created++;
      }
    }
    return (created: created, failed: results.length - created);
  }
}

/// The Caretaker's own vaccination/medication/practice records for the
/// Caretaker Health page — the exact same controller behaviour as Owner's,
/// over [VaccinationRecordApi.mine] (sows assigned to the caller only). A
/// distinct type so both can live in the root MultiProvider; the Caretaker
/// Health screen re-provides it as a [VaccinationController] so Owner's
/// `VaccinationTab` and its sheets are reused unchanged.
class MyVaccinationController extends VaccinationController {
  MyVaccinationController({required super.api});
}

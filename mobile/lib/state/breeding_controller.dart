import 'package:flutter/foundation.dart';

import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/vaccination_timeline.dart' show SowLifecycle, noLiveLitter, sowLifecycleOf;
import '../models/breeding.dart';
import '../models/sow.dart';
import '../services/breeding_api.dart';
import '../services/sow_api.dart';

/// Loads breedings (+ sows for the "New Breeding" picker) and exposes the
/// derived views the Home / Sow-in-Gestation screen needs, mirroring the
/// Figma `Home.tsx`. All data is real (`GET /api/breedings`, `GET /api/sows`);
/// gestation day / days-remaining / progress are computed client-side from
/// Philippine time, exactly as the web client does.
class BreedingController extends ChangeNotifier {
  BreedingController({
    required this.sowApi,
    required this.breedingApi,
    this.onFarrowingSynced,
  });

  final SowApi sowApi;
  final BreedingApi breedingApi;

  /// Called after a farrowing is successfully recorded, so the caller can
  /// refresh any other cache (e.g. `SowController`'s own sow list) that holds
  /// sows independently of this controller and would otherwise keep a stale
  /// `previousGestationDays` — the backend recomputes it as part of recording
  /// the farrowing, but only this controller's own `_sows` picks that up via
  /// `load()` below.
  final Future<void> Function()? onFarrowingSynced;

  bool _loading = false;
  bool get loading => _loading;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Breeding> _breedings = const [];
  List<Sow> _sows = const [];
  List<Breeding> get breedings => _breedings;
  List<Sow> get sows => _sows;

  /// [silent]: a quiet re-read — no loading state, and a failure keeps what
  /// is on screen.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _loading = true;
      _error = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([breedingApi.list(), sowApi.list()]);
      _breedings = results[0] as List<Breeding>;
      _sows = results[1] as List<Sow>;
      _initialised = true;
      _error = null;
    } catch (error) {
      if (!(silent && _initialised)) _error = describeError(error);
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  /// Drops every cached breeding / sow record and load state. Called by the
  /// composition root whenever the authenticated Firebase account changes (or
  /// signs out) so one account's data can never linger in memory for another.
  void reset() {
    if (!_initialised && _breedings.isEmpty && _sows.isEmpty && !_loading) {
      return;
    }
    _breedings = const [];
    _sows = const [];
    _initialised = false;
    _loading = false;
    _error = null;
    notifyListeners();
  }

  // ---- derived views (mirror Home.tsx ordering) ----

  List<Breeding> get _sorted {
    final list = [..._breedings];
    list.sort((a, b) {
      if (a.completed && !b.completed) return 1;
      if (!a.completed && b.completed) return -1;
      final ea = parseDate(a.expectedFarrowingDate) ?? DateTime(2100);
      final eb = parseDate(b.expectedFarrowingDate) ?? DateTime(2100);
      return ea.compareTo(eb);
    });
    return list;
  }

  /// An archived sow (died, sold) isn't worked on: her breedings stay out of
  /// the lists (archiving ends a pregnancy she was in).
  List<Breeding> get activeBreedings {
    final archived = {
      for (final s in _sows)
        if (s.archived) s.id,
    };
    return _sorted
        .where((b) => !b.completed && !archived.contains(b.sowId))
        .toList();
  }

  /// Undefined pregnancyStatus is treated as confirmed (matches Home.tsx).
  List<Breeding> get confirmedBreedings => activeBreedings
      .where(
        (b) =>
            b.pregnancyStatus.isEmpty ||
            b.pregnancyStatus == Breeding.statusConfirmed,
      )
      .toList();

  List<Breeding> get pendingBreedings => activeBreedings
      .where(
        (b) =>
            b.pregnancyStatus == Breeding.statusPending ||
            b.pregnancyStatus == Breeding.statusUnsuccessful,
      )
      .toList();

  List<Breeding> get farrowedBreedings =>
      _sorted.where((b) => b.completed).toList();

  int gestationDay(Breeding b) {
    final start = parseDate(b.breedingDate);
    if (start == null) return 0;
    final days = calendarDaysBetween(start, nowInManila());
    return days < 0 ? 0 : days;
  }

  int daysRemaining(Breeding b) {
    final efd = parseDate(b.expectedFarrowingDate);
    if (efd == null) return 0;
    return calendarDaysBetween(nowInManila(), efd);
  }

  int progressPercent(Breeding b) {
    final pct = (gestationDay(b) / b.gestationDays * 100).round();
    if (pct < 0) return 0;
    return pct > 100 ? 100 : pct;
  }

  int get inGestationCount => confirmedBreedings.length;

  int get nearFarrowingCount => confirmedBreedings.where((b) {
    final d = daysRemaining(b);
    return d >= 0 && d <= 7;
  }).length;

  int get overdueCount =>
      confirmedBreedings.where((b) => daysRemaining(b) < 0).length;

  /// After Farrowing: farrowed, her litter not weaned yet (≤ 37 days) —
  /// until the weaning is recorded. Oldest litter (nearest weaning) first.
  /// Same as Web.
  List<({Breeding breeding, Sow sow})> get afterFarrowing {
    final today = todayString();
    final out = <({Breeding breeding, Sow sow})>[];
    for (final sow in _sows) {
      if (sow.archived) continue;
      final life = sowLifecycleOf([
        for (final b in _breedings)
          if (b.sowId == sow.id) b,
      ], today);
      final b = life.breeding;
      // No live piglets: nothing to wean — she's Open (Sows), not here.
      if (life.status == SowLifecycle.lactating &&
          b != null &&
          (b.farrowingDate ?? '').isNotEmpty &&
          !noLiveLitter(b)) {
        out.add((breeding: b, sow: sow));
      }
    }
    out.sort(
      (a, b) => a.breeding.farrowingDate!.compareTo(b.breeding.farrowingDate!),
    );
    return out;
  }

  /// Sows eligible for a new breeding record (not archived, no active breeding).
  List<Sow> get sowsWithoutActiveBreeding {
    final busy = _breedings
        .where((b) => !b.completed)
        .map((b) => b.sowId)
        .toSet();
    return _sows.where((s) => !s.archived && !busy.contains(s.id)).toList();
  }

  // ---- mutations: run the API call, then reload so the UI reflects the
  //      server's canonical state. Errors propagate to the caller. ----

  Future<void> _mutate(Future<void> Function() action) async {
    await action();
    await load();
  }

  Future<void> createBreeding({
    required String sowId,
    required String sowNumber,
    required String breed,
    required String breedingDate,
    required String boarId,
    int gestationDays = 114,
    String? notes,
  }) => _mutate(() async {
    await breedingApi.create(
      sowId: sowId,
      sowNumber: sowNumber,
      breed: breed,
      breedingDate: breedingDate,
      boarId: boarId,
      gestationDays: gestationDays,
      notes: notes,
    );
  });

  /// Returns what moved with it (care plans, heat check tasks, days).
  Future<({int plans, int heatTasks, int days})?> updateBreeding(
    String id, {
    String? breedingDate,
    int? gestationDays,
    String? boarId,
    String? notes,
  }) async {
    breedingApi.lastMoved = null;
    await _mutate(() async {
      await breedingApi.update(
        id,
        breedingDate: breedingDate,
        gestationDays: gestationDays,
        boarId: boarId,
        notes: notes,
      );
    });
    return breedingApi.lastMoved;
  }

  /// Her litter's weaning (Breed Sow's "Record weaning"): she can be bred.
  /// [onSaved] runs once the server has it; with [keepFor], the list still
  /// shows her that long (her card says "✓ Weaned") before she leaves it.
  Future<void> recordWeaning(
    String id,
    String weanedOn, {
    String reason = 'weaned',
    int? weanedCount,
    String? takenTo,
    String? takenSowId,
    String? why,
    String? note,
    String? backPen,
    VoidCallback? onSaved,
    Duration? keepFor,
  }) => _mutate(() async {
    await breedingApi.wean(
      id,
      weanedOn,
      reason: reason,
      weanedCount: weanedCount,
      takenTo: takenTo,
      takenSowId: takenSowId,
      why: why,
      note: note,
      backPen: backPen,
    );
    // Back in her pen: the sows show it.
    if (backPen != null) await onFarrowingSynced?.call();
    onSaved?.call();
    if (keepFor != null) await Future<void>.delayed(keepFor);
  });

  /// Remove her litter's end (a mistake): nursing again, Weaning plan back.
  Future<void> clearWeaning(String id) => _mutate(() async {
    await breedingApi.clearWean(id);
    // Her pen as before her litter ended.
    await onFarrowingSynced?.call();
  });

  Future<void> confirmPregnancy(String id) =>
      _mutate(() async => breedingApi.confirmPregnancy(id));

  Future<void> markUnsuccessful(String id, {String? reason}) =>
      _mutate(() async => breedingApi.markUnsuccessful(id, reason: reason));

  Future<void> undoUnsuccessful(String id) =>
      _mutate(() async => breedingApi.undoUnsuccessful(id));

  /// Undo "Confirm Pregnant" (back to Awaiting Check).
  Future<void> undoConfirm(String id) =>
      _mutate(() async => breedingApi.undoConfirm(id));

  /// Undo "Pregnancy lost" (pregnant again, plans back).
  Future<void> undoLost(String id) => _mutate(() async {
    await breedingApi.undoLost(id);
    await onFarrowingSynced?.call();
  });

  Future<void> markLost(
    String id, {
    required String lostDate,
    required String reason,
    String? note,
    String? backPen,
  }) => _mutate(() async {
    await breedingApi.markLost(
      id,
      lostDate: lostDate,
      reason: reason,
      note: note,
      backPen: backPen,
    );
    // Moved back to her pen: the sows show it.
    if (backPen != null) await onFarrowingSynced?.call();
  });

  Future<void> rebreed(
    String id, {
    required String breedingDate,
    String? boarId,
  }) => _mutate(
    () async =>
        breedingApi.rebreed(id, breedingDate: breedingDate, boarId: boarId),
  );

  Future<void> recordFarrowing(
    String id, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String? notes,
    List<String> completeVaccinationIds = const [],
    List<String> recordGivenNames = const [],
  }) async {
    await _mutate(() async {
      await breedingApi.recordFarrowing(
        id,
        farrowingDate: farrowingDate,
        totalBorn: totalBorn,
        bornAlive: bornAlive,
        stillborn: stillborn,
        mummified: mummified,
        notes: notes,
        completeVaccinationIds: completeVaccinationIds,
        recordGivenNames: recordGivenNames,
      );
    });
    await onFarrowingSynced?.call();
  }

  /// Corrects a recorded farrowing (e.g. a caretaker's mistake). Returns
  /// what moved with it.
  Future<({int plans, int heatTasks, int days})?> updateFarrowing(
    String id, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String notes = '',
  }) async {
    breedingApi.lastMoved = null;
    await _mutate(() async {
      await breedingApi.updateFarrowing(
        id,
        farrowingDate: farrowingDate,
        totalBorn: totalBorn,
        bornAlive: bornAlive,
        stillborn: stillborn,
        mummified: mummified,
        notes: notes,
      );
    });
    final moved = breedingApi.lastMoved;
    await onFarrowingSynced?.call();
    return moved;
  }

  /// Removes a farrowing recorded by mistake: she goes back to In Gestation
  /// (only her latest cycle — the server checks).
  /// Who records this pregnancy's farrowing (null = you, the Owner).
  Future<void> setFarrowingHandler(String id, String? caretakerId) =>
      _mutate(() => breedingApi.setFarrowingHandler(id, caretakerId));

  Future<void> removeFarrowing(
    String id, {
    String outcome = 'still-pregnant',
    String? lostDate,
  }) async {
    await _mutate(() async {
      await breedingApi.deleteFarrowingRecord(
        id,
        outcome: outcome,
        lostDate: lostDate,
      );
    });
    await onFarrowingSynced?.call();
  }

  /// Whether [b] is her latest cycle (not bred again since).
  bool isLatestCycle(Breeding b) => !breedings.any(
    (o) =>
        o.sowId == b.sowId &&
        o.id != b.id &&
        o.breedingDate.compareTo(b.breedingDate) > 0,
  );

  Future<void> deleteBreeding(String id) =>
      _mutate(() => breedingApi.delete(id));

  /// "Delete this cycle" with its farrowing, checks and care (code typed).
  Future<void> deleteCycleWithRecords(String id) =>
      _mutate(() => breedingApi.deleteWithRecords(id));
}

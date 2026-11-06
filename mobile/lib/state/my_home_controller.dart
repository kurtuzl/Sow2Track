import 'package:flutter/foundation.dart';

import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/vaccination_timeline.dart' show SowLifecycle, noLiveLitter, sowLifecycleOf;
import '../models/breeding.dart';
import '../models/health_assessment.dart';
import '../models/sow.dart';
import '../services/my_home_api.dart';

/// Load state of the Caretaker Home data (`GET /api/{sows,breedings,
/// health-assessments}/mine`).
enum MyHomeLoadStatus { idle, loading, ready, error }

/// Owns the signed-in Caretaker's own Home data — Figma `pages/Home.tsx`'s
/// caretaker branch. All three lists are already scoped server-side to this
/// caretaker's own assignment; nothing here re-filters by identity.
///
/// The day-math (gestation day / days remaining / progress) and the
/// assessed-today / latest-risk logic are deliberately re-implemented here
/// rather than shared with `BreedingController`/`HealthAssessmentController`
/// (approved: small duplication, no refactor of Owner-side code this phase).
/// The formulas themselves are identical to those controllers' — nothing new
/// is invented.
class MyHomeController extends ChangeNotifier {
  MyHomeController({required this.api});

  final MyHomeApi api;

  MyHomeLoadStatus _status = MyHomeLoadStatus.idle;
  MyHomeLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<Sow> _sows = const [];
  List<Breeding> _breedings = const [];
  List<HealthAssessment> _assessments = const [];

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = MyHomeLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([
        api.mySows(),
        api.myBreedings(),
        api.myHealthAssessments(),
      ]);
      _sows = results[0] as List<Sow>;
      _breedings = results[1] as List<Breeding>;
      _assessments = results[2] as List<HealthAssessment>;
      _initialised = true;
      _status = MyHomeLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = MyHomeLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  void reset() {
    if (!_initialised &&
        _sows.isEmpty &&
        _breedings.isEmpty &&
        _assessments.isEmpty &&
        _status == MyHomeLoadStatus.idle) {
      return;
    }
    _sows = const [];
    _breedings = const [];
    _assessments = const [];
    _initialised = false;
    _status = MyHomeLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  // ---- day math (same formulas as BreedingController) ----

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

  // ---- latest assessment / assessed-today (same logic as
  //      HealthAssessmentController's ConditionRow) ----

  static const Map<String, int> _riskRank = {'high': 3, 'medium': 2, 'low': 1};

  HealthAssessment? latestAssessment(String breedingId) {
    final forBreeding =
        _assessments.where((a) => a.breedingId == breedingId).toList()
          ..sort(HealthAssessment.newestFirst);
    return forBreeding.isEmpty ? null : forBreeding.first;
  }

  bool assessedToday(String breedingId) {
    final today = todayString();
    return _assessments
        .any((a) => a.breedingId == breedingId && a.assessmentDate == today);
  }

  // ---- derived views (mirror Home.tsx's caretaker branch) ----

  /// The raw, unfiltered breeding list (Phase 6 — Calendar's
  /// `buildCalendarEvents` wants every non-completed breeding, not just the
  /// confirmed subset `confirmedBreedings` shows on Home). Mirrors
  /// `BreedingController.breedings` exactly.
  List<Breeding> get breedings => _breedings;

  /// The caretaker's assigned sows (Phase 6 — Calendar's `buildCalendarEvents`
  /// wants the raw list, to resolve a task's sow tag, not just the by-id
  /// lookup `sowById` already offers). Same underlying `/api/sows/mine` data
  /// `MyTaskController` independently fetches for its own sow-chip use.
  List<Sow> get sows => _sows;

  Sow? sowById(String id) {
    for (final sow in _sows) {
      if (sow.id == id) return sow;
    }
    return null;
  }

  List<Breeding> get _activeBreedings =>
      _breedings.where((b) => !b.completed).toList();

  /// Confirmed, active gestations for the caretaker's assigned sows — the
  /// "My Assigned Sows" list. Sorted by latest risk (high first), then by
  /// expected farrowing date (soonest first), matching `Home.tsx`'s caretaker
  /// sort exactly.
  List<Breeding> get confirmedBreedings {
    final list = _activeBreedings
        .where((b) =>
            b.pregnancyStatus.isEmpty ||
            b.pregnancyStatus == Breeding.statusConfirmed)
        .toList();
    list.sort((a, b) {
      final ra = _riskRank[latestAssessment(a.id)?.riskLevel] ?? 0;
      final rb = _riskRank[latestAssessment(b.id)?.riskLevel] ?? 0;
      if (ra != rb) return rb - ra;
      final ea = parseDate(a.expectedFarrowingDate) ?? DateTime(2100);
      final eb = parseDate(b.expectedFarrowingDate) ?? DateTime(2100);
      return ea.compareTo(eb);
    });
    return list;
  }

  /// Their sows bred and waiting for the pregnancy check (breeding date
  /// reached), oldest first — Home's "Waiting for Pregnancy Check".
  List<Breeding> get waitingBreedings {
    final today = todayString();
    return _activeBreedings
        .where((b) => b.pregnancyStatus == Breeding.statusPending && b.breedingDate.compareTo(today) <= 0)
        .toList()
      ..sort((a, b) => a.breedingDate.compareTo(b.breedingDate));
  }

  int get assignedCount => confirmedBreedings.length;

  /// Needs Rebreeding: her breeding didn't take (view only — the Owner
  /// records the new breeding). Same as the Owner's.
  List<Breeding> get needsRebreedingBreedings => _activeBreedings
      .where((b) => b.pregnancyStatus == Breeding.statusUnsuccessful)
      .toList()
    ..sort((a, b) => a.breedingDate.compareTo(b.breedingDate));

  /// After Farrowing: farrowed, her litter not weaned yet — until the Owner
  /// records the weaning. Oldest litter first. Same as
  /// `BreedingController.afterFarrowing`.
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

  int get nearFarrowingCount => confirmedBreedings.where((b) {
        final d = daysRemaining(b);
        return d >= 0 && d <= 7;
      }).length;

  int get overdueCount =>
      confirmedBreedings.where((b) => daysRemaining(b) < 0).length;

  /// Today's Summary — high-risk count among all active (not completed)
  /// assigned breedings, matching `Home.tsx`'s `caretakerHighRisk` exactly
  /// (uses every active breeding, not just the confirmed ones shown below).
  int get highRiskCount => _activeBreedings
      .where((b) => latestAssessment(b.id)?.riskLevel == 'high')
      .length;

  /// Today's Summary — assigned sows with no assessment logged today.
  int get notYetAssessedCount =>
      _activeBreedings.where((b) => !assessedToday(b.id)).length;

  // ---- mutations ----

  /// Phase 7 — records a farrowing for one of the caretaker's own breedings
  /// (server-enforced: active caretaker + sow assigned to them — Requirement
  /// 18 removed the separate `farrowingAccess` flag). Reloads afterward so
  /// the completed breeding drops out of
  /// [confirmedBreedings]/[breedings] the same way every other mutation in
  /// this app reflects the server's canonical state. Does not touch any
  /// Owner controller — this is the Caretaker's own data flow end to end.
  Future<Breeding> recordFarrowing(
    String breedingId, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String? notes,
    List<String> completeVaccinationIds = const [],
    List<String> recordGivenNames = const [],
  }) async {
    final updated = await api.recordFarrowing(
      breedingId,
      farrowingDate: farrowingDate,
      totalBorn: totalBorn,
      bornAlive: bornAlive,
      stillborn: stillborn,
      mummified: mummified,
      notes: notes,
      completeVaccinationIds: completeVaccinationIds,
      recordGivenNames: recordGivenNames,
    );
    await load(silent: true);
    return updated;
  }

  /// How her litter ended — the caretaker records it, the Owner is told.
  Future<void> recordWeaning(
    String breedingId, {
    required String weanedOn,
    required String reason,
    int? weanedCount,
    String? takenTo,
    String? takenSowId,
    String? why,
    String? note,
    String? backPen,
    VoidCallback? onSaved,
    Duration? keepFor,
  }) async {
    await api.recordWeaning(
      breedingId,
      weanedOn: weanedOn,
      reason: reason,
      weanedCount: weanedCount,
      takenTo: takenTo,
      takenSowId: takenSowId,
      why: why,
      note: note,
      backPen: backPen,
    );
    // Her card says "✓ Weaned" for a moment before she leaves the list.
    onSaved?.call();
    if (keepFor != null) await Future<void>.delayed(keepFor);
    await load(silent: true);
  }

  /// Undo their own farrowing (5 minutes): back in gestation.
  Future<void> undoFarrowing(String breedingId) async {
    await api.undoMyFarrowing(breedingId);
    await load(silent: true);
  }

  /// Undo their own litter end (5 minutes): nursing again.
  Future<void> undoWeaning(String breedingId) async {
    await api.undoMyWeaning(breedingId);
    await load(silent: true);
  }
}

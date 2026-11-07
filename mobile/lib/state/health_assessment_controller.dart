import '../core/sow_order.dart' show compareTags;
import 'package:flutter/foundation.dart';

import '../core/assessment_rules.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/vaccination_timeline.dart';
import '../models/breeding.dart';
import '../models/health_assessment.dart';
import '../models/sow.dart';
import '../services/breeding_api.dart';
import '../services/health_assessment_api.dart';
import '../services/sow_api.dart';

/// Load state of the Sow Condition data.
enum ConditionLoadStatus { idle, loading, ready, error }

/// One row on the Sow Condition screen: an active (confirmed, not completed)
/// gestation with its latest assessment, mirroring the Web `SowConditionPage`
/// `sowData` shape.
class ConditionRow {
  const ConditionRow({
    required this.breeding,
    required this.sow,
    required this.latest,
    required this.assessedToday,
    required this.assessmentCount,
    this.cycleChecks = const [],
    this.stage = SowLifecycle.gestation,
    this.assessStage = 'gestation',
    this.lactation,
  });

  /// Which Health tab she's on: In Gestation, After Farrowing, or
  /// [SowLifecycle.none] for Open & waiting (Open, or bred and waiting for
  /// her pregnancy check).
  final SowLifecycle stage;

  /// Her stage for the assessment: gestation | lactating | bred | open.
  final String assessStage;

  /// After Farrowing: her day of lactation and weaning date.
  final ({int day, int total, String weaningDate})? lactation;

  /// Her current cycle (In Gestation / Bred / After Farrowing), or her last
  /// one when Open — null for a never-bred sow.
  final Breeding? breeding;
  final Sow? sow;

  String get sowId => sow?.id ?? breeding?.sowId ?? '';
  String get sowNumber => sow?.tagId ?? breeding?.sowNumber ?? '';
  final HealthAssessment? latest;
  final bool assessedToday;
  final int assessmentCount;

  /// Every check this cycle, oldest first — the dots on her card.
  final List<HealthAssessment> cycleChecks;
}

/// Owns the Sow Condition / Health Assessment data — Figma Make
/// `pages/SowCondition.tsx`. All data is real and shared with the Web app:
/// `GET /api/health-assessments`, `GET /api/breedings`, `GET /api/sows` (all
/// Owner-only). Every mutation re-runs the three loads so the UI always
/// reflects the backend's canonical state.
///
/// Health assessments are grouped by [HealthAssessment.breedingId] — the
/// gestation cycle — never merged across a sow's cycles.
class HealthAssessmentController extends ChangeNotifier {
  HealthAssessmentController({
    required this.assessmentApi,
    required this.breedingApi,
    required this.sowApi,
  });

  final HealthAssessmentApi assessmentApi;
  final BreedingApi breedingApi;
  final SowApi sowApi;

  ConditionLoadStatus _status = ConditionLoadStatus.idle;
  ConditionLoadStatus get status => _status;

  bool _initialised = false;
  bool get initialised => _initialised;

  String? _error;
  String? get error => _error;

  List<HealthAssessment> _assessments = const [];
  List<Breeding> _breedings = const [];
  List<Sow> _sows = const [];

  List<HealthAssessment> get assessments => _assessments;
  List<Breeding> get breedings => _breedings;
  List<Sow> get sows => _sows;

  // ---- list loading ----

  /// Fetches assessments + breedings + sows. Pass [silent] for a background
  /// refresh (after a mutation or pull-to-refresh) so the list stays on screen.
  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _status = ConditionLoadStatus.loading;
      _error = null;
      notifyListeners();
    }
    try {
      final results = await Future.wait([
        assessmentApi.list(),
        breedingApi.list(),
        sowApi.list(),
      ]);
      _assessments = results[0] as List<HealthAssessment>;
      _breedings = results[1] as List<Breeding>;
      _sows = results[2] as List<Sow>;
      _initialised = true;
      _status = ConditionLoadStatus.ready;
      _error = null;
    } catch (error) {
      // A quiet re-read (pull down, coming back, the minute refresh) keeps
      // what is on screen when it fails.
      if (!(silent && _initialised)) {
        _error = describeError(error);
        _status = ConditionLoadStatus.error;
      }
    }
    notifyListeners();
  }

  Future<void> ensureLoaded() async {
    if (_initialised) return;
    await load();
  }

  /// Drops every cached record and load state. Called by the composition root
  /// whenever the authenticated Firebase account changes (or signs out) so one
  /// account's data can never linger in memory for another.
  void reset() {
    if (!_initialised &&
        _assessments.isEmpty &&
        _breedings.isEmpty &&
        _sows.isEmpty &&
        _status == ConditionLoadStatus.idle) {
      return;
    }
    _assessments = const [];
    _breedings = const [];
    _sows = const [];
    _initialised = false;
    _status = ConditionLoadStatus.idle;
    _error = null;
    notifyListeners();
  }

  // ---- lookups ----

  Sow? sowById(String? id) {
    if (id == null) return null;
    for (final sow in _sows) {
      if (sow.id == id) return sow;
    }
    return null;
  }

  Breeding? breedingById(String id) {
    for (final b in _breedings) {
      if (b.id == id) return b;
    }
    return null;
  }

  /// Every assessment for one gestation cycle, newest first. This is the
  /// per-cycle view the Reproductive History uses — it never mixes another
  /// cycle's assessments in, and keeps working after the breeding is completed.
  List<HealthAssessment> assessmentsForBreeding(String breedingId) {
    final rows =
        _assessments.where((a) => a.breedingId == breedingId).toList();
    rows.sort(HealthAssessment.newestFirst);
    return rows;
  }

  /// Condition History's list before the full history loads: one cycle's
  /// assessments, or (no cycle, [breedingId] '') a never-bred sow's.
  List<HealthAssessment> historyRowsFor(String breedingId, String sowId) => breedingId.isNotEmpty
      ? assessmentsForBreeding(breedingId)
      : [for (final a in assessmentsForSow(sowId)) if (a.breedingId.isEmpty) a];

  /// Every assessment for one sow (across all her cycles), newest first — the
  /// Condition History sheet's list.
  List<HealthAssessment> assessmentsForSow(String sowId) {
    final rows = _assessments.where((a) => a.sowId == sowId).toList();
    rows.sort(HealthAssessment.newestFirst);
    return rows;
  }

  // ---- derived views (mirror Web SowConditionPage) ----


  static const Map<String, int> _riskRank = {'high': 0, 'medium': 1, 'low': 2};

  ConditionRow _rowFor(Sow sow, String today) {
    final st = assessmentStageOf([for (final b in _breedings) if (b.sowId == sow.id) b], today);
    final breeding = st.breeding;
    // Her latest assessment, whatever the stage it was made in.
    final forSow = assessmentsForSow(sow.id);
    return ConditionRow(
      stage: switch (st.stage) {
        'gestation' => SowLifecycle.gestation,
        'lactating' => SowLifecycle.lactating,
        _ => SowLifecycle.none,
      },
      assessStage: st.stage,
      lactation: st.stage == 'lactating' && breeding != null ? lactationOf([breeding], today) : null,
      breeding: breeding,
      sow: sow,
      latest: forSow.isEmpty ? null : forSow.first,
      assessedToday: forSow.any((a) => a.assessmentDate == today),
      assessmentCount: forSow.length,
      cycleChecks: [
        for (final a in forSow.reversed)
          if (breeding != null ? a.breedingId == breeding.id : a.breedingId.isEmpty) a,
      ],
    );
  }


  /// Every active sow, at every stage — In Gestation, After Farrowing, and
  /// Open & waiting — with her stage and the cycle a new assessment belongs
  /// to (same rule as the server).
  List<ConditionRow> get rows {
    final today = todayString();
    final list = [
      for (final sow in _sows)
        if (!sow.archived) _rowFor(sow, today),
    ];

    list.sort((a, b) {
      final ra = a.latest == null ? 3 : (_riskRank[a.latest!.riskLevel] ?? 3);
      final rb = b.latest == null ? 3 : (_riskRank[b.latest!.riskLevel] ?? 3);
      // Attention → Monitoring → Normal → Not assessed; then by tag.
      return ra != rb ? ra.compareTo(rb) : compareTags(a.sowNumber, b.sowNumber);
    });
    return list;
  }

  /// Latest-assessment risk-band tallies across the visible rows.
  ({int low, int medium, int high, int none}) get counts => countsFor(null);

  /// The same tallies for one stage's rows (null = every row).
  ({int low, int medium, int high, int none}) countsFor(SowLifecycle? stage) {
    var low = 0, medium = 0, high = 0, none = 0;
    for (final row in rows) {
      if (stage != null && row.stage != stage) continue;
      switch (row.latest?.riskLevel) {
        case 'low':
          low++;
        case 'medium':
          medium++;
        case 'high':
          high++;
        default:
          none++;
      }
    }
    return (low: low, medium: medium, high: high, none: none);
  }

  // ---- client-side gestation maths (Philippine time), same as
  //      BreedingController / SowController ----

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

  // ---- mutations: call the API, then silently reload so the UI reflects the
  //      server's canonical state. Errors propagate to the caller. ----

  Future<HealthAssessment> createAssessment({
    required String breedingId,
    required String appetite,
    required String activityLevel,
    required String movement,
    required String physicalCondition,
    required String behavior,
    required String otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
    String? taskId,
  }) async {
    final trimmed = (notes ?? '').trim();
    final trimmedAction = (actionTaken ?? '').trim();
    final saved = await assessmentApi.create(
      breedingId: breedingId,
      appetite: appetite,
      activityLevel: activityLevel,
      movement: movement,
      physicalCondition: physicalCondition,
      behavior: behavior,
      otherSigns: otherSigns,
      notes: trimmed.isEmpty ? null : trimmed,
      photos: (photos != null && photos.isNotEmpty) ? photos : null,
      actionTaken: trimmedAction.isEmpty ? null : trimmedAction,
      taskId: taskId,
    );
    await load(silent: true);
    return saved;
  }

  /// Health Assessment v2 — any active sow, at any stage.
  Future<HealthAssessment> createAssessmentV2({
    required String sowId,
    required Map<String, dynamic> answers,
    String? notes,
    List<String>? photos,
    String? taskId,
  }) async {
    final trimmed = (notes ?? '').trim();
    final saved = await assessmentApi.createV2(
      sowId: sowId,
      answers: answers,
      notes: trimmed.isEmpty ? null : trimmed,
      photos: (photos != null && photos.isNotEmpty) ? photos : null,
      taskId: taskId,
    );
    await load(silent: true);
    return saved;
  }

  /// Edits a v2 assessment's answers (Condition History).
  Future<HealthAssessment> updateAssessmentV2(String id, Map<String, dynamic> answers, {String? notes}) async {
    final saved = await assessmentApi.updateV2(id, answers, notes: notes?.trim());
    await load(silent: true);
    return saved;
  }

  /// Updates the checklist answers/notes, or just [actionTaken] alone (used by
  /// the always-editable Action Taken block in the History and View screens —
  /// pass only [actionTaken] and leave the checklist fields unset).
  Future<HealthAssessment> updateAssessment(
    String id, {
    String? appetite,
    String? activityLevel,
    String? movement,
    String? physicalCondition,
    String? behavior,
    String? otherSigns,
    String? notes,
    String? actionTaken,
  }) async {
    final saved = await assessmentApi.update(
      id,
      appetite: appetite,
      activityLevel: activityLevel,
      movement: movement,
      physicalCondition: physicalCondition,
      behavior: behavior,
      otherSigns: otherSigns,
      notes: notes?.trim(),
      actionTaken: actionTaken?.trim(),
    );
    await load(silent: true);
    return saved;
  }

  Future<void> deleteAssessment(String id) async {
    await assessmentApi.delete(id);
    await load(silent: true);
  }
}

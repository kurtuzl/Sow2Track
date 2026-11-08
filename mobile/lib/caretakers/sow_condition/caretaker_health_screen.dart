import '../../core/pens.dart';
import '../../shared/widgets/pen_controls.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../models/task.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/vaccination_tab.dart';
import '../../sow_condition/widgets/health_page_header.dart';
import '../../sow_condition/widgets/health_search.dart';
import '../../sow_condition/widgets/health_stage_filter.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_sow_condition_controller.dart';
import '../../state/my_task_controller.dart';
import '../../state/vaccination_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../widgets/not_joined_farm_view.dart';
import 'sheets/caretaker_assessment_history_sheet.dart';
import 'sheets/caretaker_assessment_view_sheet.dart';
import 'sheets/caretaker_health_assessment_sheet.dart';
import 'widgets/caretaker_condition_sow_card.dart';
import '../../shared/widgets/highlight_frame.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/view_all_sows_button.dart';
import '../../shared/widgets/already_checked_dialog.dart';
import '../../core/date_utils.dart';
import '../../state/auth_controller.dart';
import '../../shared/widgets/short_list.dart';
import '../../sow_condition/widgets/health_short_row.dart';

/// Caretaker Health — the same page as Owner's Health (`SowConditionScreen`):
/// the same [HealthPageHeader] (title, two tabs, risk stat cards + chips),
/// the same sow cards / assessment sheets, and Owner's own [VaccinationTab]
/// reused as-is. Wrapped in the Caretaker app shell (`CaretakerAppBar` +
/// `CaretakerDrawer`) instead of Owner's `AppScaffold`.
///
/// Data is ONLY the caretaker's own assigned sows, scoped server-side on
/// every call (Sow Assignment is the single access rule — see
/// `backend/src/utils/caretakerAccess.js`):
///   - Health Risk Assessment: [MySowConditionController]
///     (`/api/health-assessments/mine`, `/api/breedings/mine`,
///     `/api/sows/mine`);
///   - Vaccination & Medication: [MyVaccinationController]
///     (`/api/vaccination-records/mine`), re-provided below as a
///     [VaccinationController] so Owner's tab and its sheets drive it.
class CaretakerHealthScreen extends StatefulWidget {
  const CaretakerHealthScreen({
    super.key,
    this.focusSowId,
    this.task,
    this.viewAssessmentId,
    this.vaxSowId,
    this.care = false,
  });

  /// Vaccination & Care (its own menu item): the vaccination, medication &
  /// practice planner instead of Health Risk Assessment.
  final bool care;

  /// Opens on Health Risk Assessment showing only this sow's card, with
  /// "View All Sows" to clear the focus.
  final String? focusSowId;

  /// Set when opened from a Health Assessment task (Tasks → circle / "Open
  /// Assessment"): focuses the task's sow, shows a small task banner, and
  /// opens the existing Health Risk Assessment for that sow. Submitting it
  /// completes the task (server-side, same transaction) — no separate tick.
  final Task? task;

  /// Set from a health notification (Owner created/updated an assessment,
  /// Sow Attention): that assessment opens in the existing view sheet once
  /// the data has loaded, or a message if it's no longer available.
  final String? viewAssessmentId;

  /// Set from Sow Details' care card: opens on the Vaccination tab for this
  /// sow.
  final String? vaxSowId;

  @override
  State<CaretakerHealthScreen> createState() => _CaretakerHealthScreenState();
}

class _CaretakerHealthScreenState extends State<CaretakerHealthScreen> {
  HealthRiskFilter _filter = HealthRiskFilter.all;
  // In Gestation · After Farrowing — one stage at a time.
  // null = All (all their sows) — first.
  HealthStageTab? _stage;
  // The Pen filter (farms that record pens), remembered on this device —
  // same as the Owner's Health page.
  String _pen = '';

  /// Group by pen — the same switch (and setting) as Sow & Boar.
  bool _grouped = true;

  /// The search (tag / name / pen, or a sign of her last check) and
  /// "Health issues" (only Attention + Monitoring). Same as Web.
  final _search = TextEditingController();
  String _query = '';
  bool _issuesOnly = false;
  String get _q => _focusSowId != null ? '' : _query.trim().toLowerCase();
  bool _searchMatches(MyConditionRow row) =>
      (!_issuesOnly || hasHealthIssue(row.latest)) &&
      (_q.isEmpty ||
          [row.sowNumber, row.sow?.looks ?? '', row.sow?.pen ?? ''].any((v) => v.toLowerCase().contains(_q)) ||
          signsMatch(context, row.latest, _q));
  HealthTab get _tab =>
      widget.care ? HealthTab.vaccination : HealthTab.assessment;
  late String? _focusSowId = widget.focusSowId ?? widget.task?.sowId;

  /// After "View all sows": the sow you were on, outlined.
  String? _highlightSowId;
  bool _autoOpened = false;

  /// The task this screen was opened for, while it still needs completing.
  Task? get _pendingTask {
    final task = widget.task;
    return task != null && task.isHealthAssessment && !task.completed
        ? task
        : null;
  }

  /// Short list: one row per sow, tap one for her card. Same as Web.
  final _short = ShortListModel('health');

  void _shortChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _short.removeListener(_shortChanged);
    _short.dispose();
    _search.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _short.addListener(_shortChanged);
    _short.load();
    loadPenFilter('health').then((v) => mounted ? setState(() => _pen = v) : null);
    loadGroupByPen().then((on) => mounted ? setState(() => _grouped = on) : null);
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      // A not-yet-active caretaker has no farm to load data for — this would
      // just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status ==
          CaretakerStatus.active;
      if (!isActive) return;
      // The caretaker's own tasks — each sow card shows its pending Health
      // Assessment task, however Health was opened.
      final tasks = context.read<MyTaskController?>();
      if (tasks != null && !tasks.initialised) tasks.load();
      final c = context.read<MySowConditionController>();
      if (_pendingTask != null) {
        // Fresh gestation data for the task's sow, then open its assessment.
        await c.load(silent: c.initialised);
        if (mounted) _autoOpenTaskAssessment();
      } else if (widget.viewAssessmentId != null) {
        // Fresh data, so the assessment the notification is about is included.
        await c.load(silent: c.initialised);
        if (mounted) _openNotificationAssessment(c);
      } else if (!c.initialised) {
        c.load();
      }
    });
  }

  void _openNotificationAssessment(MySowConditionController c) {
    final id = widget.viewAssessmentId;
    if (id == null || !c.initialised) return;
    for (final a in c.assessments) {
      if (a.id == id) {
        final row = c.rows.where((r) => r.sowId == a.sowId).firstOrNull;
        openCaretakerAssessmentViewSheet(
          context,
          a,
          onViewHistory: row == null ? null : () => _openHistory(row),
        );
        return;
      }
    }
    showSnack(
      context,
      context.tRead('assessmentNoLongerAvailable'),
      isError: true,
    );
  }

  /// Opens the EXISTING Health Risk Assessment for the task's sow — once.
  void _autoOpenTaskAssessment() {
    final task = _pendingTask;
    if (task == null || _autoOpened) return;
    _autoOpened = true;
    final c = context.read<MySowConditionController>();
    for (final row in c.rows) {
      if (row.sowId == task.sowId) {
        _openAssess(row);
        return;
      }
    }
    final tag = c.sowById(task.sowId)?.tagId ?? '';
    showSnack(
      context,
      context.tRead('healthTaskSowNotAssessable', {'sow': tag}),
      isError: true,
    );
  }

  void _openHistory(MyConditionRow row) => openCaretakerAssessmentHistorySheet(
    context,
    breedingId: row.breeding?.id ?? '',
    sowId: row.sowId,
    sowNumber: row.sowNumber,
    cycleNumber: _cycleNumberOf(row),
  );

  /// Her cycle's number (Cycle #1 = her first) — same as Reproductive History.
  int? _cycleNumberOf(MyConditionRow row) {
    final b = row.breeding;
    if (b == null) return null;
    final list = [
      for (final x in context.read<MySowConditionController>().breedings)
        if (x.sowId == row.sowId) x,
    ]..sort(Breeding.compareChronology);
    final i = list.indexWhere((x) => x.id == b.id);
    return i < 0 ? null : i + 1;
  }

  /// The pending Health Assessment task for [row]'s sow, if any: the task
  /// this screen was opened for, else the caretaker's own earliest-due
  /// pending one from their task list. Assessing the sow completes it.
  Task? _taskFor(MyConditionRow row, List<Task> tasks, String? caretakerId) {
    final sowId = row.sowId;
    final opened = _pendingTask;
    if (opened != null && opened.sowId == sowId) return opened;
    final pending =
        [
          for (final t in tasks)
            if (t.isHealthAssessment &&
                !t.completed &&
                t.sowId == sowId &&
                (t.assignedTo == null || t.assignedTo == caretakerId))
              t,
        ]..sort(
          (a, b) => '${a.dueDate} ${a.dueTime}'.compareTo(
            '${b.dueDate} ${b.dueTime}',
          ),
        );
    return pending.isEmpty ? null : pending.first;
  }

  Future<void> _openAssess(MyConditionRow row, {Task? task}) async {
    final sow = row.sow;
    if (sow == null) return;
    final forTask =
        task ?? (_pendingTask != null && _pendingTask!.sowId == row.sowId ? _pendingTask : null);
    // Someone already checked her today: ask before a second one (not when
    // a task asks for this check — then a new one is wanted).
    final latest = row.latest;
    if (forTask == null && latest != null && latest.assessmentDate == todayString()) {
      final uid = context.read<AuthController?>()?.uid;
      final ok = await confirmAlreadyCheckedToday(
        context,
        sow: sow.tagId,
        byName: latest.submittedByName,
        byMe: uid != null && latest.submittedBy == uid,
        heat: false,
      );
      if (!ok || !mounted) return;
    }
    openCaretakerHealthAssessmentSheet(
      context,
      sow: sow,
      stage: row.assessStage,
      breeding: row.breeding,
      previousAssessment: row.latest,
      onViewHistory: () => _openHistory(row),
      // Assessing the task's own sow completes the task.
      task: forTask,
    );
  }

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    if (record?.status != CaretakerStatus.active) {
      return Scaffold(
        backgroundColor: AppColors.neutral50,
        appBar: const CaretakerAppBar(),
        drawer: CaretakerDrawer(
          current: widget.care
              ? CaretakerDestination.care
              : CaretakerDestination.health,
        ),
        body: NotJoinedFarmView(caretakerId: record?.id),
      );
    }

    // Owner's VaccinationTab (and its sheets) read a VaccinationController —
    // here, the caretaker's own `/mine`-scoped one.
    return ChangeNotifierProvider<VaccinationController>.value(
      value: context.read<MyVaccinationController>(),
      child: Builder(builder: _buildActive),
    );
  }

  Widget _buildActive(BuildContext context) {
    final c = context.watch<MySowConditionController>();
    final onVaccination = _tab == HealthTab.vaccination;
    final canPlanCare =
        context.watch<MyCaretakerController>().record?.canManageCare ?? false;
    final noAssignedSows = c.initialised && !c.sows.any((s) => !s.archived);

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: CaretakerAppBar(showBack: widget.task != null),
      drawer: CaretakerDrawer(
        current: widget.care
            ? CaretakerDestination.care
            : CaretakerDestination.health,
      ),
      body: RefreshIndicator(
        onRefresh: () => onVaccination
            ? Future.wait([
                c.load(silent: true),
                context.read<VaccinationController>().load(silent: true),
              ])
            : c.load(silent: true),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.zero,
          children: [
            HealthPageHeader(
              forCaretaker: true,
              tab: _tab,
              counts: healthCounts(
                c.rows
                    .where((r) => _focusSowId != null || _stage == null || healthTabOf(r.stage, r.assessStage) == _stage)
                    .map((r) => r.latest?.riskLevel),
              ),
              filter: _filter,
              showAssessmentControls: !noAssignedSows && _focusSowId == null,
              onStatTap: (level) => setState(() {
                _filter = _filter == level ? HealthRiskFilter.all : level;
              }),
              // All · In Gestation · After Farrowing · Not in Gestation,
              // each with its red / amber counts — above the count cards.
              stageFilter: _focusSowId == null
                  ? HealthStageFilter(
                      stage: _stage,
                      counts: {
                        for (final s in HealthStageTab.values)
                          s: c.rows.where((r) => healthTabOf(r.stage, r.assessStage) == s).length,
                      },
                      risk: {
                        for (final s in HealthStageTab.values)
                          s: (
                            high: c.rows
                                .where((r) => healthTabOf(r.stage, r.assessStage) == s && r.latest?.riskLevel == 'high')
                                .length,
                            medium: c.rows
                                .where((r) => healthTabOf(r.stage, r.assessStage) == s && r.latest?.riskLevel == 'medium')
                                .length,
                          ),
                      },
                      onChanged: (s) => setState(() => _stage = s),
                    )
                  : null,
            ),
            // The search + "Health issues" — its own place, so typing never
            // loses the box.
            if (!noAssignedSows && !onVaccination && _focusSowId == null && c.initialised)
              Builder(builder: (context) {
                final pens = farmPens(c.sows.where((s) => !s.archived).map((s) => s.pen));
                bool inView(MyConditionRow r) =>
                    (_stage == null || healthTabOf(r.stage, r.assessStage) == _stage) &&
                    (pens.isEmpty || inPen(r.sow?.pen, _pen));
                bool shown(MyConditionRow r) =>
                    inView(r) && matchesHealthRiskFilter(_filter, r.latest?.riskLevel) && _searchMatches(r);
                return Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SearchWithHealthChip(
                        field: HealthSearchField(
                          controller: _search,
                          onChanged: (v) => setState(() => _query = v),
                        ),
                        chip: HealthIssuesChip(
                          on: _issuesOnly,
                          count: c.rows.where((r) => inView(r) && hasHealthIssue(r.latest)).length,
                          onChanged: (on) => setState(() => _issuesOnly = on),
                        ),
                      ),
                      HealthSearchLine(
                        found: c.rows.where((r) => shown(r) && signsMatch(context, r.latest, _q)).length,
                        shown: c.rows.where(shown).length,
                        query: _query.trim(),
                      ),
                    ],
                  ),
                );
              }),
            // What they can do here, in one line (health: any time; care:
            // the owner plans unless Care Planning is on).
            if (!noAssignedSows)
              _RulesNote(
                key: Key(onVaccination ? 'careRulesNote' : 'healthRulesNote'),
                text: context.t(
                  onVaccination
                      ? (canPlanCare ? 'careRulesOn' : 'careRulesOff')
                      : 'caretakerHealthHint',
                ),
              ),
            if (noAssignedSows)
              const HealthEmptyState(
                icon: Lucide.piggyBank,
                titleKey: 'noSowsAssignedTitle',
                messageKey: 'noSowsAssignedDesc',
              )
            else if (onVaccination)
              _vaccinationBody(c)
            else
              HealthSearchScope(query: _q, child: _assessmentBody(c)),
          ],
        ),
      ),
    );
  }

  /// Vaccination tab — needs the same (assigned) sows/breedings this screen
  /// already loads, so it waits on (and reuses) that load, like Owner's.
  Widget _vaccinationBody(MySowConditionController c) {
    if (!c.initialised && c.status == MyConditionLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(16),
        child: HealthErrorBox(
          message: c.error ?? context.t('couldNotLoadHealthAssessmentData'),
          onRetry: c.load,
        ),
      );
    }
    if (!c.initialised) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    return VaccinationTab(
      sows: c.sows,
      breedings: c.breedings,
      initialSowId: widget.vaxSowId,
      // Her weaning changed her breedings: reload them.
      onWeaned: () => c.load(silent: true),
    );
  }

  Widget _assessmentBody(MySowConditionController c) {
    if (!c.initialised && c.status == MyConditionLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == MyConditionLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(16),
        child: HealthErrorBox(
          message: c.error ?? context.t('couldNotLoadHealthAssessmentData'),
          onRetry: c.load,
        ),
      );
    }

    final focus = _focusSowId;
    final pens = farmPens(c.sows.where((s) => !s.archived).map((s) => s.pen));
    // Awaiting Check and Open have their own tabs: no groups inside a tab.
    final matching = [
      for (final row in c.rows)
        if (focus != null
            ? row.sowId == focus
            : (_stage == null || healthTabOf(row.stage, row.assessStage) == _stage) &&
                  matchesHealthRiskFilter(_filter, row.latest?.riskLevel) &&
                  (pens.isEmpty || inPen(row.sow?.pen, _pen)) &&
                  _searchMatches(row))
          row,
    ];
    final farmHasPens = farmPens(c.sows.where((s) => !s.archived).map((s) => s.pen)).isNotEmpty;
    final penGrouped = _grouped && farmHasPens && focus == null;
    String penOfRow(MyConditionRow r) => r.sow?.pen ?? '';
    // Grouped: pens A–Z ("No pen" last), each still problems first.
    final rows = penGrouped
        ? [for (final g in groupByPen(matching, penOfRow)) ...g.items]
        : matching;
    int penCount(String pen) => rows.where((r) => penKey(penOfRow(r)) == penKey(pen)).length;
    // One sow shown (from a task): always her full card.
    final shortOn = _short.on && focus == null;
    final task = _pendingTask;
    final fromTask = task != null && focus == task.sowId;
    void viewAll() => setState(() {
      _highlightSowId = _focusSowId;
      _focusSowId = null;
    });
    final header = <Widget>[
      if (focus == null) ...[
        Align(
          alignment: Alignment.centerLeft,
          child: Wrap(
            spacing: 16,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (pens.isNotEmpty)
                PenFilter(
                  pens: [for (final s in c.sows) if (!s.archived) s.pen],
                  value: _pen,
                  onChanged: (v) {
                    setState(() => _pen = v);
                    savePenFilter('health', v);
                  },
                ),
              // Short list: one row per sow, tap one for her card.
              if (farmHasPens)
                GroupByPenSwitch(
                  on: _grouped,
                  onChanged: (on) {
                    setState(() => _grouped = on);
                    saveGroupByPen(on);
                  },
                ),
              ShortListSwitch(on: _short.on, onChanged: _short.setOn),
            ],
          ),
        ),
        const SizedBox(height: 8),
      ],
      if (focus == null && _short.on) ShortListTop(model: _short, count: rows.length),
      // From a task: "View all sows ›" is inside the banner below.
      if (focus != null && !fromTask)
        // "See all" (forward), on the right — ← top-left is the only "back".
        Align(
          alignment: Alignment.centerRight,
          child: ViewAllSowsButton(
            key: const Key('healthViewAll'),
            onPressed: () => setState(() {
              _highlightSowId = _focusSowId;
              _focusSowId = null;
            }),
          ),
        ),
      if (fromTask) ...[
        HealthTaskStrip(
          task: task,
          onViewAll: viewAll,
          viewAllKey: const Key('healthViewAll'),
        ),
        const SizedBox(height: 12),
      ],
    ];
    if (rows.isEmpty) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (header.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: Column(children: header),
            ),
          const HealthEmptyState(
            titleKey: 'noSowsFoundTitle',
            messageKey: 'noSowsMatchFilter',
          ),
        ],
      );
    }

    final myTasks = context.watch<MyTaskController?>()?.tasks ?? const <Task>[];
    final caretakerId = context.read<MyCaretakerController>().record?.id;
    final bannerShown = task != null && focus == task.sowId;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, header.isEmpty ? 16 : 8, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ...header,
          for (var i = 0; i < rows.length; i++) ...[
            if (i != 0) SizedBox(height: shortOn ? 8 : 16),
            if (penGrouped && (i == 0 || penKey(penOfRow(rows[i - 1])) != penKey(penOfRow(rows[i])))) ...[
              if (i != 0) const SizedBox(height: 8),
              PenGroupHeader(pen: penOfRow(rows[i]).trim(), count: penCount(penOfRow(rows[i]))),
            ],
            Builder(
              builder: (context) {
                final row = rows[i];
                final cardTask = _taskFor(row, myTasks, caretakerId);
                // Not repeated on the card when the banner above already shows it.
                final showStrip =
                    cardTask != null &&
                    !(bannerShown && cardTask.id == task.id);
                return HighlightFrame(
                  key: row.sowId == _highlightSowId
                      ? const Key('highlightedSow')
                      : null,
                  on: row.sowId == _highlightSowId,
                  markKey: JustDone.sow(row.sowId),
                  child: shortOn && _short.openId != row.sowId
                      ? HealthShortRow(
                sowId: row.sowId,
                sowNumber: row.sowNumber,
                stage: row.lactation != null ? 'lactating' : row.assessStage,
                needsRebreeding: row.breeding != null &&
                    !row.breeding!.completed &&
                    row.breeding!.pregnancyStatus == Breeding.statusUnsuccessful,
                latest: row.latest,
                assessedToday: row.assessedToday,
                onOpen: () => _short.toggle(row.sowId),
              )
                      : OpenCardIf(
                  open: shortOn,
                  id: row.sowId,
                  onHide: _short.close,
                  child: CaretakerConditionSowCard(
                    key: Key('conditionCard-${row.sowId}'),
                    forTask: bannerShown && row.sowId == task.sowId,
                    pendingTask: showStrip ? cardTask : null,
                    onOpenTask: cardTask == null
                        ? null
                        : () => _openAssess(row, task: cardTask),
                    row: rows[i],
                    gestationDay: rows[i].breeding == null
                        ? 0
                        : c.gestationDay(rows[i].breeding!),
                    progressPercent: rows[i].breeding == null
                        ? 0
                        : c.progressPercent(rows[i].breeding!),
                    onView: (HealthAssessment a) => openCaretakerAssessmentViewSheet(
                      context,
                      a,
                      lastBadge: true,
                      onViewHistory: () => _openHistory(rows[i]),
                    ),
                    onHistory: () => _openHistory(rows[i]),
                    onAssess: () => _openAssess(row, task: cardTask),
                  ),
                  ),
                );
              },
            ),
          ],
        ],
      ),
    );
  }
}

/// One small grey line saying what the caretaker can do on this screen.
class _RulesNote extends StatelessWidget {
  const _RulesNote({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: LucideIcon(
              Lucide.info,
              size: 16,
              color: AppColors.neutral400,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(
                fontSize: 13,
                height: 1.4,
                color: AppColors.neutral600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

import '../core/pens.dart';
import '../shared/widgets/pen_controls.dart';
import 'package:flutter/material.dart';
import '../shared/widgets/rise_in.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../state/breeding_controller.dart';
import 'widgets/health_search.dart';
import 'widgets/health_stage_filter.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../models/notification.dart' show HealthHighlightLaunch;
import '../models/health_assessment.dart';
import '../shared/widgets/already_checked_dialog.dart';
import '../shared/widgets/app_scaffold.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/snack.dart';
import '../shared/widgets/task_banner.dart';
import '../state/health_assessment_controller.dart';
import '../state/vaccination_controller.dart';
import 'sheets/assessment_history_sheet.dart';
import 'sheets/assessment_view_sheet.dart';
import 'sheets/health_assessment_sheet.dart';
import 'vaccination/vaccination_tab.dart';
import 'widgets/condition_sow_card.dart';
import 'widgets/health_page_header.dart';
import '../models/task.dart';
import '../state/task_controller.dart';
import '../state/caretaker_controller.dart';
import 'sheets/plan_health_check_sheet.dart';
import '../models/caretaker.dart';
import '../shared/widgets/highlight_frame.dart';
import '../shared/widgets/view_all_sows_button.dart';
import '../shared/widgets/short_list.dart';
import '../sow_condition/widgets/health_short_row.dart';

/// Sow Condition ("Health") — Figma Make `pages/SowCondition.tsx`, with the
/// same two tabs as Web's `SowConditionPage`: Health Risk Assessment (daily
/// health-risk monitoring for every active sow, at every stage) and
/// Vaccination, Medication, & Practice. All data is real:
/// `GET /api/health-assessments`, `GET /api/breedings`, `GET /api/sows`,
/// `GET /api/vaccination-records` (Owner-only). No separate mobile store.
class SowConditionScreen extends StatefulWidget {
  const SowConditionScreen({
    super.key,
    this.focusSowId,
    this.highlightSowId,
    this.viewAssessmentId,
    this.vaxSowId,
    this.vaxRecordId,
    this.vaxFocused = false,
    this.care = false,
    this.assessTaskId,
  });

  /// "Do health check" on a Health Assessment task: [focusSowId]'s card
  /// only, with the green task banner (same as the caretaker's and a heat
  /// check task); "Do health check" on her card opens the form, and saving
  /// it completes this task.
  final String? assessTaskId;

  /// Vaccination & Care (its own menu item): the vaccination, medication &
  /// practice planner instead of Health Risk Assessment.
  final bool care;

  /// Set from a health notification (via `HealthNotificationLaunch`): shows
  /// only this sow's card, with "View All Sows" to clear the focus — the same
  /// focus the Caretaker Health page uses.
  final String? focusSowId;

  /// "View all sows" from a one-sow view: her card outlined on the page.
  final String? highlightSowId;

  /// The assessment that notification is about — opened in the existing view
  /// sheet once the data has loaded (or a message if it was undone/deleted).
  final String? viewAssessmentId;

  /// Set from Sow Details' care card: opens on the Vaccination tab for this
  /// sow.
  final String? vaxSowId;

  /// Opened for one plan (from Tasks): that plan, outlined; ← goes back.
  final String? vaxRecordId;

  /// Opened from her Sows in Gestation card: just her, with the way back.
  final bool vaxFocused;

  @override
  State<SowConditionScreen> createState() => _SowConditionScreenState();
}

class _SowConditionScreenState extends State<SowConditionScreen> {
  HealthRiskFilter _filter = HealthRiskFilter.all;
  // In Gestation · After Farrowing · Open & waiting (none) — one at a time.
  // null = All (the whole farm) — first.
  HealthStageTab? _stage;
  // The Pen filter (farms that record pens), remembered on this device —
  // the order stays: who needs a check first. Same as Web.
  String _pen = '';

  /// Group by pen — the same switch (and setting) as Sow & Boar.
  bool _grouped = true;

  /// The search (tag / name / pen, or a sign of her last check) and
  /// "Health issues" (only Attention + Monitoring). Same as Web.
  final _search = TextEditingController();
  String _query = '';
  bool _issuesOnly = false;
  String get _q => _focusSowId != null ? '' : _query.trim().toLowerCase();
  HealthTab get _tab =>
      widget.care ? HealthTab.vaccination : HealthTab.assessment;
  late final String? _focusSowId = widget.focusSowId;

  /// After "View all sows": the sow you were on, outlined.
  late final String? _highlightSowId = widget.highlightSowId;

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
      final c = context.read<HealthAssessmentController>();
      // Caretakers' tasks (for each sow's pending Health Assessment task)
      // and their names — extra: the page works without them.
      context.read<TaskController?>()?.loadCaretakerManagement(silent: true);
      final caretakers = context.read<CaretakerController?>();
      if (caretakers != null && !caretakers.initialised) {
        caretakers.load(silent: true);
      }
      if (widget.assessTaskId != null) {
        // Fresh data (her latest check, and whether the task is still open).
        context.read<TaskController?>()?.load(silent: true);
        await c.load(silent: c.initialised);
        if (mounted) _checkTaskSow(c);
      } else if (widget.viewAssessmentId != null) {
        // Fresh data, so an assessment submitted moments ago is included.
        await c.load(silent: c.initialised);
        if (mounted) _openNotificationAssessment(c);
      } else if (!c.initialised) {
        c.load();
      }
    });
  }

  /// Her sow isn't on the page (archived / gone): say so.
  void _checkTaskSow(HealthAssessmentController c) {
    final sowId = widget.focusSowId;
    if (sowId == null || !c.initialised) return;
    if (c.rows.any((row) => row.sowId == sowId && row.sow != null)) return;
    showSnack(context, context.tRead('assessTaskNoGestation'), isError: true);
  }

  /// The task this page was opened from (yours or a caretaker's), if loaded.
  Task? get _launchTask {
    final id = widget.assessTaskId;
    if (id == null) return null;
    final c = context.watch<TaskController?>();
    for (final t in [...?c?.tasks, ...?c?.caretakerManagementTasks]) {
      if (t.id == id) return t;
    }
    return null;
  }

  /// Saved on this page: the banner turns to "✓ Task done".
  bool _taskDone = false;

  void _openNotificationAssessment(HealthAssessmentController c) {
    final id = widget.viewAssessmentId;
    if (id == null || !c.initialised) return;
    for (final a in c.assessments) {
      if (a.id == id) {
        final row = c.rows.where((r) => r.sowId == a.sowId).firstOrNull;
        openAssessmentViewSheet(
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

  bool _matches(ConditionRow row) =>
      (_stage == null || healthTabOf(row.stage, row.assessStage) == _stage) &&
      matchesHealthRiskFilter(_filter, row.latest?.riskLevel) &&
      _inPen(row) &&
      (!_issuesOnly || hasHealthIssue(row.latest)) &&
      (_q.isEmpty ||
          [row.sowNumber, row.sow?.looks ?? '', row.sow?.pen ?? ''].any((v) => v.toLowerCase().contains(_q)) ||
          signsMatch(context, row.latest, _q));

  bool _inPen(ConditionRow row) {
    final c = context.read<HealthAssessmentController>();
    if (farmPens(c.sows.where((s) => !s.archived).map((s) => s.pen)).isEmpty) return true;
    return inPen(row.sow?.pen, _pen);
  }

  void _openHistory(ConditionRow row) => openAssessmentHistorySheet(
    context,
    breedingId: row.breeding?.id ?? '',
    sowId: row.sowId,
    sowNumber: row.sowNumber,
    cycleNumber: _cycleNumberOf(row),
  );

  /// Her cycle's number (Cycle #1 = her first) — same as Reproductive History.
  int? _cycleNumberOf(ConditionRow row) {
    final b = row.breeding;
    if (b == null) return null;
    final list = [
      for (final x in context.read<HealthAssessmentController>().breedings)
        if (x.sowId == row.sowId) x,
    ]..sort(Breeding.compareChronology);
    final i = list.indexWhere((x) => x.id == b.id);
    return i < 0 ? null : i + 1;
  }

  /// The earliest pending Health Assessment task for [sowId] — a caretaker's,
  /// or the Owner's own recheck (no assignee).
  Task? _pendingTaskFor(String sowId) =>
      pendingHealthTaskFor(context.read<TaskController?>(), sowId);

  // Assess / Reassess: carries the sow's pending task once it's due, so
  // assessing completes it (same as on the caretaker's Health page) —
  // checked before its day, the planned check stays (asked first).
  Future<void> _openAssess(ConditionRow row) async {
    final sow = row.sow;
    if (sow == null) return;
    final pending = _pendingTaskFor(row.sowId);
    final early = pending != null && pending.dueDate.compareTo(todayString()) > 0;
    final taskId = early ? null : pending?.id;
    if (early) {
      final time = pending.dueTime.isNotEmpty ? ', ${formatTimeString12h(pending.dueTime)}' : '';
      final ok = await confirmCheckPlanned(
        context,
        sow: sow.tagId,
        date: '${context.fmtDate(pending.dueDate)}$time',
        byName: pending.assignedTo == null
            ? null
            : context.read<CaretakerController?>()?.byId(pending.assignedTo)?.name ??
                  context.tRead('caretakerRoleWord'),
      );
      if (!ok || !mounted) return;
    }
    // Someone already checked her today: ask before a second one (not when
    // a task asks for this check — then a new one is wanted).
    final latest = row.latest;
    if (!early && taskId == null && latest != null && latest.assessmentDate == todayString()) {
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
    final assessments = context.read<HealthAssessmentController>();
    final before = assessments.assessments.length;
    final tasks = context.read<TaskController?>();
    await openHealthAssessmentSheet(
      context,
      sow: sow,
      stage: row.assessStage,
      breeding: row.breeding,
      previousAssessment: row.latest,
      onViewHistory: () => _openHistory(row),
      taskId: taskId,
    );
    if (!mounted) return;
    // Saved for the task this page was opened from: it's done.
    if (taskId != null &&
        taskId == widget.assessTaskId &&
        assessments.assessments.length > before) {
      setState(() => _taskDone = true);
    }
    if (taskId != null) {
      tasks?.load(silent: true).ignore();
      tasks?.loadCaretakerManagement(silent: true).ignore();
    }
  }

  /// "Next check · Plan check / Change" on her card: when, and who checks
  /// her — Me or any caretaker (a Health Assessment task either way).
  VoidCallback? _planAction(ConditionRow row) {
    final sow = row.sow;
    final tasks = context.read<TaskController?>();
    if (sow == null || tasks == null) return null;
    final caretakers =
        context.read<CaretakerController?>()?.caretakers ?? const <Caretaker>[];
    return () => openPlanHealthCheckSheet(
      context,
      sow: sow,
      caretakers: caretakers,
      task: _pendingTaskFor(row.sowId),
      riskLevel: row.latest?.riskLevel,
      tasks: tasks,
    );
  }

  /// "Oct 23 · Kurtaker" — her open Health Assessment task — or null.
  ({String text, bool late, bool given, String who})? _nextCheck(String sowId) {
    // Watched so the line updates once the task changes or is done.
    context.watch<TaskController?>();
    final task = _pendingTaskFor(sowId);
    if (task == null) return null;
    final who = task.assignedTo == null
        ? context.t('youLabel')
        : context.watch<CaretakerController?>()?.byId(task.assignedTo)?.name ??
              context.t('caretakerRoleWord');
    final today = todayString();
    final time = task.dueTime.isNotEmpty ? ', ${formatTimeString12h(task.dueTime)}' : '';
    final when = '${task.dueDate == today ? context.t('planCheckToday') : context.fmtDate(task.dueDate)}$time';
    // Red once its day — or its time today — has passed.
    final late = isPastDue(task.dueDate, task.dueTime);
    final lateDays = task.dueDate.compareTo(today) < 0
        ? DateTime.parse(today).difference(DateTime.parse(task.dueDate)).inDays
        : 0;
    return (
      // Days late: "Kurtaker · 2 days late (was due Oct 17, 8:00 AM)" — like
      // the heat check; late today: "Today, 8:00 AM · Kurtaker · late".
      text: lateDays > 0
          ? context.t(lateDays == 1 ? 'heatWhoLateOne' : 'heatWhoLate', {
              'name': who,
              'n': lateDays,
              'date': '${context.fmtDate(task.dueDate)}$time',
            })
          : late
              ? '$when · $who · ${context.t('lateTag')}'
              : '$when · $who',
      late: late,
      given: task.assignedTo != null,
      who: who,
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<HealthAssessmentController>();
    final onVaccination = _tab == HealthTab.vaccination;

    return AppScaffold(
      currentRoute: widget.care ? '/care' : '/sow-condition',
      // Opened from a task (Tasks → Do health check): back to Tasks.
      showBack: widget.assessTaskId != null || widget.vaxRecordId != null || widget.vaxFocused,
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
              tab: _tab,
              counts: healthCounts(
                c.rows
                    .where((r) => _focusSowId != null || _stage == null || healthTabOf(r.stage, r.assessStage) == _stage)
                    .map((r) => r.latest?.riskLevel),
              ),
              filter: _filter,
              showAssessmentControls: _focusSowId == null,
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
            if (!onVaccination && _focusSowId == null && c.initialised)
              Padding(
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
                        count: c.rows
                            .where((r) =>
                                (_stage == null || healthTabOf(r.stage, r.assessStage) == _stage) &&
                                _inPen(r) &&
                                hasHealthIssue(r.latest))
                            .length,
                        onChanged: (on) => setState(() => _issuesOnly = on),
                      ),
                    ),
                    HealthSearchLine(
                      found: c.rows.where((r) => _matches(r) && signsMatch(context, r.latest, _q)).length,
                      shown: c.rows.where(_matches).length,
                      query: _query.trim(),
                    ),
                  ],
                ),
              ),
            if (onVaccination)
              _vaccinationBody(c)
            else
              HealthSearchScope(query: _q, child: _body(c)),
          ],
        ),
      ),
    );
  }

  /// Vaccination tab — needs the same sows/breedings this screen already
  /// loads, so it waits on (and reuses) the Health Assessment load.
  Widget _vaccinationBody(HealthAssessmentController c) {
    if (!c.initialised && c.status == ConditionLoadStatus.error) {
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
      highlightRecordId: widget.vaxRecordId,
      focused: widget.vaxFocused,
      // Her weaning changed her breedings: reload them (here and Gestation).
      onWeaned: () async {
        final breedings = context.read<BreedingController?>();
        await c.load(silent: true);
        if (breedings != null && breedings.initialised) await breedings.load();
      },
    );
  }

  Widget _body(HealthAssessmentController c) {
    if (!c.initialised && c.status == ConditionLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == ConditionLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(16),
        child: HealthErrorBox(
          message: c.error ?? context.t('couldNotLoadHealthAssessmentData'),
          onRetry: c.load,
        ),
      );
    }

    final focus = _focusSowId;
    final launchTask = _launchTask;
    final taskOpen = launchTask != null && !_taskDone && !launchTask.completed;
    // Awaiting Check and Open have their own tabs: no groups inside a tab.
    final matching = [
      for (final row in c.rows)
        if (focus != null ? row.sowId == focus : _matches(row)) row,
    ];
    final farmHasPens = farmPens(c.sows.where((s) => !s.archived).map((s) => s.pen)).isNotEmpty;
    final penGrouped = _grouped && farmHasPens && focus == null;
    String penOfRow(ConditionRow r) => r.sow?.pen ?? '';
    // Grouped: pens A–Z ("No pen" last), each still problems first.
    final rows = penGrouped
        ? [for (final g in groupByPen(matching, penOfRow)) ...g.items]
        : matching;
    int penCount(String pen) => rows.where((r) => penKey(penOfRow(r)) == penKey(pen)).length;
    // One sow shown (from a task): always her full card.
    final shortOn = _short.on && focus == null;
    // Opened from a Health check task (its banner on top).
    final fromTask =
        focus != null &&
        widget.assessTaskId != null &&
        focus == widget.focusSowId &&
        launchTask != null;
    // "View all sows": the Health page itself (like a heat check's "View
    // all sows" → Awaiting Check), her card outlined.
    void viewAll() => context.go(
      '/sow-condition',
      extra: HealthHighlightLaunch(sowId: focus ?? ''),
    );
    final header = <Widget>[
      if (focus == null) ...[
        Align(
          alignment: Alignment.centerLeft,
          child: Wrap(
            spacing: 16,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (farmPens(c.sows.where((s) => !s.archived).map((s) => s.pen)).isNotEmpty)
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
            onPressed: viewAll,
          ),
        ),
      // Opened from a Health check task: the same green banner as the
      // caretaker's and a heat check task's.
      if (fromTask) ...[
        TaskBanner(
          onViewAll: viewAll,
          viewAllKey: const Key('healthViewAll'),
          title: launchTask.title,
          when: [
            formatDate(launchTask.dueDate),
            if (launchTask.dueTime.isNotEmpty)
              formatTimeString12h(launchTask.dueTime),
          ].join(' · '),
          hint: context.t('healthTaskBannerHint'),
          done: _taskDone || launchTask.completed,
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

    // Switching stage or risk: the new list rises in (core/motion.dart).
    return RiseIn(
      key: ValueKey('$_stage-$_filter'),
      child: Padding(
      padding: EdgeInsets.fromLTRB(16, header.isEmpty ? 16 : 12, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ...header,
          for (var i = 0; i < rows.length; i++)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (i != 0) SizedBox(height: shortOn ? 8 : 16),
            if (penGrouped && (i == 0 || penKey(penOfRow(rows[i - 1])) != penKey(penOfRow(rows[i])))) ...[
              if (i != 0) const SizedBox(height: 8),
              PenGroupHeader(pen: penOfRow(rows[i]).trim(), count: penCount(penOfRow(rows[i]))),
            ],
            HighlightFrame(
              key: rows[i].sowId == _highlightSowId
                  ? const Key('highlightedSow')
                  : null,
              on: rows[i].sowId == _highlightSowId,
              markKey: JustDone.sow(rows[i].sowId),
              child: shortOn && _short.openId != rows[i].sowId
                  ? HealthShortRow(
                sowId: rows[i].sowId,
                sowNumber: rows[i].sowNumber,
                stage: rows[i].lactation != null ? 'lactating' : rows[i].assessStage,
                needsRebreeding: rows[i].breeding != null &&
                    !rows[i].breeding!.completed &&
                    rows[i].breeding!.pregnancyStatus == Breeding.statusUnsuccessful,
                latest: rows[i].latest,
                assessedToday: rows[i].assessedToday,
                onOpen: () => _short.toggle(rows[i].sowId),
              )
                  : OpenCardIf(
              open: shortOn,
              id: rows[i].sowId,
              onHide: _short.close,
              child: ConditionSowCard(
                forTask: taskOpen && focus != null && rows[i].sowId == focus,
                row: rows[i],
                gestationDay: rows[i].breeding == null
                    ? 0
                    : c.gestationDay(rows[i].breeding!),
                progressPercent: rows[i].breeding == null
                    ? 0
                    : c.progressPercent(rows[i].breeding!),
                onView: (HealthAssessment a) => openAssessmentViewSheet(
                  context,
                  a,
                  lastBadge: true,
                  onViewHistory: () => _openHistory(rows[i]),
                ),
                onHistory: () => _openHistory(rows[i]),
                onAssess: () => _openAssess(rows[i]),
                nextCheck: _nextCheck(rows[i].sowId),
                onPlanCheck: _planAction(rows[i]),
              ),
              ),
            ),
          ])),
        ],
      ),
    ));
  }
}

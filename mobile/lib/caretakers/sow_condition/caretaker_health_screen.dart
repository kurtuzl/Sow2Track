import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/health_assessment.dart';
import '../../models/task.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/vaccination_tab.dart';
import '../../sow_condition/widgets/health_page_header.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_sow_condition_controller.dart';
import '../../state/vaccination_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../widgets/not_joined_farm_view.dart';
import 'sheets/caretaker_assessment_history_sheet.dart';
import 'sheets/caretaker_assessment_view_sheet.dart';
import 'sheets/caretaker_health_assessment_sheet.dart';
import 'widgets/caretaker_condition_sow_card.dart';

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
  const CaretakerHealthScreen({super.key, this.focusSowId, this.task, this.viewAssessmentId});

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

  @override
  State<CaretakerHealthScreen> createState() => _CaretakerHealthScreenState();
}

class _CaretakerHealthScreenState extends State<CaretakerHealthScreen> {
  HealthRiskFilter _filter = HealthRiskFilter.all;
  HealthTab _tab = HealthTab.assessment;
  late String? _focusSowId = widget.focusSowId ?? widget.task?.sowId;
  bool _autoOpened = false;

  /// The task this screen was opened for, while it still needs completing.
  Task? get _pendingTask {
    final task = widget.task;
    return task != null && task.isHealthAssessment && !task.completed ? task : null;
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      // A not-yet-active caretaker has no farm to load data for — this would
      // just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (!isActive) return;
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
        openCaretakerAssessmentViewSheet(context, a);
        return;
      }
    }
    showSnack(context, context.tRead('assessmentNoLongerAvailable'), isError: true);
  }

  /// Opens the EXISTING Health Risk Assessment for the task's sow — once.
  void _autoOpenTaskAssessment() {
    final task = _pendingTask;
    if (task == null || _autoOpened) return;
    _autoOpened = true;
    final c = context.read<MySowConditionController>();
    for (final row in c.rows) {
      if (row.breeding.sowId == task.sowId) {
        _openAssess(row);
        return;
      }
    }
    final tag = c.sowById(task.sowId)?.tagId ?? '';
    showSnack(context, context.tRead('healthTaskSowNotAssessable', {'sow': tag}), isError: true);
  }

  void _openHistory(MyConditionRow row) => openCaretakerAssessmentHistorySheet(
        context,
        breedingId: row.breeding.id,
        sowNumber: row.breeding.sowNumber,
      );

  void _openAssess(MyConditionRow row) => openCaretakerHealthAssessmentSheet(
        context,
        breeding: row.breeding,
        sow: row.sow,
        onViewHistory: () => _openHistory(row),
        // Assessing the task's own sow completes the task.
        task: _pendingTask != null && _pendingTask!.sowId == row.breeding.sowId
            ? _pendingTask
            : null,
      );

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    if (record?.status != CaretakerStatus.active) {
      return Scaffold(
        backgroundColor: AppColors.neutral50,
        appBar: const CaretakerAppBar(),
        drawer: const CaretakerDrawer(current: CaretakerDestination.health),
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
    final noAssignedSows = c.initialised && !c.sows.any((s) => !s.archived);

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.health),
      body: RefreshIndicator(
        onRefresh: () => onVaccination
            ? Future.wait([
                c.load(silent: true),
                context.read<VaccinationController>().load(silent: true),
              ])
            : c.load(silent: true),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            HealthPageHeader(
              tab: _tab,
              onTab: (t) => setState(() => _tab = t),
              counts: c.counts,
              filter: _filter,
              showAssessmentControls: !noAssignedSows && _focusSowId == null,
              onStatTap: (level) => setState(() {
                _filter = _filter == level ? HealthRiskFilter.all : level;
              }),
              onChip: (f) => setState(() => _filter = f),
            ),
            if (noAssignedSows)
              const HealthEmptyState(
                icon: Icons.savings_rounded,
                titleKey: 'noSowsAssignedTitle',
                messageKey: 'noSowsAssignedDesc',
              )
            else if (onVaccination)
              _vaccinationBody(c)
            else
              _assessmentBody(c),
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
    return VaccinationTab(sows: c.sows, breedings: c.breedings);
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
    final rows = [
      for (final row in c.rows)
        if (focus != null
            ? row.breeding.sowId == focus
            : matchesHealthRiskFilter(_filter, row.latest?.riskLevel))
          row,
    ];
    final task = _pendingTask;
    final header = <Widget>[
      if (focus != null)
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: () => setState(() => _focusSowId = null),
            icon: const Icon(Icons.arrow_back_rounded, size: 18),
            label: Text(context.t('viewAllSows')),
            style: TextButton.styleFrom(foregroundColor: AppColors.emerald700),
          ),
        ),
      if (task != null && focus == task.sowId) ...[
        _TaskBanner(task: task),
        const SizedBox(height: 12),
      ],
    ];
    if (rows.isEmpty) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (header.isNotEmpty)
            Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Column(children: header)),
          const HealthEmptyState(
            titleKey: 'noSowsFoundTitle',
            messageKey: 'noSowsMatchFilter',
          ),
        ],
      );
    }

    return Padding(
      padding: EdgeInsets.fromLTRB(16, header.isEmpty ? 16 : 8, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ...header,
          for (var i = 0; i < rows.length; i++) ...[
            if (i != 0) const SizedBox(height: 16),
            CaretakerConditionSowCard(
              row: rows[i],
              gestationDay: c.gestationDay(rows[i].breeding),
              progressPercent: c.progressPercent(rows[i].breeding),
              onView: (HealthAssessment a) =>
                  openCaretakerAssessmentViewSheet(context, a),
              onHistory: () => _openHistory(rows[i]),
              onAssess: () => _openAssess(rows[i]),
            ),
          ],
        ],
      ),
    );
  }
}

/// Small context strip above the focused sow when the screen was opened from
/// a Health Assessment task — the existing Health page itself is unchanged.
class _TaskBanner extends StatelessWidget {
  const _TaskBanner({required this.task});

  final Task task;

  @override
  Widget build(BuildContext context) {
    final when = [
      formatDate(task.dueDate),
      if (task.dueTime.isNotEmpty) formatTimeString12h(task.dueTime),
    ].join(' · ');
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.emerald100),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.assignment_turned_in_rounded, size: 18, color: AppColors.emerald700),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t('healthTaskBannerTitle', {'title': task.title}),
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.emerald700),
                ),
                const SizedBox(height: 2),
                Text(
                  context.t('healthTaskBannerDue', {'when': when}),
                  style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
                ),
                const SizedBox(height: 2),
                Text(
                  context.t('healthTaskBannerHint'),
                  style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

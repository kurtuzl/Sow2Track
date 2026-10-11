import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/snack.dart';
import '../state/health_assessment_controller.dart';
import '../state/vaccination_controller.dart';
import 'sheets/assessment_history_sheet.dart';
import 'sheets/assessment_view_sheet.dart';
import 'sheets/health_assessment_sheet.dart';
import 'vaccination/vaccination_tab.dart';
import 'widgets/condition_sow_card.dart';
import 'widgets/health_page_header.dart';

/// Sow Condition ("Health") — Figma Make `pages/SowCondition.tsx`, with the
/// same two tabs as Web's `SowConditionPage`: Health Risk Assessment (daily
/// health-risk monitoring for every active, confirmed gestation) and
/// Vaccination, Medication, & Practice. All data is real:
/// `GET /api/health-assessments`, `GET /api/breedings`, `GET /api/sows`,
/// `GET /api/vaccination-records` (Owner-only). No separate mobile store.
class SowConditionScreen extends StatefulWidget {
  const SowConditionScreen({
    super.key,
    this.focusSowId,
    this.viewAssessmentId,
    this.vaxSowId,
    this.care = false,
  });

  /// Vaccination & Care (its own menu item): the vaccination, medication &
  /// practice planner instead of Health Risk Assessment.
  final bool care;

  /// Set from a health notification (via `HealthNotificationLaunch`): shows
  /// only this sow's card, with "View All Sows" to clear the focus — the same
  /// focus the Caretaker Health page uses.
  final String? focusSowId;

  /// The assessment that notification is about — opened in the existing view
  /// sheet once the data has loaded (or a message if it was undone/deleted).
  final String? viewAssessmentId;

  /// Set from Sow Details' care card: opens on the Vaccination tab for this
  /// sow.
  final String? vaxSowId;

  @override
  State<SowConditionScreen> createState() => _SowConditionScreenState();
}

class _SowConditionScreenState extends State<SowConditionScreen> {
  HealthRiskFilter _filter = HealthRiskFilter.all;
  HealthTab get _tab => widget.care ? HealthTab.vaccination : HealthTab.assessment;
  late String? _focusSowId = widget.focusSowId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final c = context.read<HealthAssessmentController>();
      if (widget.viewAssessmentId != null) {
        // Fresh data, so an assessment submitted moments ago is included.
        await c.load(silent: c.initialised);
        if (mounted) _openNotificationAssessment(c);
      } else if (!c.initialised) {
        c.load();
      }
    });
  }

  void _openNotificationAssessment(HealthAssessmentController c) {
    final id = widget.viewAssessmentId;
    if (id == null || !c.initialised) return;
    for (final a in c.assessments) {
      if (a.id == id) {
        openAssessmentViewSheet(context, a);
        return;
      }
    }
    showSnack(context, context.tRead('assessmentNoLongerAvailable'), isError: true);
  }

  bool _matches(ConditionRow row) =>
      matchesHealthRiskFilter(_filter, row.latest?.riskLevel);

  void _openHistory(ConditionRow row) => openAssessmentHistorySheet(
        context,
        breedingId: row.breeding.id,
        sowNumber: row.breeding.sowNumber,
      );

  void _openAssess(ConditionRow row) => openHealthAssessmentSheet(
        context,
        breeding: row.breeding,
        sow: row.sow,
        onViewHistory: () => _openHistory(row),
      );

  @override
  Widget build(BuildContext context) {
    final c = context.watch<HealthAssessmentController>();
    final onVaccination = _tab == HealthTab.vaccination;

    return AppScaffold(
      currentRoute: widget.care ? '/care' : '/sow-condition',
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
              counts: c.counts,
              filter: _filter,
              showAssessmentControls: _focusSowId == null,
              onStatTap: (level) => setState(() {
                _filter = _filter == level ? HealthRiskFilter.all : level;
              }),
              onChip: (f) => setState(() => _filter = f),
            ),
            if (onVaccination) _vaccinationBody(c) else _body(c),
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
    final rows = [
      for (final row in c.rows)
        if (focus != null ? row.breeding.sowId == focus : _matches(row)) row,
    ];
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
            ConditionSowCard(
              row: rows[i],
              gestationDay: c.gestationDay(rows[i].breeding),
              progressPercent: c.progressPercent(rows[i].breeding),
              onView: (HealthAssessment a) =>
                  openAssessmentViewSheet(context, a),
              onHistory: () => _openHistory(rows[i]),
              onAssess: () => _openAssess(rows[i]),
            ),
          ],
        ],
      ),
    );
  }
}

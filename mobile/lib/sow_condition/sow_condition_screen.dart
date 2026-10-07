import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../shared/widgets/app_scaffold.dart';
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
  const SowConditionScreen({super.key});

  @override
  State<SowConditionScreen> createState() => _SowConditionScreenState();
}

class _SowConditionScreenState extends State<SowConditionScreen> {
  HealthRiskFilter _filter = HealthRiskFilter.all;
  HealthTab _tab = HealthTab.assessment;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<HealthAssessmentController>();
      if (!c.initialised) c.load();
    });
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
      currentRoute: '/sow-condition',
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
    return VaccinationTab(sows: c.sows, breedings: c.breedings);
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

    final rows = [for (final row in c.rows) if (_matches(row)) row];
    if (rows.isEmpty) {
      return const HealthEmptyState(
        titleKey: 'noSowsFoundTitle',
        messageKey: 'noSowsMatchFilter',
      );
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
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

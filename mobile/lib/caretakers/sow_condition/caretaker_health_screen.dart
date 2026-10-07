import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/health_assessment.dart';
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
  const CaretakerHealthScreen({super.key});

  @override
  State<CaretakerHealthScreen> createState() => _CaretakerHealthScreenState();
}

class _CaretakerHealthScreenState extends State<CaretakerHealthScreen> {
  HealthRiskFilter _filter = HealthRiskFilter.all;
  HealthTab _tab = HealthTab.assessment;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // A not-yet-active caretaker has no farm to load data for — this would
      // just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (!isActive) return;
      final c = context.read<MySowConditionController>();
      if (!c.initialised) c.load();
    });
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
              showAssessmentControls: !noAssignedSows,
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

    final rows = [
      for (final row in c.rows)
        if (matchesHealthRiskFilter(_filter, row.latest?.riskLevel)) row,
    ];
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

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/health_assessment.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_sow_condition_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../widgets/not_joined_farm_view.dart';
import 'sheets/caretaker_assessment_history_sheet.dart';
import 'sheets/caretaker_assessment_view_sheet.dart';
import 'sheets/caretaker_health_assessment_sheet.dart';
import 'widgets/caretaker_condition_sow_card.dart';

/// Caretaker Sow Condition — Figma Make `pages/SowCondition.tsx`'s caretaker
/// branch (assigned-sow filtering built into the same screen as Owner's) is
/// the visual source of truth. Carries the same app shell as every other
/// Caretaker page (`CaretakerAppBar` + `CaretakerDrawer`), not Owner's
/// `AppScaffold`. Data comes only from `MySowConditionController` (Phase 8),
/// already scoped server-side to this caretaker's own assigned sows —
/// never Owner's farm-wide `HealthAssessmentController`.
class CaretakerSowConditionScreen extends StatefulWidget {
  const CaretakerSowConditionScreen({super.key});

  @override
  State<CaretakerSowConditionScreen> createState() =>
      _CaretakerSowConditionScreenState();
}

enum _RiskFilter { all, high, medium, low, none }

class _CaretakerSowConditionScreenState
    extends State<CaretakerSowConditionScreen> {
  _RiskFilter _filter = _RiskFilter.all;

  List<(_RiskFilter, String)> _chips(BuildContext context) => [
        (_RiskFilter.all, context.t('allSowsFilter')),
        (_RiskFilter.high, context.t('needsAttentionFilter')),
        (_RiskFilter.medium, context.t('needsMonitoringFilter')),
        (_RiskFilter.low, context.t('normalFilter')),
        (_RiskFilter.none, context.t('notAssessedFilter')),
      ];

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

  bool _matches(MyConditionRow row) => switch (_filter) {
        _RiskFilter.all => true,
        _RiskFilter.none => row.latest == null,
        _RiskFilter.low => row.latest?.riskLevel == 'low',
        _RiskFilter.medium => row.latest?.riskLevel == 'medium',
        _RiskFilter.high => row.latest?.riskLevel == 'high',
      };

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
        drawer: const CaretakerDrawer(current: CaretakerDestination.sowCondition),
        body: NotJoinedFarmView(caretakerId: record?.id),
      );
    }

    final c = context.watch<MySowConditionController>();

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.sowCondition),
      body: RefreshIndicator(
        onRefresh: () => c.load(silent: true),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Header(
              counts: c.counts,
              filter: _filter,
              onStatTap: (level) => setState(() {
                _filter = _filter == level ? _RiskFilter.all : level;
              }),
              onChip: (f) => setState(() => _filter = f),
              chips: _chips(context),
            ),
            _body(c),
          ],
        ),
      ),
    );
  }

  Widget _body(MySowConditionController c) {
    if (!c.initialised && c.status == MyConditionLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == MyConditionLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(16),
        child: _ErrorBox(
          message: c.error ?? context.t('couldNotLoadHealthAssessmentData'),
          onRetry: c.load,
        ),
      );
    }

    final rows = [for (final row in c.rows) if (_matches(row)) row];
    if (rows.isEmpty) return const _EmptyState();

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

class _Header extends StatelessWidget {
  const _Header({
    required this.counts,
    required this.filter,
    required this.onStatTap,
    required this.onChip,
    required this.chips,
  });

  final ({int low, int medium, int high, int none}) counts;
  final _RiskFilter filter;
  final ValueChanged<_RiskFilter> onStatTap;
  final ValueChanged<_RiskFilter> onChip;
  final List<(_RiskFilter, String)> chips;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('healthRiskAssessmentTitle'),
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.t('dailyConditionMonitoring'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              _StatCard(
                level: _RiskFilter.low,
                riskLevel: 'low',
                count: counts.low,
                active: filter == _RiskFilter.low,
                onTap: () => onStatTap(_RiskFilter.low),
              ),
              const SizedBox(width: 12),
              _StatCard(
                level: _RiskFilter.medium,
                riskLevel: 'medium',
                count: counts.medium,
                active: filter == _RiskFilter.medium,
                onTap: () => onStatTap(_RiskFilter.medium),
              ),
              const SizedBox(width: 12),
              _StatCard(
                level: _RiskFilter.high,
                riskLevel: 'high',
                count: counts.high,
                active: filter == _RiskFilter.high,
                onTap: () => onStatTap(_RiskFilter.high),
              ),
            ],
          ),
          const SizedBox(height: 16),
          SizedBox(
            height: 38,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: chips.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (context, i) {
                final (value, label) = chips[i];
                final selected = filter == value;
                return InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: () => onChip(value),
                  child: Container(
                    alignment: Alignment.center,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    decoration: BoxDecoration(
                      color: selected
                          ? AppColors.emerald600
                          : AppColors.white,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: selected
                            ? AppColors.emerald600
                            : AppColors.neutral200,
                      ),
                    ),
                    child: Text(
                      label,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                        color: selected
                            ? AppColors.white
                            : AppColors.neutral600,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.level,
    required this.riskLevel,
    required this.count,
    required this.active,
    required this.onTap,
  });

  final _RiskFilter level;
  final String riskLevel;
  final int count;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final cfg = riskStyle(riskLevel);
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: cfg.bg,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: active ? cfg.dot : cfg.border,
              width: 2,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '$count',
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                  color: cfg.text,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                context.t(cfg.shortLabelKey),
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: cfg.text.withValues(alpha: 0.8),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.all(16),
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        children: [
          const Icon(Icons.monitor_heart_outlined,
              size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            context.t('noSowsFoundTitle'),
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            context.t('noSowsMatchFilter'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.red700),
          ),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
        ],
      ),
    );
  }
}

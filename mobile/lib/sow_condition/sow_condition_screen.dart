import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/assessment.dart';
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

/// The risk filter driving both the stat cards and the chip row.
enum _RiskFilter { all, high, medium, low, none }

enum _HealthTab { assessment, vaccination }

class _SowConditionScreenState extends State<SowConditionScreen> {
  _RiskFilter _filter = _RiskFilter.all;
  _HealthTab _tab = _HealthTab.assessment;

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
      final c = context.read<HealthAssessmentController>();
      if (!c.initialised) c.load();
    });
  }

  bool _matches(ConditionRow row) => switch (_filter) {
        _RiskFilter.all => true,
        _RiskFilter.none => row.latest == null,
        _RiskFilter.low => row.latest?.riskLevel == 'low',
        _RiskFilter.medium => row.latest?.riskLevel == 'medium',
        _RiskFilter.high => row.latest?.riskLevel == 'high',
      };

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
    final onVaccination = _tab == _HealthTab.vaccination;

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
            _Header(
              tab: _tab,
              onTab: (t) => setState(() => _tab = t),
              counts: c.counts,
              filter: _filter,
              onStatTap: (level) => setState(() {
                _filter = _filter == level ? _RiskFilter.all : level;
              }),
              onChip: (f) => setState(() => _filter = f),
              chips: _chips(context),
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
        child: _ErrorBox(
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

class _Header extends StatelessWidget {
  const _Header({
    required this.tab,
    required this.onTab,
    required this.counts,
    required this.filter,
    required this.onStatTap,
    required this.onChip,
    required this.chips,
  });

  final _HealthTab tab;
  final ValueChanged<_HealthTab> onTab;
  final ({int low, int medium, int high, int none}) counts;
  final _RiskFilter filter;
  final ValueChanged<_RiskFilter> onStatTap;
  final ValueChanged<_RiskFilter> onChip;
  final List<(_RiskFilter, String)> chips;

  @override
  Widget build(BuildContext context) {
    final onAssessment = tab == _HealthTab.assessment;
    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: EdgeInsets.fromLTRB(16, 16, 16, onAssessment ? 20 : 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('healthPageTitle'),
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.t(onAssessment
                ? 'dailyConditionMonitoring'
                : 'vaccinationMedicationSubtitle'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          const SizedBox(height: 12),
          _TabBar(tab: tab, onTab: onTab),
          if (onAssessment) ..._assessmentControls(context),
        ],
      ),
    );
  }

  List<Widget> _assessmentControls(BuildContext context) {
    return [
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
    ];
  }
}

/// Health Risk Assessment | Vaccination, Medication, & Practice — Web's
/// underline tab bar, with two equal-width tabs whose long labels may wrap
/// onto a second line on narrow phones.
class _TabBar extends StatelessWidget {
  const _TabBar({required this.tab, required this.onTab});

  final _HealthTab tab;
  final ValueChanged<_HealthTab> onTab;

  @override
  Widget build(BuildContext context) {
    Widget item(_HealthTab value, String labelKey) {
      final selected = tab == value;
      return Expanded(
        child: InkWell(
          onTap: () => onTab(value),
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
            decoration: BoxDecoration(
              border: Border(
                bottom: BorderSide(
                  color: selected ? AppColors.emerald600 : Colors.transparent,
                  width: 2,
                ),
              ),
            ),
            child: Text(
              context.t(labelKey),
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 13,
                height: 1.25,
                fontWeight: FontWeight.w600,
                color: selected ? AppColors.emerald700 : AppColors.neutral500,
              ),
            ),
          ),
        ),
      );
    }

    // The header lives inside the page's scrolling ListView (unbounded
    // height), so `stretch` needs IntrinsicHeight to give both tabs the
    // same finite height when one label wraps to two lines.
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          item(_HealthTab.assessment, 'healthRiskAssessmentTitle'),
          item(_HealthTab.vaccination, 'vaccinationMedicationTabLabel'),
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
          const Icon(Icons.monitor_heart_rounded,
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

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Shared building blocks of the Health page — used by both Owner's
/// `SowConditionScreen` and the Caretaker's `CaretakerHealthScreen` so the
/// two pages stay visually and behaviourally identical (title, tabs, risk
/// stat cards, filter chips, empty/error states). Each screen supplies its
/// own data (Owner: farm-wide; Caretaker: assigned sows only).

enum HealthTab { assessment, vaccination }

/// The risk filter driving both the stat cards and the chip row.
enum HealthRiskFilter { all, high, medium, low, none }

/// Whether a sow whose latest assessment has [riskLevel] (null = not yet
/// assessed) passes [filter].
bool matchesHealthRiskFilter(HealthRiskFilter filter, String? riskLevel) =>
    switch (filter) {
      HealthRiskFilter.all => true,
      HealthRiskFilter.none => riskLevel == null,
      HealthRiskFilter.low => riskLevel == 'low',
      HealthRiskFilter.medium => riskLevel == 'medium',
      HealthRiskFilter.high => riskLevel == 'high',
    };

List<(HealthRiskFilter, String)> healthRiskChips(BuildContext context) => [
      (HealthRiskFilter.all, context.t('allSowsFilter')),
      (HealthRiskFilter.high, context.t('needsAttentionFilter')),
      (HealthRiskFilter.medium, context.t('needsMonitoringFilter')),
      (HealthRiskFilter.low, context.t('normalFilter')),
      (HealthRiskFilter.none, context.t('notAssessedFilter')),
    ];

/// The page title + subtitle — "Health" (Health Risk Assessment, with the
/// Low/Medium/High stat cards + risk filter chips) or "Vaccination,
/// Medication, & Practice" (Vaccination & Care, its own menu item).
class HealthPageHeader extends StatelessWidget {
  const HealthPageHeader({
    super.key,
    required this.tab,
    required this.counts,
    required this.filter,
    required this.onStatTap,
    required this.onChip,
    this.showAssessmentControls = true,
  });

  final HealthTab tab;
  final ({int low, int medium, int high, int none}) counts;
  final HealthRiskFilter filter;
  final ValueChanged<HealthRiskFilter> onStatTap;
  final ValueChanged<HealthRiskFilter> onChip;

  /// False hides the stat cards + chips even on the assessment tab (e.g. a
  /// Caretaker with no assigned sows has nothing to filter).
  final bool showAssessmentControls;

  @override
  Widget build(BuildContext context) {
    final onAssessment = tab == HealthTab.assessment;
    final withControls = onAssessment && showAssessmentControls;
    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: EdgeInsets.fromLTRB(16, 16, 16, withControls ? 20 : 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t(onAssessment ? 'healthPageTitle' : 'navCare'),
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
                : 'navCareSubtitle'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          if (withControls) ..._assessmentControls(context),
        ],
      ),
    );
  }

  List<Widget> _assessmentControls(BuildContext context) {
    final chips = healthRiskChips(context);
    return [
          const SizedBox(height: 20),
          Row(
            children: [
              _StatCard(
                riskLevel: 'low',
                count: counts.low,
                active: filter == HealthRiskFilter.low,
                onTap: () => onStatTap(HealthRiskFilter.low),
              ),
              const SizedBox(width: 12),
              _StatCard(
                riskLevel: 'medium',
                count: counts.medium,
                active: filter == HealthRiskFilter.medium,
                onTap: () => onStatTap(HealthRiskFilter.medium),
              ),
              const SizedBox(width: 12),
              _StatCard(
                riskLevel: 'high',
                count: counts.high,
                active: filter == HealthRiskFilter.high,
                onTap: () => onStatTap(HealthRiskFilter.high),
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

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.riskLevel,
    required this.count,
    required this.active,
    required this.onTap,
  });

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

/// White rounded empty-state card (icon + title + message).
class HealthEmptyState extends StatelessWidget {
  const HealthEmptyState({
    super.key,
    required this.titleKey,
    required this.messageKey,
    this.icon = Lucide.activity,
  });

  final String titleKey;
  final String messageKey;
  final LucideGlyph icon;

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
          LucideIcon(icon, size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            context.t(titleKey),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            context.t(messageKey),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class HealthErrorBox extends StatelessWidget {
  const HealthErrorBox({super.key, required this.message, required this.onRetry});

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

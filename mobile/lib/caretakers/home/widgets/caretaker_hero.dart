import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../i18n/t.dart';
import '../../../state/my_home_controller.dart';

/// Caretaker Home header — visually matches the Owner `HomeHero`
/// (`home/widgets/home_hero.dart`) exactly: white band, bottom border,
/// "Welcome back!" + live date/time, three bordered pastel stat cards. Stats
/// are Caretaker-specific (Assigned / Near Farrowing / Overdue) rather than
/// Owner's (In Gestation / Near Farrowing / Overdue).
class CaretakerHero extends StatelessWidget {
  const CaretakerHero({super.key, required this.now, required this.controller});

  final DateTime now;
  final MyHomeController controller;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 24),
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('welcomeBack'),
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            formatLongDate(now),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          Text(
            formatClockTime(now),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          const SizedBox(height: 20),
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: _StatCard(
                    value: controller.assignedCount,
                    label: context.t('assignedStatLabel'),
                    background: AppColors.emerald50,
                    border: AppColors.emerald100,
                    valueColor: AppColors.emerald700,
                    labelColor: AppColors.emerald600,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _StatCard(
                    value: controller.nearFarrowingCount,
                    label: context.t('nearFarrowing'),
                    background: AppColors.amber50,
                    border: AppColors.amber100,
                    valueColor: AppColors.amber700,
                    labelColor: AppColors.amber600,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _StatCard(
                    value: controller.overdueCount,
                    label: context.t('overdue'),
                    background: AppColors.red50,
                    border: AppColors.red100,
                    valueColor: AppColors.red700,
                    labelColor: AppColors.red600,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.value,
    required this.label,
    required this.background,
    required this.border,
    required this.valueColor,
    required this.labelColor,
  });

  final int value;
  final String label;
  final Color background;
  final Color border;
  final Color valueColor;
  final Color labelColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$value',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: valueColor,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            label,
            style: TextStyle(fontSize: 13, color: labelColor),
          ),
        ],
      ),
    );
  }
}

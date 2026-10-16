import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../state/breeding_controller.dart';
import 'gestation_lists.dart';

/// Home header — Mobile Figma content (the "Welcome back!" greeting + live
/// Philippine date/time and the In Gestation / Near Farrowing / Overdue stats)
/// rendered in the Web prototype's light theme: a white band with a bottom
/// border instead of the emerald hero, and three bordered pastel stat cards.
class HomeHero extends StatelessWidget {
  const HomeHero({super.key, required this.now, this.dueFilter, this.onStat});

  final DateTime now;

  /// The stat card that filters the list below (Near Farrowing / Overdue).
  final DueFilter? dueFilter;

  /// Tap a stat card: In Gestation shows all; Near Farrowing / Overdue show
  /// just those sows (tap again for all).
  final ValueChanged<DueFilter>? onStat;

  @override
  Widget build(BuildContext context) {
    final c = context.watch<BreedingController>();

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
          // `IntrinsicHeight` + `stretch` makes all three cards match the
          // tallest one, so "Near Farrowing" wrapping to two lines no longer
          // leaves the other two shorter. `Expanded` keeps them equal width
          // and responsive at any phone width.
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: _StatCard(
                    key: const Key('homeStat-all'),
                    onTap: onStat == null ? null : () => onStat!(DueFilter.all),
                    value: c.inGestationCount,
                    label: context.t('inGestation'),
                    background: AppColors.emerald50,
                    border: AppColors.emerald200,
                    valueColor: AppColors.emerald700,
                    labelColor: AppColors.emerald700,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _StatCard(
                    key: const Key('homeStat-near'),
                    active: dueFilter == DueFilter.near,
                    onTap: onStat == null ? null : () => onStat!(DueFilter.near),
                    value: c.nearFarrowingCount,
                    label: context.t('nearFarrowing'),
                    background: AppColors.amber50,
                    border: AppColors.amber200,
                    valueColor: AppColors.amber700,
                    labelColor: AppColors.amber700,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _StatCard(
                    key: const Key('homeStat-overdue'),
                    active: dueFilter == DueFilter.overdue,
                    onTap: onStat == null ? null : () => onStat!(DueFilter.overdue),
                    value: c.overdueCount,
                    label: context.t('overdue'),
                    background: AppColors.red50,
                    border: AppColors.red200,
                    valueColor: AppColors.red700,
                    labelColor: AppColors.red700,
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
    super.key,
    this.active = false,
    this.onTap,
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

  /// Picked as the list's filter — a stronger border in its colour.
  final bool active;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: background,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: active ? valueColor : border, width: 2),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: _statBody(),
      ),
    );
  }

  Widget _statBody() {
    return Container(
      padding: const EdgeInsets.all(16),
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
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: labelColor.withValues(alpha: 0.8)),
          ),
        ],
      ),
    );
  }
}

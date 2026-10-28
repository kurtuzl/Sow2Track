import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';

/// The Health page's tabs. Awaiting Check (bred, waiting for her pregnancy
/// check) and Open (between litters / needs rebreeding) are separate, so
/// they're never mixed up. Same as Web.
enum HealthStageTab { gestation, lactating, awaiting, open }

/// Which tab a sow is on: her stage, and for a sow not in gestation, whether
/// she's bred and waiting for her check ([assessStage] 'bred').
HealthStageTab healthTabOf(SowLifecycle stage, String assessStage) => switch (stage) {
  SowLifecycle.gestation => HealthStageTab.gestation,
  SowLifecycle.lactating => HealthStageTab.lactating,
  _ => assessStage == 'bred' ? HealthStageTab.awaiting : HealthStageTab.open,
};

/// Normal / Monitoring / Attention / Not assessed tallies for some rows.
({int low, int medium, int high, int none}) healthCounts(Iterable<String?> risks) {
  var low = 0, medium = 0, high = 0, none = 0;
  for (final r in risks) {
    switch (r) {
      case 'low':
        low++;
      case 'medium':
        medium++;
      case 'high':
        high++;
      default:
        none++;
    }
  }
  return (low: low, medium: medium, high: high, none: none);
}

/// "All (n) · In Gestation (n) · Awaiting Check (n) · After Farrowing (n) ·
/// Open (n)" (her cycle order — the same on every page) — which sows the Health page lists (same as Web). [stage] null =
/// All (the whole farm). Each tab shows its sows needing attention (red) and
/// monitoring (amber), so you see where the problems are without opening it.
class HealthStageFilter extends StatelessWidget {
  const HealthStageFilter({
    super.key,
    required this.stage,
    required this.counts,
    this.risk = const {},
    required this.onChanged,
  });

  final HealthStageTab? stage;

  /// How many sows on each tab.
  final Map<HealthStageTab, int> counts;

  /// Per tab: how many need attention / monitoring.
  final Map<HealthStageTab, ({int high, int medium})> risk;
  final ValueChanged<HealthStageTab?> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget badge(int n, Color bg, Color fg, Key key) => Container(
      key: key,
      margin: const EdgeInsets.only(left: 4),
      padding: const EdgeInsets.symmetric(horizontal: 5),
      constraints: const BoxConstraints(minWidth: 18),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        '$n',
        style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: fg),
      ),
    );

    Widget tab(HealthStageTab? s, String label, int count, Color? dot) {
      final on = stage == s;
      final r = s == null ? null : risk[s];
      final name = s?.name ?? 'all';
      return Material(
        color: on ? AppColors.white : Colors.transparent,
        borderRadius: BorderRadius.circular(10),
        elevation: on ? 1 : 0,
        child: InkWell(
          key: ValueKey('healthStage-$name'),
          borderRadius: BorderRadius.circular(10),
          onTap: () => onChanged(s),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (dot != null) ...[
                  Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: dot,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 6),
                ],
                Text(
                  '$label ($count)',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: on ? AppColors.neutral900 : AppColors.neutral500,
                  ),
                ),
                if (r != null && r.high > 0)
                  badge(
                    r.high,
                    AppColors.red100,
                    AppColors.red700,
                    Key('healthStage-$name-attention'),
                  ),
                if (r != null && r.medium > 0)
                  badge(
                    r.medium,
                    AppColors.amber100,
                    AppColors.amber800,
                    Key('healthStage-$name-monitoring'),
                  ),
              ],
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
      ),
      // Scrolls sideways when the tabs don't fit.
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            tab(
              null,
              context.t('allStagesTab'),
              counts.values.fold(0, (a, b) => a + b),
              null,
            ),
            const SizedBox(width: 4),
            tab(
              HealthStageTab.gestation,
              context.t('inGestation'),
              counts[HealthStageTab.gestation] ?? 0,
              AppColors.emerald500,
            ),
            const SizedBox(width: 4),
            tab(
              HealthStageTab.awaiting,
              context.t('awaitingCheckGroup'),
              counts[HealthStageTab.awaiting] ?? 0,
              AppColors.amber500,
            ),
            const SizedBox(width: 4),
            tab(
              HealthStageTab.lactating,
              context.t('lactatingSectionTitle'),
              counts[HealthStageTab.lactating] ?? 0,
              AppColors.pink500,
            ),
            const SizedBox(width: 4),
            tab(
              HealthStageTab.open,
              context.t('notInGestationSectionTitle'),
              counts[HealthStageTab.open] ?? 0,
              AppColors.blue500,
            ),
          ],
        ),
      ),
    );
  }
}

/// After Farrowing: the day of lactation and the weaning date, in place of
/// the gestation progress on a Health card.
class LactationProgress extends StatelessWidget {
  const LactationProgress({super.key, required this.lactation});

  final ({int day, int total, String weaningDate}) lactation;

  @override
  Widget build(BuildContext context) {
    final pct = lactation.total <= 0
        ? 0.0
        : (lactation.day / lactation.total).clamp(0, 1).toDouble();
    // One line: the bar, then "Day 3 of 37".
    return Row(
      children: [
        Expanded(
          child: ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: pct,
              minHeight: 8,
              backgroundColor: AppColors.neutral100,
              valueColor: const AlwaysStoppedAnimation<Color>(
                Color(0xFFEC4899),
              ),
            ),
          ),
        ),
        const SizedBox(width: 10),
        Text(
          context.t('dayXofY', {
            'day': lactation.day,
            'total': lactation.total,
          }),
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w500,
            color: Color(0xFFBE185D),
          ),
        ),
      ],
    );
  }
}

/// Not in Gestation: sows waiting for their pregnancy check first (she may be
/// pregnant), then Open (between litters). Same as Web.
List<T> waitingForCheckFirst<T>(List<T> rows, bool Function(T row) waiting) => [
  ...rows.where(waiting),
  ...rows.where((r) => !waiting(r)),
];

/// "WAITING FOR PREGNANCY CHECK (n)" / "OPEN (n)" above each group.
class NotInGestationGroupHeader extends StatelessWidget {
  const NotInGestationGroupHeader({
    super.key,
    required this.waiting,
    required this.count,
  });

  final bool waiting;
  final int count;

  @override
  Widget build(BuildContext context) {
    return Padding(
      key: Key(waiting ? 'healthGroup-waiting' : 'healthGroup-open'),
      padding: const EdgeInsets.only(bottom: 10),
      child: Text(
        '${context.t(waiting ? 'groupWaitingCheck' : 'groupOpenSows').toUpperCase()} ($count)',
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.4,
          color: AppColors.neutral500,
        ),
      ),
    );
  }
}

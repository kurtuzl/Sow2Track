import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';

/// "All (n) · In Gestation (n) · After Farrowing (n) · Not in Gestation (n)"
/// — which sows the Health page lists (same as Web). [stage] null = All (the
/// whole farm). Each stage shows its sows needing attention (red) and
/// monitoring (amber), so you see where the problems are without opening it.
/// Not in Gestation is [SowLifecycle.none].
class HealthStageFilter extends StatelessWidget {
  const HealthStageFilter({
    super.key,
    required this.stage,
    required this.gestationCount,
    required this.lactatingCount,
    this.otherCount = 0,
    this.risk = const {},
    required this.onChanged,
  });

  final SowLifecycle? stage;
  final int gestationCount;
  final int lactatingCount;
  final int otherCount;

  /// Per stage: how many need attention / monitoring.
  final Map<SowLifecycle, ({int high, int medium})> risk;
  final ValueChanged<SowLifecycle?> onChanged;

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

    Widget tab(SowLifecycle? s, String label, int count, Color? dot) {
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
              gestationCount + lactatingCount + otherCount,
              null,
            ),
            const SizedBox(width: 4),
            tab(
              SowLifecycle.gestation,
              context.t('inGestation'),
              gestationCount,
              AppColors.emerald500,
            ),
            const SizedBox(width: 4),
            tab(
              SowLifecycle.lactating,
              context.t('lactatingSectionTitle'),
              lactatingCount,
              const Color(0xFFEC4899),
            ),
            const SizedBox(width: 4),
            tab(
              SowLifecycle.none,
              context.t('otherStagesTab'),
              otherCount,
              AppColors.neutral400,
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

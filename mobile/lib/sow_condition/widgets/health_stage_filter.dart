import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';

/// "In Gestation (n) · After Farrowing (n) · Not in Gestation (n)" — which
/// sows the Health page lists, one stage at a time (same as Web). Not in
/// Gestation is [SowLifecycle.none].
class HealthStageFilter extends StatelessWidget {
  const HealthStageFilter({
    super.key,
    required this.stage,
    required this.gestationCount,
    required this.lactatingCount,
    this.otherCount = 0,
    required this.onChanged,
  });

  final SowLifecycle stage;
  final int gestationCount;
  final int lactatingCount;
  final int otherCount;
  final ValueChanged<SowLifecycle> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget tab(SowLifecycle s, String label, int count, Color dot) {
      final on = stage == s;
      return Expanded(
        child: Material(
          color: on ? AppColors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(10),
          elevation: on ? 1 : 0,
          child: InkWell(
            key: ValueKey('healthStage-${s.name}'),
            borderRadius: BorderRadius.circular(10),
            onTap: () => onChanged(s),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
                  ),
                  const SizedBox(width: 6),
                  Flexible(
                    child: Text(
                      '$label ($count)',
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: on ? AppColors.neutral900 : AppColors.neutral500,
                      ),
                    ),
                  ),
                ],
              ),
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
      child: Row(
        children: [
          tab(SowLifecycle.gestation, context.t('inGestation'), gestationCount, AppColors.emerald500),
          const SizedBox(width: 4),
          tab(SowLifecycle.lactating, context.t('lactatingSectionTitle'), lactatingCount, const Color(0xFFEC4899)),
          const SizedBox(width: 4),
          tab(SowLifecycle.none, context.t('otherStagesTab'), otherCount, AppColors.neutral400),
        ],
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
    final pct = lactation.total <= 0 ? 0.0 : (lactation.day / lactation.total).clamp(0, 1).toDouble();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                context.t('dayXofY', {'day': lactation.day, 'total': lactation.total}),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ),
            Text(
              context.t('weaningOnLabel', {'date': formatDate(lactation.weaningDate)}),
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: Color(0xFFBE185D),
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: pct,
            minHeight: 8,
            backgroundColor: AppColors.neutral100,
            valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFFEC4899)),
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
  const NotInGestationGroupHeader({super.key, required this.waiting, required this.count});

  final bool waiting;
  final int count;

  @override
  Widget build(BuildContext context) {
    return Padding(
      key: Key(waiting ? 'healthGroup-waiting' : 'healthGroup-open'),
      padding: const EdgeInsets.only(bottom: 10),
      child: Text(
        '${context.t(waiting ? 'groupWaitingCheck' : 'groupOpenSows').toUpperCase()} ($count)',
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: AppColors.neutral500),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/vaccination_timeline.dart';
import '../../home/widgets/litter_end_words.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Top of her After Farrowing / Piglets care once her litter has ended:
/// weaned (with "Weaned early · Day 24" before Day 30), or — all piglets
/// died / taken from her — "Weaning · Not needed" and what happened. Same as
/// Web's `LitterEndedLine`.
class LitterEndedLine extends StatelessWidget {
  const LitterEndedLine({
    super.key,
    required this.breeding,
    this.pigletsSold = false,
    this.onPigletsSold,
    this.onUndoPigletsSold,
    this.busy = false,
  });

  final Breeding breeding;

  /// Her weaned piglets were marked sold (their plans left: not needed).
  final bool pigletsSold;

  /// "Piglets sold" — weaned piglets sold (the Owner, while her care is open).
  final VoidCallback? onPigletsSold;
  final VoidCallback? onUndoPigletsSold;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final weanedOn = breeding.weanedOn ?? '';
    final farrowed = breeding.farrowingDate ?? '';
    if (weanedOn.isEmpty || farrowed.isEmpty) return const SizedBox.shrink();
    final date = context.fmtDate(weanedOn);
    final ended =
        breeding.litterEndReason == 'died' ||
        breeding.litterEndReason == 'gone' ||
        breeding.litterEndReason == 'fostered';

    if (!ended) {
      final day = vaxDaysBetween(farrowed, weanedOn);
      final early = day < plannedWeaningDays;
      return Container(
        key: const Key('careLitterEnded'),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: const BoxDecoration(
          border: Border(bottom: BorderSide(color: AppColors.neutral100)),
        ),
        child: Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const LucideIcon(
              Lucide.circleCheck,
              size: 16,
              color: AppColors.emerald600,
            ),
            Text(
              context.t('litterEndSummaryWeaned', {'date': date}),
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral700,
              ),
            ),
            if (breeding.weanedCount != null)
              Text(
                '· ${context.t('litterHistCount', {'n': breeding.weanedCount!, 'total': breeding.bornAlive ?? 0})}',
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.neutral500,
                ),
              ),
            if (early)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: AppColors.amber50,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.amber200),
                ),
                child: Text(
                  context.t('careWeanedEarly', {'day': day}),
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.amber800,
                  ),
                ),
              ),
            if (pigletsSold) ...[
              Container(
                key: const Key('litterPigletsSold'),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: AppColors.neutral50,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.neutral200),
                ),
                child: Text(
                  context.t('litterPigletsSoldOn'),
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral600,
                  ),
                ),
              ),
              if (onUndoPigletsSold != null)
                GestureDetector(
                  key: const Key('litterPigletsSoldUndo'),
                  onTap: busy ? null : onUndoPigletsSold,
                  child: Text(
                    context.t('litterPigletsSoldUndo'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral500,
                      decoration: TextDecoration.underline,
                    ),
                  ),
                ),
            ] else if (onPigletsSold != null)
              OutlinedButton(
                key: const Key('litterPigletsSoldButton'),
                onPressed: busy ? null : onPigletsSold,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.neutral600,
                  side: const BorderSide(color: AppColors.neutral200),
                  minimumSize: const Size(0, 30),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  textStyle: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                child: Text(context.t('litterPigletsSoldButton')),
              ),
          ],
        ),
      );
    }

    final what = [
      context.t(litterEndSummaryKey(breeding.litterEndReason), {'date': date}),
      litterEndDetails(context, breeding),
    ].where((s) => s.isNotEmpty).join(' · ');
    return Container(
      key: const Key('careLitterEnded'),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: const BoxDecoration(
        color: AppColors.neutral50,
        border: Border(bottom: BorderSide(color: AppColors.neutral100)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: LucideIcon(
              Lucide.circleMinus,
              size: 16,
              color: AppColors.neutral400,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: context.t('careWeaningNotNeeded'),
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral600,
                    ),
                  ),
                  TextSpan(text: ' — $what'),
                ],
              ),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ),
        ],
      ),
    );
  }
}

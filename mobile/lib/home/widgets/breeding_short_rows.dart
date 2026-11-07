import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/farrowing_result_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart'
    show plannedWeaningDays, vaxAddDays, vaxDaysBetween;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/pen_controls.dart';
import '../../shared/widgets/short_list.dart';
import '../../state/breeding_controller.dart';
import 'gestation_card.dart' show gestationTone;

// Each card's own colours. In Gestation uses the card's own gestationTone;
// the others are copies a test keeps the same as their cards.
/// AfterFarrowingCard: pink on track, amber weaning day, red late.
const _afterStrip = (
  onTrack: AppColors.pink500,
  today: AppColors.amber500,
  late: AppColors.red600,
);
const _afterBig = (
  onTrack: AppColors.pink700,
  today: AppColors.amber900,
  late: AppColors.red700,
);

/// AwaitingConfirmationCard's strip: amber waiting, red not pregnant.
const _awaitingStrip = AppColors.amber500;
const _rebreedStrip = AppColors.red500;

/// One short row: the card's coloured strip on the left, her name and pen,
/// her card's big number, and (In Gestation) her main button.
class _RowShell extends StatelessWidget {
  const _RowShell({
    required this.id,
    required this.sowId,
    required this.name,
    required this.strip,
    required this.big,
    required this.onOpen,
    this.action,
  });

  final String id;
  final String sowId;
  final String name;
  final Color strip;
  final Widget big;
  final VoidCallback onOpen;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: Key('breedingRow-$id'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              key: const Key('breedingRowStrip'),
              width: 4,
              color: strip,
            ),
            Expanded(
              child: InkWell(
                key: Key('breedingRowOpen-$id'),
                onTap: onOpen,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              name,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                            PenTag(
                              pen: sowPenOf(context, sowId),
                              farmHasPens: farmPensOf(context).isNotEmpty,
                            ),
                            const SizedBox(height: 2),
                            big,
                          ],
                        ),
                      ),
                      const RowChevron(),
                    ],
                  ),
                ),
              ),
            ),
            if (action != null)
              Padding(
                padding: const EdgeInsets.only(right: 10),
                child: Center(child: action),
              ),
          ],
        ),
      ),
    );
  }
}

/// In Gestation: strip and days to farrow as on her card; Farrowed works here.
class GestationShortRow extends StatelessWidget {
  const GestationShortRow({
    super.key,
    required this.breeding,
    required this.onOpen,
  });

  final Breeding breeding;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final daysLeft = context.read<BreedingController>().daysRemaining(breeding);
    final tone = gestationTone(daysLeft);
    return _RowShell(
      id: breeding.id,
      sowId: breeding.sowId,
      name: breeding.sowNumber,
      strip: tone.strip,
      big: Text.rich(
        key: const Key('breedingRowBig'),
        daysLeft > 0
            ? TextSpan(
                children: [
                  TextSpan(
                    text: '$daysLeft ',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  TextSpan(text: context.t('sowCardDaysToFarrow')),
                ],
              )
            : TextSpan(
                text: daysLeft == 0
                    ? context.t('sowCardFarrowToday')
                    : context.t('sowCardDaysLate', {'n': -daysLeft}),
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(fontSize: 13, color: tone.big),
      ),
      action: FilledButton(
        key: Key('breedingRowFarrowed-${breeding.id}'),
        onPressed: () => openFarrowingResultSheet(context, breeding),
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.emerald600,
          foregroundColor: AppColors.white,
          minimumSize: const Size(0, 34),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          textStyle: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w600,
          ),
        ),
        child: Text(context.t('farrowed')),
      ),
      onOpen: onOpen,
    );
  }
}

/// Awaiting Check / Needs Rebreeding: the card's amber (or red) strip and
/// her day. Tap: her card (Confirm pregnant / Not pregnant / Rebreed).
class AwaitingShortRow extends StatelessWidget {
  const AwaitingShortRow({
    super.key,
    required this.breeding,
    required this.onOpen,
  });

  final Breeding breeding;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final notPregnant = breeding.pregnancyStatus == Breeding.statusUnsuccessful;
    final day = context.read<BreedingController>().gestationDay(breeding);
    return _RowShell(
      id: breeding.id,
      sowId: breeding.sowId,
      name: breeding.sowNumber,
      strip: notPregnant ? _rebreedStrip : _awaitingStrip,
      big: Text(
        notPregnant
            ? context.t('stageNeedsRebreeding')
            : '${context.t('awaitingCheckGroup')} · ${context.t('sowCardDayN', {'day': day})}',
        key: const Key('breedingRowBig'),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w600,
          color: notPregnant ? AppColors.red700 : AppColors.amber800,
        ),
      ),
      onOpen: onOpen,
    );
  }
}

/// After Farrowing: the card's pink (amber weaning day, red late) strip and
/// days to weaning. Tap: her card (Record weaning).
class AfterFarrowingShortRow extends StatelessWidget {
  const AfterFarrowingShortRow({
    super.key,
    required this.breeding,
    required this.name,
    required this.onOpen,
  });

  final Breeding breeding;
  final String name;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final weaning = vaxAddDays(breeding.farrowingDate!, plannedWeaningDays);
    final daysToWeaning = vaxDaysBetween(todayString(), weaning);
    final late = daysToWeaning < 0;
    final today = daysToWeaning == 0;
    final strip = late
        ? _afterStrip.late
        : today
        ? _afterStrip.today
        : _afterStrip.onTrack;
    final big = late
        ? _afterBig.late
        : today
        ? _afterBig.today
        : _afterBig.onTrack;
    return _RowShell(
      id: breeding.id,
      sowId: breeding.sowId,
      name: name,
      strip: strip,
      big: Text.rich(
        key: const Key('breedingRowBig'),
        daysToWeaning > 0
            ? TextSpan(
                children: [
                  TextSpan(
                    text: '$daysToWeaning ',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  TextSpan(text: context.t('afDaysToWeaning')),
                ],
              )
            : TextSpan(
                text: today
                    ? context.t('afWeanToday')
                    : context.t('afWeaningLate', {'n': -daysToWeaning}),
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(fontSize: 13, color: big),
      ),
      onOpen: onOpen,
    );
  }
}

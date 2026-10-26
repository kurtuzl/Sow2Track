import 'package:flutter/material.dart';

import '../../core/motion.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart' show vaxDaysBetween;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/lucide_icons.dart';

/// No sow is pregnant longer than this many days after breeding.
const _maxGestationDay = 125;

/// What the Owner chose: 'still-pregnant' (the wrong sow — she hasn't
/// farrowed), 'other-date' (fix the date instead — nothing removed) or
/// 'not-farrowed' (with [lostDate]).
typedef RemoveFarrowingChoice = ({String outcome, String? lostDate});

/// "Something wrong with this record?" — shows the record, then asks what
/// happened, offering only what time allows ("I picked the wrong sow" only up
/// to Day 125; hidden after). Says what goes (the farrowing, her weaning) and
/// what stays (done litter care); the button says what it does. Null on
/// cancel. Same as Web's RemoveFarrowingModal.
Future<RemoveFarrowingChoice?> showRemoveFarrowingDialog(
  BuildContext context, {
  required Breeding breeding,
  required int doneLitterCare,
}) => showDialog<RemoveFarrowingChoice>(
  context: context,
  animationStyle: dialogAnimation,
  barrierColor: Colors.black.withValues(alpha: 0.6),
  builder: (_) => _RemoveFarrowingDialog(
    breeding: breeding,
    doneLitterCare: doneLitterCare,
  ),
);

class _RemoveFarrowingDialog extends StatefulWidget {
  const _RemoveFarrowingDialog({
    required this.breeding,
    required this.doneLitterCare,
  });

  final Breeding breeding;
  final int doneLitterCare;

  @override
  State<_RemoveFarrowingDialog> createState() => _RemoveFarrowingDialogState();
}

class _RemoveFarrowingDialogState extends State<_RemoveFarrowingDialog> {
  late final int _dayNow = vaxDaysBetween(
    widget.breeding.breedingDate,
    todayString(),
  );
  late final bool _canBePregnant = _dayNow <= _maxGestationDay;
  late String _outcome = _canBePregnant ? 'still-pregnant' : 'not-farrowed';
  String _lostDate = todayString();

  Widget _choice(String value, String title, String hint) {
    final selected = _outcome == value;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        key: Key('removeFarrowing-$value'),
        onTap: () => setState(() => _outcome = value),
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.fromLTRB(10, 10, 12, 10),
          decoration: BoxDecoration(
            color: selected ? AppColors.emerald50 : AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: selected ? AppColors.emerald600 : AppColors.neutral200,
              width: 2,
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                selected
                    ? Icons.radio_button_checked
                    : Icons.radio_button_unchecked,
                size: 18,
                color: selected ? AppColors.emerald600 : AppColors.neutral400,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    Text(
                      hint,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// A small capital heading over a short list (in the warn / ok boxes).
  Widget _boxList(String head, List<String> items, Color color) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        head.toUpperCase(),
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.5,
          color: color,
        ),
      ),
      for (final item in items)
        Text(
          '•  $item',
          style: TextStyle(fontSize: 12.5, height: 1.45, color: color),
        ),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final b = widget.breeding;
    final farrowed = b.farrowingDate ?? '';
    final total = b.totalBorn ?? 0;
    final removes = _outcome != 'other-date';
    return Dialog(
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: SingleChildScrollView(
        key: const Key('removeFarrowingDialog'),
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              context.t('fixFarrowingTitle'),
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
            Text(
              '${b.sowNumber}${b.breed.isEmpty ? '' : ' · ${b.breed}'}',
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
            // The record itself, so you know it's the right one.
            if (farrowed.isNotEmpty) ...[
              const SizedBox(height: 12),
              Container(
                key: const Key('removeFarrowingRecordLine'),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.neutral50,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.neutral100),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 30,
                      height: 30,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: AppColors.emerald50,
                        borderRadius: BorderRadius.circular(9),
                      ),
                      child: const LucideIcon(
                        Lucide.piggyBank,
                        size: 16,
                        color: AppColors.emerald600,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        context.t('fixFarrowingRecordLine', {
                          'date': formatDate(farrowed),
                          'total': total,
                          'alive': b.bornAlive ?? 0,
                        }),
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.neutral700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 12),
            Text(
              context.t('fixFarrowingWhat'),
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral800,
              ),
            ),
            const SizedBox(height: 8),
            // Past Day 125 she can't still be pregnant: the choice isn't shown.
            if (_canBePregnant)
              _choice(
                'still-pregnant',
                context.t('fixWrongSow'),
                context.t('fixWrongSowHint', {
                  'sow': b.sowNumber,
                  'date': formatDate(b.expectedFarrowingDate),
                }),
              ),
            _choice(
              'other-date',
              context.t('removeOutcomeOtherDate'),
              context.t('fixOtherDateHint'),
            ),
            _choice(
              'not-farrowed',
              context.t('removeOutcomeNotFarrowed'),
              context.t('removeOutcomeNotFarrowedHint'),
            ),
            if (_outcome == 'not-farrowed') ...[
              const SizedBox(height: 4),
              DateField(
                label: context.t('removeOutcomeLostDate'),
                value: _lostDate,
                minDate: b.breedingDate,
                maxDate: todayString(),
                onChanged: (v) => setState(() => _lostDate = v),
              ),
            ],
            const SizedBox(height: 10),
            Container(
              key: Key(
                removes ? 'removeFarrowingWarns' : 'removeFarrowingNothing',
              ),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: removes ? AppColors.amber50 : AppColors.emerald50,
                borderRadius: BorderRadius.circular(11),
                border: Border.all(
                  color: removes ? AppColors.amber200 : AppColors.emerald100,
                ),
              ),
              child: removes
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _boxList(context.t('fixWillRemove'), [
                          if (farrowed.isNotEmpty)
                            context.t('fixRemoveFarrowing', {
                              'date': formatDate(farrowed),
                              'total': total,
                            }),
                          if ((b.weanedOn ?? '').isNotEmpty)
                            context.t('fixRemoveWeaning', {
                              'date': formatDate(b.weanedOn!),
                            }),
                        ], AppColors.amber800),
                        if (widget.doneLitterCare > 0) ...[
                          const SizedBox(height: 6),
                          _boxList(context.t('fixStays'), [
                            context.t('fixLitterCareStays', {
                              'n': widget.doneLitterCare,
                            }),
                          ], AppColors.amber800),
                        ],
                      ],
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('fixNothingRemoved').toUpperCase(),
                          style: const TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.5,
                            color: AppColors.emerald800,
                          ),
                        ),
                        Text(
                          context.t('fixNothingRemovedBody'),
                          style: const TextStyle(
                            fontSize: 12.5,
                            height: 1.45,
                            color: AppColors.emerald800,
                          ),
                        ),
                      ],
                    ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    key: const Key('removeFarrowingYes'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: removes
                          ? AppColors.red600
                          : AppColors.emerald600,
                    ),
                    onPressed: () => Navigator.pop<RemoveFarrowingChoice>(
                      context,
                      (
                        outcome: _outcome,
                        lostDate: _outcome == 'not-farrowed' ? _lostDate : null,
                      ),
                    ),
                    child: Text(
                      context.t(
                        removes
                            ? 'fixRemoveRecord'
                            : 'removeOutcomeFixDateButton',
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
              ],
            ),
            if (removes) ...[
              const SizedBox(height: 8),
              Text(
                context.t(
                  _outcome == 'still-pregnant'
                      ? 'fixAfterWrongSow'
                      : 'fixAfterNotFarrowed',
                ),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral500,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

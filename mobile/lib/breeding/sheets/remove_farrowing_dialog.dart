import 'package:flutter/material.dart';
import '../../core/motion.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart' show vaxDaysBetween;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/form_notes.dart';

/// No sow is pregnant longer than this many days after breeding.
const _maxGestationDay = 125;

/// What the Owner chose: 'still-pregnant', 'other-date' (fix the date
/// instead — nothing removed) or 'not-farrowed' (with [lostDate]).
typedef RemoveFarrowingChoice = ({String outcome, String? lostDate});

/// "Recorded on the wrong sow? Remove this record" — first asks what is true
/// for her now, and only offers what time allows (still pregnant only up to
/// Day 125). Says what goes with it (her weaning) and what stays (done
/// litter care). Null on cancel. Same as Web's RemoveFarrowingModal.
Future<RemoveFarrowingChoice?> showRemoveFarrowingDialog(
  BuildContext context, {
  required Breeding breeding,
  required int doneLitterCare,
}) => showDialog<RemoveFarrowingChoice>(
  context: context,
  animationStyle: dialogAnimation,
  barrierColor: Colors.black.withValues(alpha: 0.6),
  builder: (_) => _RemoveFarrowingDialog(breeding: breeding, doneLitterCare: doneLitterCare),
);

class _RemoveFarrowingDialog extends StatefulWidget {
  const _RemoveFarrowingDialog({required this.breeding, required this.doneLitterCare});

  final Breeding breeding;
  final int doneLitterCare;

  @override
  State<_RemoveFarrowingDialog> createState() => _RemoveFarrowingDialogState();
}

class _RemoveFarrowingDialogState extends State<_RemoveFarrowingDialog> {
  late final int _dayNow = vaxDaysBetween(widget.breeding.breedingDate, todayString());
  late final bool _canBePregnant = _dayNow <= _maxGestationDay;
  late String _outcome = _canBePregnant ? 'still-pregnant' : 'not-farrowed';
  String _lostDate = todayString();

  Widget _choice(String value, String title, String hint, {bool disabled = false}) {
    final selected = _outcome == value;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        key: Key('removeFarrowing-$value'),
        onTap: disabled ? null : () => setState(() => _outcome = value),
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.fromLTRB(10, 10, 12, 10),
          decoration: BoxDecoration(
            color: selected ? AppColors.emerald50 : AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: disabled
                  ? AppColors.neutral100
                  : selected
                  ? AppColors.emerald600
                  : AppColors.neutral200,
              width: 2,
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                selected ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                size: 18,
                color: disabled
                    ? AppColors.neutral300
                    : selected
                    ? AppColors.emerald600
                    : AppColors.neutral400,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: disabled ? AppColors.neutral400 : AppColors.neutral900,
                      ),
                    ),
                    Text(hint, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.breeding;
    final warns = [
      if ((b.weanedOn ?? '').isNotEmpty) context.t('removeWeaningGoes', {'date': formatDate(b.weanedOn!)}),
      if (widget.doneLitterCare > 0) context.t('removeLitterCareStays', {'n': widget.doneLitterCare}),
    ];
    final fixDate = _outcome == 'other-date';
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
              context.t('removeFarrowingTitle'),
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
            const SizedBox(height: 4),
            Text(
              context.t('removeFarrowingWhatTrue', {'sow': b.sowNumber}),
              style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
            ),
            const SizedBox(height: 12),
            _choice(
              'still-pregnant',
              context.t('removeOutcomeStillPregnant'),
              _canBePregnant
                  ? context.t('removeOutcomeStillPregnantHint', {'date': formatDate(b.expectedFarrowingDate)})
                  : context.t('removeOutcomeTooLate', {'day': _dayNow}),
              disabled: !_canBePregnant,
            ),
            _choice('other-date', context.t('removeOutcomeOtherDate'), context.t('removeOutcomeOtherDateHint')),
            _choice('not-farrowed', context.t('removeOutcomeNotFarrowed'), context.t('removeOutcomeNotFarrowedHint')),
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
            if (!fixDate && warns.isNotEmpty) ...[
              const SizedBox(height: 10),
              FieldNote(
                key: const Key('removeFarrowingWarns'),
                tone: NoteTone.warn,
                text: warns.map((w) => '• $w').join('\n'),
              ),
            ],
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
                      backgroundColor: fixDate ? AppColors.emerald600 : AppColors.red600,
                    ),
                    onPressed: () => Navigator.pop<RemoveFarrowingChoice>(context, (
                      outcome: _outcome,
                      lostDate: _outcome == 'not-farrowed' ? _lostDate : null,
                    )),
                    child: Text(
                      context.t(fixDate ? 'removeOutcomeFixDateButton' : 'removeFarrowingRecord'),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

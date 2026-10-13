import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../state/breeding_controller.dart';
import '../../state/vaccination_controller.dart';

/// "Pregnancy lost?" on a confirmed card — she came back into heat or
/// aborted before farrowing (`POST /api/breedings/:id/lost`). Kept as a
/// failed breeding (she moves to Needs Rebreeding), never deleted. Same as
/// Web's PregnancyLostModal.
Future<void> openPregnancyLostSheet(BuildContext context, Breeding breeding) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('pregnancyLostTitle', {'sow': breeding.sowNumber}),
    child: _PregnancyLostForm(breeding: breeding),
  );
}

const _choices = ['returned-to-heat', 'aborted', 'other'];

class _PregnancyLostForm extends StatefulWidget {
  const _PregnancyLostForm({required this.breeding});

  final Breeding breeding;

  @override
  State<_PregnancyLostForm> createState() => _PregnancyLostFormState();
}

class _PregnancyLostFormState extends State<_PregnancyLostForm> {
  String _lostDate = todayString();
  String? _reason;
  bool _saving = false;

  Future<void> _save() async {
    final reason = _reason;
    if (reason == null) return;
    setState(() => _saving = true);
    final vax = readVaxController<VaccinationController>(context);
    try {
      await context.read<BreedingController>().markLost(
            widget.breeding.id,
            lostDate: _lostDate,
            reason: reason,
          );
      // Her open plans for this pregnancy are gone.
      await vax?.load(silent: true);
      if (vax != null && vax is! MyVaccinationController) await vax.loadPreviousPlans();
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('pregnancyLostToast', {'sow': widget.breeding.sowNumber}));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      key: const Key('pregnancyLostSheet'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('pregnancyLostHint'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 16),
        DateField(
          label: context.t('pregnancyLostDate'),
          value: _lostDate,
          enabled: !_saving,
          minDate: widget.breeding.breedingDate,
          maxDate: todayString(),
          onChanged: (v) => setState(() => _lostDate = v),
        ),
        const SizedBox(height: 16),
        Text(
          context.t('pregnancyLostReason'),
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        const SizedBox(height: 6),
        RadioGroup<String>(
          groupValue: _reason,
          onChanged: (v) {
            if (!_saving) setState(() => _reason = v);
          },
          child: Column(
            children: [
              for (final value in _choices)
                RadioListTile<String>(
                  key: Key('lostReason-$value'),
                  value: value,
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  activeColor: AppColors.red600,
                  title: Text(context.t(lostReasonKeys[value]!)),
                ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _saving ? null : () => Navigator.of(context).pop(),
                child: Text(context.t('cancel')),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: ElevatedButton(
                key: const Key('pregnancyLostSave'),
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.red600),
                onPressed: _saving || _reason == null ? null : _save,
                child: Text(context.t('markPregnancyLost')),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

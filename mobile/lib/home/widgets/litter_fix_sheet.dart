import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart'
    show readVaxController;
import '../../state/breeding_controller.dart';
import '../../state/vaccination_controller.dart';
import 'litter_end_sheet.dart';
import 'litter_end_words.dart';

/// "Fix litter record" — like the farrowing fix: change what happened / the
/// date (the same window, filled in), or remove it (her litter is open again
/// and her Weaning plan comes back). Same as Web's `LitterFixDialog`.
Future<void> openLitterFixSheet(
  BuildContext context, {
  required Breeding breeding,
  required String sowTag,
}) async {
  final date = context.fmtDateRead(breeding.weanedOn!);
  final what = context.tRead(litterEndSummaryKey(breeding.litterEndReason), {
    'date': date,
  });
  final choice = await showAppBottomSheet<String>(
    context,
    title: context.tRead('litterFixTitle'),
    child: _FixChoice(what: what),
  );
  if (choice == null || !context.mounted) return;
  final breedings = context.read<BreedingController>();
  final vax = readVaxController<VaccinationController>(context);
  try {
    if (choice == 'remove') {
      await breedings.clearWeaning(breeding.id);
      await vax?.load(silent: true);
      if (context.mounted) {
        showSnack(context, context.tRead('litterFixRemoved'));
      }
      return;
    }
    final picked = await openLitterEndSheet(
      context,
      breeding: breeding,
      sowTag: sowTag,
      initial: true,
    );
    if (picked == null || !context.mounted) return;
    await breedings.recordWeaning(
      breeding.id,
      picked.weanedOn,
      reason: picked.reason,
      weanedCount: picked.weanedCount,
      why: picked.why,
      note: picked.note,
    );
    await vax?.load(silent: true);
    if (context.mounted) {
      showSnack(context, context.tRead('litterEndRecorded'));
    }
  } catch (error) {
    if (!context.mounted) return;
    final message = describeError(error);
    showSnack(
      context,
      message.isEmpty ? context.tRead('couldNotRecordWeaning') : message,
      isError: true,
    );
  }
}

class _FixChoice extends StatefulWidget {
  const _FixChoice({required this.what});
  final String what;
  @override
  State<_FixChoice> createState() => _FixChoiceState();
}

class _FixChoiceState extends State<_FixChoice> {
  String _choice = 'change';

  @override
  Widget build(BuildContext context) {
    Widget option(String value, String label, String hint) {
      final on = _choice == value;
      return InkWell(
        key: Key('litterFix-$value'),
        onTap: () => setState(() => _choice = value),
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
          decoration: BoxDecoration(
            color: on ? AppColors.emerald50 : AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: on ? AppColors.emerald500 : AppColors.neutral200,
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                on ? Icons.radio_button_checked : Icons.radio_button_off,
                size: 18,
                color: on ? AppColors.emerald600 : AppColors.neutral400,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: on ? FontWeight.w600 : FontWeight.w400,
                        color: on ? AppColors.emerald900 : AppColors.neutral700,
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
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.neutral200),
          ),
          child: Text(
            context.t('litterFixSaved', {'what': widget.what}),
            style: const TextStyle(fontSize: 13, color: AppColors.neutral700),
          ),
        ),
        const SizedBox(height: 12),
        option(
          'change',
          context.t('litterFixChange'),
          context.t('litterFixChangeHint'),
        ),
        const SizedBox(height: 8),
        option(
          'remove',
          context.t('litterFixRemove'),
          context.t('litterFixRemoveHint'),
        ),
        const SizedBox(height: 16),
        PrimaryButton(
          key: const Key('litterFixContinue'),
          label: context.t('litterFixContinue'),
          onPressed: () => Navigator.of(context).pop(_choice),
        ),
      ],
    );
  }
}

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';

/// "Record as done" for an ended cycle's open plan: asks the day it was done
/// (starts on its planned day, never in the future). Returns the day, or null
/// when closed. Same as Web's `RecordDoneModal`.
/// [weaning]: her Weaning — asks the day her piglets were weaned (from
/// [minDate], the day after she farrowed).
Future<String?> showRecordDoneSheet(
  BuildContext context,
  VaccinationRecord r, {
  bool weaning = false,
  String? minDate,
}) {
  final today = todayString();
  var date = (r.scheduledDate ?? '').isNotEmpty && r.scheduledDate!.compareTo(today) <= 0 ? r.scheduledDate! : today;
  return showAppBottomSheet<String>(
    context,
    title: weaning
        ? context.tRead('weaningWhenTitle')
        : context.tRead('vaxRecordAsDoneTitle', {'name': r.name}),
    child: StatefulBuilder(
      builder: (context, setSheet) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.t(weaning ? 'weaningHint' : 'vaxRecordAsDoneHint'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
          ),
          const SizedBox(height: 16),
          DateField(
            label: context.t(weaning ? 'weanedOnLabel' : 'vaxRecordAsDoneDate'),
            value: date,
            maxDate: today,
            minDate: minDate,
            onChanged: (v) => setSheet(() => date = v),
          ),
          const SizedBox(height: 20),
          PrimaryButton(
            key: const Key('vaxRecordDoneSave'),
            label: context.t(weaning ? 'recordWeaningButton' : 'vaxRecordAsDone'),
            onPressed: () => Navigator.of(context).pop(date),
          ),
        ],
      ),
    ),
  );
}

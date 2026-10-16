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
Future<String?> showRecordDoneSheet(BuildContext context, VaccinationRecord r) {
  final today = todayString();
  var date = (r.scheduledDate ?? '').isNotEmpty && r.scheduledDate!.compareTo(today) <= 0 ? r.scheduledDate! : today;
  return showAppBottomSheet<String>(
    context,
    title: context.tRead('vaxRecordAsDoneTitle', {'name': r.name}),
    child: StatefulBuilder(
      builder: (context, setSheet) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.t('vaxRecordAsDoneHint'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
          ),
          const SizedBox(height: 16),
          DateField(
            label: context.t('vaxRecordAsDoneDate'),
            value: date,
            maxDate: today,
            onChanged: (v) => setSheet(() => date = v),
          ),
          const SizedBox(height: 20),
          PrimaryButton(
            key: const Key('vaxRecordDoneSave'),
            label: context.t('vaxRecordAsDone'),
            onPressed: () => Navigator.of(context).pop(date),
          ),
        ],
      ),
    ),
  );
}

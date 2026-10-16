import 'package:flutter/material.dart';

import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/snack.dart';
import '../state/pregnancy_check_controller.dart';
import 'heat_check_sheet.dart';
import 'pregnancy_check_panel.dart' show HeatCheckInput;

/// "Record heat check" for THIS sow, right where you are (the calendar) —
/// not a jump to a list where you'd have to find her again. The sheet's
/// title names her. Recording completes her Heat Check task (server-side);
/// [onRecorded] refreshes the screen's tasks. Same as Web's calendar.
Future<void> recordHeatCheckFor(
  BuildContext context, {
  required Breeding breeding,
  required PregnancyCheckController checks,
  Future<void> Function()? onRecorded,
}) async {
  final input = await showAppBottomSheet<HeatCheckInput>(
    context,
    title: '${context.tRead('recordHeatCheck')} · ${breeding.sowNumber}',
    child: HeatCheckSheet(breedingDate: breeding.breedingDate),
  );
  if (input == null || !context.mounted) return;
  try {
    await checks.record(
      breeding.id,
      method: input.method,
      result: input.result,
      checkDate: input.checkDate,
      notes: input.notes,
    );
    if (!context.mounted) return;
    showSnack(context, context.tRead('heatCheckSaved'));
    await onRecorded?.call();
  } catch (error) {
    if (context.mounted) {
      showSnack(context, describeError(error), isError: true);
    }
  }
}

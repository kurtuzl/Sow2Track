import 'package:flutter/material.dart';

import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/snack.dart';
import '../state/pregnancy_check_controller.dart';
import 'heat_check_sheet.dart';
import 'pregnancy_check_panel.dart' show HeatCheckInput;
import '../core/date_utils.dart';

import '../shared/widgets/highlight_frame.dart';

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
  // Her checks: one record per day, one "No heat" per heat check — after a
  // "No heat" it's "Saw heat?" (the sheet says so).
  final mine = attemptChecks(checks.checks, breeding.id, breeding.breedingDate);
  final saw = sawHeatOf(breeding.breedingDate, mine, todayString());
  final input = await showAppBottomSheet<HeatCheckInput>(
    context,
    title: '${context.tRead(saw != null ? 'sawHeatButton' : 'recordHeatCheck')} · ${breeding.sowNumber}',
    child: HeatCheckSheet(breedingDate: breeding.breedingDate, checks: mine),
  );
  if (input == null || !context.mounted) return;
  try {
    final saved = await checks.record(
      breeding.id,
      method: input.method,
      result: input.result,
      checkDate: input.checkDate,
      notes: input.notes,
    );
    if (!context.mounted) return;
    // Undo right after saving (5 minutes; the server checks the time).
    final overlay = Overlay.of(context, rootOverlay: true);
    final undone = context.tRead('heatUndone');
    showSnack(
      context,
      context.tRead('heatCheckSaved'),
      actionLabel: context.tRead('heatUndoShort'),
      onAction: () async {
        try {
          await checks.remove(saved.id);
          showSnackIn(overlay, undone);
          await onRecorded?.call();
        } catch (error) {
          if (context.mounted) showSnack(context, heatCheckErrorText(context, error), isError: true);
        }
      },
    );
    JustDone.mark([JustDone.sow(breeding.sowId)], context.tRead('flashSaved'));
    await onRecorded?.call();
  } catch (error) {
    if (context.mounted) {
      showSnack(context, heatCheckErrorText(context, error), isError: true);
    }
  }
}

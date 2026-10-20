import 'package:flutter/material.dart';

import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/snack.dart';
import '../state/pregnancy_check_controller.dart';
import 'heat_check_sheet.dart';
import 'pregnancy_check_panel.dart' show HeatCheckInput;
import '../shared/widgets/already_checked_dialog.dart';
import '../core/date_utils.dart';
import '../state/auth_controller.dart';

import 'package:provider/provider.dart';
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
  // Someone already checked her today: ask before a second one.
  final today = todayString();
  final todays = checks.checks
      .where((c) => c.breedingId == breeding.id && c.checkDate == today)
      .lastOrNull;
  if (todays != null) {
    final uid = context.read<AuthController?>()?.uid;
    final ok = await confirmAlreadyCheckedToday(
      context,
      sow: breeding.sowNumber,
      byName: todays.checkedByName,
      byMe: uid != null && todays.checkedByUid == uid,
      heat: true,
    );
    if (!ok || !context.mounted) return;
  }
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
    JustDone.mark([JustDone.sow(breeding.sowId)], context.tRead('flashSaved'));
    await onRecorded?.call();
  } catch (error) {
    if (context.mounted) {
      showSnack(context, describeError(error), isError: true);
    }
  }
}

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'confirm_dialog.dart';
import 'lucide_icons.dart';

/// "Already checked today" — asked before a second heat check / health
/// check of the same sow on the same day (any caretaker can record now, so
/// two people may check her). True = record another anyway.
Future<bool> confirmAlreadyCheckedToday(
  BuildContext context, {
  required String sow,
  required String byName,
  required bool byMe,
  required bool heat,
}) => showConfirmDialog(
  context,
  icon: Lucide.circleAlert,
  iconColor: AppColors.amber600,
  iconBackground: AppColors.amber100,
  title: context.tRead('alreadyCheckedTitle'),
  message: context.tRead(
    heat
        ? (byMe ? 'alreadyCheckedHeatYou' : 'alreadyCheckedHeatBody')
        : (byMe ? 'alreadyCheckedHealthYou' : 'alreadyCheckedHealthBody'),
    {'sow': sow, 'name': byName.isEmpty ? '—' : byName},
  ),
  confirmLabel: context.tRead('recordAnotherAnyway'),
  confirmColor: AppColors.emerald600,
);

/// "Next check is planned" — asked before checking a sow whose planned
/// health check isn't due yet. That check stays. [byName] null = mine.
/// True = check her now anyway.
Future<bool> confirmCheckPlanned(
  BuildContext context, {
  required String sow,
  required String date,
  required String? byName,
}) => showConfirmDialog(
  context,
  icon: Lucide.calendarClock,
  iconColor: AppColors.amber600,
  iconBackground: AppColors.amber100,
  title: context.tRead('plannedCheckTitle'),
  message:
      '${byName == null ? context.tRead('plannedCheckYou', {'sow': sow, 'date': date}) : context.tRead('plannedCheckBody', {'sow': sow, 'date': date, 'name': byName})} '
      '${context.tRead('plannedCheckStays')}',
  confirmLabel: context.tRead('checkNowAnyway'),
  confirmColor: AppColors.emerald600,
);

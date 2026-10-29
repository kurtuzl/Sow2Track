import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';

import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../state/breeding_controller.dart';

/// Which heat check a task due on [dueDate] is for: Day 38 on = the 2nd
/// (same as the server and Web).
int heatRoundOfDue(String breedingDate, String dueDate) =>
    checkDayOf(breedingDate, dueDate) >= secondWindowFrom ? 2 : 1;

/// "1st heat check - Bella" / "2nd heat check - Bella". Same as Web.
String heatTaskTitle(BuildContext context, String sow, int round) =>
    context.tRead('heatCheckTaskRoundTitle', {
      'round': context.tRead(round == 2 ? 'heatRowSecond' : 'heatRowFirst'),
      'sow': sow,
    });

/// The same, for a task due on [dueDate] for the sow [sowId] (her waiting
/// breeding decides the heat check; none known: the 1st).
String heatTaskTitleForSow(
  BuildContext context,
  String sowId,
  String sow,
  String dueDate,
) {
  final bred = context
      .read<BreedingController?>()
      ?.pendingBreedings
      .where(
        (b) => b.sowId == sowId && b.pregnancyStatus == Breeding.statusPending,
      )
      .firstOrNull;
  return heatTaskTitle(
    context,
    sow,
    bred == null ? 1 : heatRoundOfDue(bred.breedingDate, dueDate),
  );
}

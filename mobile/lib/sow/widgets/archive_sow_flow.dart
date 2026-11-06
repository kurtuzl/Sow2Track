import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../shared/widgets/snack.dart';
import '../../state/breeding_controller.dart';
import '../../state/sow_controller.dart';
import 'archive_piglets_sheet.dart';
import 'archive_sow_dialog.dart';

/// Archive [sow]: her Archive window (and, nursing, where her piglets went),
/// then archived. Used on her page and right on a gestation card ("Sow
/// died?", [preset] 'died'), so the farmer stays where they were. Returns
/// how to take it all back (Undo: Restore, and her litter's end), or null
/// when cancelled / it failed. Same as Web's ArchiveSowDialog.
Future<Future<void> Function()?> archiveSowFlow(
  BuildContext context,
  Sow sow, {
  String? preset,
}) async {
  final breedingsCtl = context.read<BreedingController>();
  final sowsCtl = context.read<SowController>();
  // Pregnant / waiting for her check: archiving ends it — say so.
  final active = breedingsCtl.breedings
      .where(
        (b) =>
            b.sowId == sow.id &&
            !b.completed &&
            b.pregnancyStatus != Breeding.statusUnsuccessful,
      )
      .firstOrNull;
  final String? warning;
  if (active == null) {
    warning = null;
  } else if (active.pregnancyStatus == Breeding.statusPending) {
    warning = context.tRead('archivePendingWarning', {'sow': sow.tagId});
  } else {
    warning = context.tRead('archivePregnantWarning', {
      'sow': sow.tagId,
      'n': breedingsCtl.gestationDay(active),
    });
  }
  // Nursing: what happened to her piglets — her litter ends first (the day
  // she left).
  final nursing = breedingsCtl.breedings
      .where(
        (b) =>
            b.sowId == sow.id &&
            b.completed &&
            b.farrowingDate != null &&
            (b.weanedOn ?? '').isEmpty,
      )
      .firstOrNull;
  // The day she left: never before she was added, nor before she farrowed.
  final added = sow.createdAt == null ? null : dateString(nowInManila(sow.createdAt));
  final earliest = ([?added, ?nursing?.farrowingDate]..sort()).lastOrNull;
  // "Why is she leaving?" — Archive waits for an answer.
  final choice = await showArchiveSowDialog(
    context,
    warning: warning,
    initialReason: preset,
    hasCaretaker: (sow.assignedTo ?? '').isNotEmpty,
    minDate: earliest,
  );
  if (choice == null || !context.mounted) return null;
  final reason = choice.reason;
  String? piglets;
  if (nursing != null) {
    piglets = await showArchivePigletsSheet(
      context,
      reason: reason,
      piglets: nursing.bornAlive ?? 0,
      day: vaxDaysBetween(nursing.farrowingDate!, todayString()).clamp(0, 999),
    );
    if (piglets == null || !context.mounted) return null;
  }
  final litterEnded = nursing != null && piglets != null;
  try {
    if (litterEnded) {
      await breedingsCtl.recordWeaning(
        nursing.id,
        choice.leftOn,
        reason: piglets == 'died' ? 'died' : 'fostered',
        takenTo: piglets == 'died' ? null : piglets,
        why: reason == 'died' ? 'sow-died' : null,
      );
    }
    await sowsCtl.archiveSow(
      sow.id,
      reason: reason,
      note: choice.note,
      leftOn: choice.leftOn,
      why: choice.why,
    );
    await breedingsCtl.load(silent: true);
  } catch (error) {
    if (context.mounted) {
      showSnack(context, describeError(error), isError: true);
    }
    return null;
  }
  // Undo: Restore brings everything back (pregnancy, plans, tasks,
  // caretaker); her litter's end is taken back too.
  return () async {
    await sowsCtl.restoreSow(sow.id);
    if (litterEnded) await breedingsCtl.clearWeaning(nursing.id);
    await breedingsCtl.load(silent: true);
  };
}

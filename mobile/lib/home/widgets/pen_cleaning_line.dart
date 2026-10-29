import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/card_info_row.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/snack.dart';
import '../../state/vaccination_controller.dart';

/// Who does her pen work when it isn't the viewer: the caretaker who
/// farrows her, by name ("Kurt does this").
String penDoerName(BuildContext context, Breeding breeding) {
  final name = breeding.farrowingCaretakerName ?? '';
  return name.isEmpty ? context.t('caretakerRoleWord') : name;
}

/// Her pen cleaning — planned automatically with the pen move (10 days
/// before farrowing), one row above it, same look. Same as Web:
///   Pen cleaning / Clean her pen Dec 22 · in 67 days   [Mark as cleaned]
///   Pen cleaning / Clean her pen today                 [Mark as cleaned]
///   Pen cleaning / Cleaned Dec 22                      [Undo]
///   Pen cleaning / Not planned                         [Add]  (confirmed before it was automatic)
///   Pen cleaning / Not cleaned — she was moved          (moved before it was done)
/// Always shown, so every card has the same rows.
class PenCleaningLine extends StatelessWidget {
  const PenCleaningLine({
    super.key,
    required this.vax,
    required this.breeding,
    this.canAdd = true,
    this.canMark = true,
  });

  final VaccinationController? vax;
  final Breeding breeding;

  /// "Not planned · Add" — the Owner's card only (the Owner plans care).
  final bool canAdd;

  /// Mark as cleaned / Undo — whoever farrows her (a caretaker's card: only
  /// when the Owner handed her farrowing to them).
  final bool canMark;

  Future<void> _run(
    BuildContext context,
    Future<void> Function() action,
    String doneKey,
  ) async {
    try {
      await action();
      if (context.mounted) showSnack(context, context.tRead(doneKey));
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  /// A sow confirmed before it was planned automatically: add it (10 days
  /// before farrowing, or today if that passed).
  Future<void> _add(BuildContext context, VaccinationController controller) {
    final day = vaxAddDays(
      breeding.expectedFarrowingDate,
      -penCleaningDaysBefore,
    );
    final today = todayString();
    return _run(context, () async {
      final created = await controller.api.create(
        breedingId: breeding.id,
        sowId: breeding.sowId,
        type: VaccinationRecord.typeSow,
        category: VaccinationRecord.categoryPractice,
        name: penCleaningName,
        timingKey: penCleaningKey,
        scheduledDate: day.compareTo(today) < 0 ? today : day,
      );
      controller.upsertLocal(created);
    }, 'penCleanAddedToast');
  }

  @override
  Widget build(BuildContext context) {
    final controller = vax;
    if (controller == null) return const SizedBox.shrink();
    final pen = penTransferOf(controller.records, breeding.id);
    final penMoved = pen?.completed ?? false;
    final record = penCleaningOf(controller.records, breeding.id);
    String short(String d) =>
        context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');

    if (record == null) {
      // Planned by itself for a pregnancy confirmed now; Add for older
      // ones, while it can still be done before her move.
      final lastDay = vaxAddDays(
        breeding.expectedFarrowingDate,
        -penCleaningLastDayBefore,
      );
      final canAddNow = !penMoved && canAdd && todayString().compareTo(lastDay) <= 0;
      return CardInfoRow(
        key: const Key('penCleaningNone'),
        icon: Lucide.droplets,
        iconColor: AppColors.neutral400,
        label: context.t('penCleanLabel'),
        value: context.t('penCleanNotPlanned'),
        valueColor: AppColors.neutral600,
        trailing: canAddNow
            ? CardRowButton(
                key: const Key('penCleaningAdd'),
                label: context.t('penCleanAdd'),
                onPressed: () => _add(context, controller),
              )
            : null,
      );
    }
    // Moved before it was done: say so (no button) instead of hiding the row.
    if (!record.completed && penMoved) {
      return CardInfoRow(
        key: const Key('penCleaningSkipped'),
        icon: Lucide.droplets,
        iconColor: AppColors.neutral400,
        label: context.t('penCleanLabel'),
        value: context.t('penCleanSkipped'),
        valueColor: AppColors.neutral600,
      );
    }

    final today = todayString();
    final target = record.scheduledDate ?? today;
    final daysUntil = vaxDaysBetween(today, target);
    final date = short(target);
    final view = record.completed
        ? 'done'
        : daysUntil < 0
        ? 'overdue'
        : daysUntil == 0
        ? 'today'
        : 'upcoming';
    final head = switch (view) {
      'done' => context.t('penCleanDone', {
        'date': short(record.completedDate ?? target),
      }),
      'overdue' when daysUntil == -1 => context.t('penCleanLateOne', {
        'date': date,
      }),
      'overdue' => context.t('penCleanLate', {'n': -daysUntil, 'date': date}),
      'today' => context.t('penCleanToday'),
      _ when daysUntil == 1 => context.t('penCleanTomorrow', {'date': date}),
      _ => context.t('penCleanUpcoming', {'date': date, 'n': daysUntil}),
    };
    final (iconColor, headColor) = switch (view) {
      'done' => (AppColors.emerald600, AppColors.emerald700),
      'today' => (AppColors.amber600, AppColors.amber700),
      'overdue' => (AppColors.red600, AppColors.red700),
      _ => (AppColors.neutral400, AppColors.neutral900),
    };
    final busy = controller.busyId == record.id;
    // A pen cleaned a little early still counts: from 14 days before farrowing.
    final from =
        completableFromOf(
          type: record.type,
          timingKey: record.timingKey,
          scheduledDate: record.scheduledDate,
          refDate: breeding.expectedFarrowingDate,
          name: record.name,
        ) ??
        target;
    final ready = today.compareTo(from) >= 0;

    return CardInfoRow(
      key: const Key('penCleaningLine'),
      icon: view == 'done' ? Lucide.check : Lucide.droplets,
      iconColor: iconColor,
      label: context.t('penCleanLabel'),
      compactLabel: view == 'done',
      value: head,
      valueKey: const Key('penCleaningHead'),
      valueColor: headColor,
      trailing: !canMark
          // Not theirs: whoever farrows her does this (the Owner, or another caretaker).
          ? Text(
              context.t(
                breeding.farrowingCaretakerId != null ? 'penOtherDoesShort' : 'penOwnerDoesShort',
                {'name': penDoerName(context, breeding)},
              ),
              key: const Key('penCleaningOwnerDoes'),
              style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
            )
          : view == 'done'
          ? CardRowButton(
              key: const Key('penCleaningUndo'),
              label: context.t('penUndo'),
              tone: CardRowButtonTone.grey,
              onPressed: busy
                  ? null
                  : () => _run(
                      context,
                      () => controller.undo(record),
                      'penCleanUndoneToast',
                    ),
            )
          // Same as "Mark as moved": light grey until its day (a tap only
          // says from when), solid green from then.
          : CardRowButton(
              key: const Key('penCleaningMark'),
              label: context.t('penCleanMark'),
              tone: ready ? CardRowButtonTone.filled : CardRowButtonTone.muted,
              onPressed: busy
                  ? null
                  : ready
                  ? () => _run(
                      context,
                      () => controller.complete(record),
                      'penCleanDoneToast',
                    )
                  : () => showSnack(
                      context,
                      context.tRead('penCleanTooEarly', {'date': short(from)}),
                      tone: SnackTone.info,
                    ),
            ),
    );
  }
}

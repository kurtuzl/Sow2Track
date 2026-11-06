import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_recommendations.dart';
import '../../core/vaccination_timeline.dart';
import '../../home/widgets/pen_cleaning_line.dart' show penDoerName;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/card_info_row.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../core/pens.dart' show farrowingPenOf;
import '../../shared/widgets/pen_controls.dart';
import '../../shared/widgets/snack.dart';
import '../../state/vaccination_controller.dart';
import 'vax_record_card.dart';

/// The vaccination controller for this screen ([T] = Owner's
/// [VaccinationController] or the Caretaker's [MyVaccinationController]),
/// or null where none is provided (e.g. a bare widget test) — the
/// farrowing-day plan is an extra, never a requirement.
VaccinationController? watchVaxController<T extends VaccinationController>(
  BuildContext context,
) {
  try {
    return context.watch<T>();
  } on ProviderNotFoundException {
    return null;
  }
}

/// [watchVaxController] without listening — for event handlers / initState.
VaccinationController? readVaxController<T extends VaccinationController>(
  BuildContext context,
) {
  try {
    return context.read<T>();
  } on ProviderNotFoundException {
    return null;
  }
}

/// A cycle's open Farrowing Day plan from [vax], loading the records once if
/// nobody has yet (same lazy load as the Vaccination tab).
List<VaccinationRecord> farrowingDayPlanFrom(
  VaccinationController? vax,
  String breedingId,
) {
  if (vax == null) return const [];
  if (vax.status == VaxLoadStatus.idle) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (vax.status == VaxLoadStatus.idle) vax.load(silent: true);
    });
  }
  return farrowingDayPlanOf(vax.records, breedingId);
}

/// "Farrowing day plan · Antibiotic Injection · On farrowing day" on a Sow in
/// Gestation card — only when the user planned one; otherwise nothing.
class FarrowingDayPlanLine extends StatelessWidget {
  const FarrowingDayPlanLine({super.key, required this.plan});

  final List<VaccinationRecord> plan;

  @override
  Widget build(BuildContext context) {
    if (plan.isEmpty) return const SizedBox.shrink();
    // The row's label already says it's for farrowing day.
    return CardInfoRow(
      key: const Key('farrowingDayPlanLine'),
      icon: Lucide.syringe,
      iconColor: AppColors.pink500,
      label: context.t('farrowingDayPlanTitle'),
      value: plan.map((r) => r.name).join(', '),
    );
  }
}

/// Record Farrowing's checklist — always asked: what was planned, plus the
/// suggested care that wasn't (never pre-ticked). Ticked ones are recorded
/// done on the farrowing date in the same save. Same as Web.
class FarrowingDayChecklist extends StatelessWidget {
  const FarrowingDayChecklist({
    super.key,
    required this.plan,
    required this.selectedIds,
    required this.onToggle,
    this.selectedNames = const {},
    this.onToggleName,
    this.enabled = true,
  });

  final List<VaccinationRecord> plan;
  final Set<String> selectedIds;
  final ValueChanged<String> onToggle;

  /// The suggested items ticked as given (by name).
  final Set<String> selectedNames;
  final ValueChanged<String>? onToggleName;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final suggestions = onToggleName == null
        ? const <RecommendedVaxItem>[]
        : farrowingDaySuggestions(plan);
    if (plan.isEmpty && suggestions.isEmpty) return const SizedBox.shrink();
    Text tag(String category, String key) => Text(
      '${context.t(vaxCategoryStyle(category).labelKey)} · ${context.t(key)}',
      style: const TextStyle(fontSize: 12),
    );
    // A Material (not a decorated Container) so the checkbox rows' ink
    // splashes paint on the pink surface.
    return Material(
      key: const Key('farrowingDayChecklist'),
      color: AppColors.pink50,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: AppColors.pink100),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const LucideIcon(
                  Lucide.syringe,
                  size: 18,
                  color: AppColors.pink700,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    context.t('farrowingDayAskTitle'),
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral800,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              context.t('farrowingDayPlanHint'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            const SizedBox(height: 6),
            for (final r in plan)
              CheckboxListTile(
                key: Key('farrowingDayPlan-${r.id}'),
                value: selectedIds.contains(r.id),
                onChanged: enabled ? (_) => onToggle(r.id) : null,
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: Text(
                  r.name,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                subtitle: tag(r.category, 'farrowingDayPlannedTag'),
              ),
            for (final s in suggestions)
              CheckboxListTile(
                key: Key('farrowingDaySuggested-${s.name}'),
                value: selectedNames.contains(s.name),
                onChanged: enabled ? (_) => onToggleName!(s.name) : null,
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                title: Text(
                  s.name,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                subtitle: tag(s.category, 'farrowingDaySuggestedTag'),
              ),
            if (plan.isNotEmpty)
              Text(
                context.t('farrowingDayNotTickedNote'),
                key: const Key('farrowingDayNotTicked'),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral500,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// The farrowing-pen move on a Sow in Gestation card: one plain sentence +
/// one detail line, a single date, and "Mark as moved" from the move day
/// (7 days before farrowing). Same as Web. Nothing when not planned.
class PenTransferLine extends StatelessWidget {
  const PenTransferLine({
    super.key,
    required this.vax,
    required this.breeding,
    this.canMark = true,
    this.canAdd = false,
  });

  final VaccinationController? vax;
  final Breeding breeding;

  /// Mark as moved / Undo — whoever farrows her (a caretaker's card: only
  /// when the Owner handed her farrowing to them).
  final bool canMark;

  /// "Not planned · Add" when she has none (the Owner's card).
  final bool canAdd;

  /// A pen move deleted before it was locked: add it (7 days before
  /// farrowing, or today if that passed).
  Future<void> _add(
    BuildContext context,
    VaccinationController controller,
  ) async {
    final day = vaxAddDays(
      breeding.expectedFarrowingDate,
      -penTransferDaysBefore,
    );
    final today = todayString();
    try {
      final created = await controller.api.create(
        breedingId: breeding.id,
        sowId: breeding.sowId,
        type: VaccinationRecord.typeSow,
        category: VaccinationRecord.categoryPractice,
        name: penTransferName,
        timingKey: penTransferKey,
        scheduledDate: day.compareTo(today) < 0 ? today : day,
      );
      controller.upsertLocal(created);
      if (context.mounted) {
        showSnack(context, context.tRead('penMoveAddedToast'));
      }
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  Future<void> _markMoved(
    BuildContext context,
    VaccinationRecord record,
  ) async {
    final controller = vax;
    if (controller == null) return;
    // Her pen cleaning not marked yet: said, never blocks.
    final cleaning = penCleaningOf(controller.records, breeding.id);
    final notCleaned = cleaning != null && !cleaning.completed;
    // "Which pen is she in now?" (farms that record pens) — a farrowing pen
    // picked first, if the farm has one. Same as Web.
    final pens = farmPensOf(context);
    var movePen = farrowingPenOf(pens);
    // Asked before saving — a stray tap shouldn't mark her as moved.
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.fence,
      iconColor: AppColors.emerald600,
      iconBackground: AppColors.emerald100,
      title: context.tRead('penConfirmTitle'),
      message:
          context.tRead('penConfirmMessage', {
            'sow': breeding.sowNumber,
            'date': context.fmtDateRead(todayString()),
          }) +
          (notCleaned ? '\n\n${context.tRead('penMoveNotCleaned')}' : ''),
      confirmLabel: context.tRead('penTransferMarkMoved'),
      confirmColor: AppColors.emerald600,
      extra: pens.isEmpty
          ? null
          : PenPickField(
              label: context.tRead('penQNow'),
              hint: context.tRead('penNowHint'),
              pens: pens,
              current: sowPenOf(context, breeding.sowId),
              initial: movePen,
              onChanged: (v) => movePen = v,
            ),
    );
    if (!ok || !context.mounted) return;
    try {
      await controller.complete(record, pen: movePen.trim().isEmpty ? null : movePen.trim());
      // She's in her new pen now (her sow, cards and lists).
      if (movePen.trim().isNotEmpty && context.mounted) refreshPens(context);
      if (context.mounted) {
        showSnack(context, context.tRead('penTransferMovedToast'));
      }
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  /// Undo an accidental "Mark as moved" — the same Undo as on Vaccination.
  Future<void> _undoMoved(
    BuildContext context,
    VaccinationRecord record,
  ) async {
    final controller = vax;
    if (controller == null) return;
    try {
      await controller.undo(record);
      if (context.mounted) {
        showSnack(context, context.tRead('penUndoneToast'));
      }
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = vax;
    if (controller == null) return const SizedBox.shrink();
    // Same lazy load as the farrowing-day plan.
    farrowingDayPlanFrom(controller, breeding.id);
    final record = penTransferOf(controller.records, breeding.id);
    if (record == null) {
      final lastDay = vaxAddDays(
        breeding.expectedFarrowingDate,
        -penTransferLastDayBefore,
      );
      // Always shown (every card has the same rows); Add only while there's time.
      final canAddNow = canAdd && todayString().compareTo(lastDay) <= 0;
      return CardInfoRow(
        key: const Key('penTransferNone'),
        icon: Lucide.fence,
        iconColor: AppColors.neutral400,
        label: context.t('penRowLabel'),
        value: context.t('penCleanNotPlanned'),
        valueColor: AppColors.neutral600,
        trailing: canAddNow
            ? CardRowButton(
                key: const Key('penTransferAdd'),
                label: context.t('penCleanAdd'),
                onPressed: () => _add(context, controller),
              )
            : null,
      );
    }

    final s = penTransferStatus(
      record,
      breeding.expectedFarrowingDate,
      todayString(),
    );
    // Short dates ("Dec 25") — the card's due date has no year either.
    String short(String d) =>
        context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    final date = short(s.target);
    final view = s.state == PenTransferState.done
        ? 'done'
        : s.state == PenTransferState.overdue
        ? 'overdue'
        : s.daysUntil == 0
        ? 'today'
        : 'upcoming';
    final head = switch (view) {
      'done' => context.t('penRowDone', {
        'date': short(record.completedDate ?? s.target),
      }),
      'overdue' when s.overdueDays == 1 => context.t('penRowLateOne', {
        'date': date,
      }),
      'overdue' => context.t('penRowLate', {'n': s.overdueDays, 'date': date}),
      'today' => context.t('penRowToday'),
      _ when s.daysUntil == 1 => context.t('penRowTomorrow', {'date': date}),
      _ => context.t('penRowUpcoming', {'date': date, 'n': s.daysUntil}),
    };
    final (iconColor, headColor) = switch (view) {
      'done' => (AppColors.emerald600, AppColors.emerald700),
      'today' => (AppColors.amber600, AppColors.amber700),
      'overdue' => (AppColors.red600, AppColors.red700),
      _ => (AppColors.neutral400, AppColors.neutral900),
    };
    final busy = controller.busyId == record.id;

    // One row on the card's list. "Mark as moved" shows from the move day
    // (7 days before farrowing) — no locked button for weeks; the row
    // already says which day.
    return CardInfoRow(
      key: const Key('penTransferLine'),
      icon: view == 'done' ? Lucide.check : Lucide.fence,
      iconColor: iconColor,
      label: context.t('penRowLabel'),
      compactLabel: view == 'done',
      value: head,
      valueKey: const Key('penTransferHead'),
      valueColor: headColor,
      trailing: !canMark
          // Not theirs: whoever farrows her does this (the Owner, or another caretaker).
          ? Text(
              context.t(
                breeding.farrowingCaretakerId != null ? 'penOtherDoesShort' : 'penOwnerDoesShort',
                {'name': penDoerName(context, breeding)},
              ),
              key: const Key('penTransferOwnerDoes'),
              style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
            )
          : view == 'done'
          // Undo right on the card — fixes an accidental "Mark as moved".
          ? CardRowButton(
              key: const Key('penTransferUndo'),
              label: context.t('penUndo'),
              tone: CardRowButtonTone.grey,
              onPressed: busy ? null : () => _undoMoved(context, record),
            )
          // Always there, so you know where it is: light grey until the
          // move day (a tap only says from when), solid green from then.
          : CardRowButton(
              key: const Key('penTransferMarkMoved'),
              label: context.t('penTransferMarkMoved'),
              tone: s.canMarkMoved
                  ? CardRowButtonTone.filled
                  : CardRowButtonTone.muted,
              onPressed: busy
                  ? null
                  : s.canMarkMoved
                  ? () => _markMoved(context, record)
                  : () => showSnack(
                      context,
                      context.tRead('penMoveTooEarly', {
                        'date': date,
                        'before': s.daysBeforeFarrowing,
                      }),
                      tone: SnackTone.info,
                    ),
            ),
    );
  }
}

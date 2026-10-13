import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/confirm_dialog.dart';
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
    return Padding(
      key: const Key('farrowingDayPlanLine'),
      padding: const EdgeInsets.only(top: 10),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppColors.pink50,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.pink100),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(
              Icons.vaccines_rounded,
              size: 18,
              color: AppColors.pink700,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('farrowingDayPlanTitle'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.pink700,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${plan.map((r) => r.name).join(', ')} · '
                    '${context.t('vaxOnFarrowingDay')}',
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.neutral800,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Record Farrowing's checklist: tick what was given at farrowing — those
/// are marked done on the farrowing date in the same save. Not shown when
/// nothing was planned.
class FarrowingDayChecklist extends StatelessWidget {
  const FarrowingDayChecklist({
    super.key,
    required this.plan,
    required this.selectedIds,
    required this.onToggle,
    this.enabled = true,
  });

  final List<VaccinationRecord> plan;
  final Set<String> selectedIds;
  final ValueChanged<String> onToggle;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    if (plan.isEmpty) return const SizedBox.shrink();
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
                const Icon(
                  Icons.vaccines_rounded,
                  size: 18,
                  color: AppColors.pink700,
                ),
                const SizedBox(width: 6),
                Text(
                  context.t('farrowingDayPlanTitle'),
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral800,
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
                subtitle: Text(
                  context.t(vaxCategoryStyle(r.category).labelKey),
                  style: const TextStyle(fontSize: 12),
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
  const PenTransferLine({super.key, required this.vax, required this.breeding});

  final VaccinationController? vax;
  final Breeding breeding;

  Future<void> _markMoved(
    BuildContext context,
    VaccinationRecord record,
  ) async {
    final controller = vax;
    if (controller == null) return;
    // Asked before saving — a stray tap shouldn't mark her as moved.
    final ok = await showConfirmDialog(
      context,
      icon: Icons.home_work_rounded,
      iconColor: AppColors.emerald600,
      iconBackground: AppColors.emerald100,
      title: context.tRead('penConfirmTitle'),
      message: context.tRead('penConfirmMessage', {
        'sow': breeding.sowNumber,
        'date': context.fmtDateRead(todayString()),
      }),
      confirmLabel: context.tRead('penTransferMarkMoved'),
      confirmColor: AppColors.emerald600,
    );
    if (!ok || !context.mounted) return;
    try {
      await controller.complete(record);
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
    if (record == null) return const SizedBox.shrink();

    final s = penTransferStatus(
      record,
      breeding.expectedFarrowingDate,
      todayString(),
    );
    final date = context.fmtDate(s.target);
    final before = s.daysBeforeFarrowing;
    // One plain sentence + one detail line, a single date; the button is
    // usable from the move day (7 days before farrowing).
    final view = s.state == PenTransferState.done
        ? 'done'
        : s.state == PenTransferState.overdue
        ? 'overdue'
        : s.daysUntil == 0
        ? 'today'
        : 'upcoming';
    final head = switch (view) {
      'done' => context.t('penHeadDone'),
      'overdue' when s.overdueDays == 1 => context.t('penHeadOverdueOne'),
      'overdue' => context.t('penHeadOverdue', {'n': s.overdueDays}),
      'today' => context.t('penHeadToday'),
      _ => context.t('penHeadUpcoming', {'date': date}),
    };
    final sub = switch (view) {
      'done' => context.t('penSubDone', {
        'date': context.fmtDate(record.completedDate),
      }),
      'overdue' => context.t('penSubOverdue', {'date': date}),
      'today' => context.t('penSubToday', {'date': date, 'before': before}),
      _ when s.daysUntil == 1 => context.t('penSubUpcomingTomorrow', {
        'before': before,
      }),
      _ => context.t('penSubUpcoming', {'n': s.daysUntil, 'before': before}),
    };
    final (bg, border, accent, headColor) = switch (view) {
      'done' => (
        AppColors.emerald50,
        AppColors.emerald200,
        AppColors.emerald600,
        AppColors.emerald700,
      ),
      'today' => (
        AppColors.amber50,
        AppColors.amber200,
        AppColors.amber700,
        AppColors.amber700,
      ),
      'overdue' => (
        AppColors.red50,
        AppColors.red200,
        AppColors.red600,
        AppColors.red600,
      ),
      _ => (
        AppColors.neutral50,
        AppColors.neutral200,
        AppColors.neutral500,
        AppColors.neutral900,
      ),
    };
    final busy = controller.busyId == record.id;

    return Padding(
      key: const Key('penTransferLine'),
      padding: const EdgeInsets.only(top: 10),
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 10, 10, 10),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: border),
        ),
        child: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: const BoxDecoration(
                color: AppColors.white,
                shape: BoxShape.circle,
              ),
              child: Icon(
                view == 'done' ? Icons.check_rounded : Icons.home_work_rounded,
                size: 17,
                color: accent,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    head,
                    key: const Key('penTransferHead'),
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: headColor,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    sub,
                    key: const Key('penTransferSub'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral600,
                    ),
                  ),
                ],
              ),
            ),
            // The button always says what it does; until the move day it's
            // greyed out with a lock (the headline says which day).
            if (view != 'done') ...[
              const SizedBox(width: 8),
              Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  SizedBox(
                    height: 36,
                    child: ElevatedButton.icon(
                      key: const Key('penTransferMarkMoved'),
                      onPressed: busy || !s.canMarkMoved
                          ? null
                          : () => _markMoved(context, record),
                      style: ElevatedButton.styleFrom(
                        // The app's buttons are full-width by default
                        // (Size.fromHeight); inside this row that means an
                        // infinite width, which stopped the whole list from
                        // laying out. Size it to its content instead.
                        minimumSize: const Size(0, 36),
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        textStyle: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      icon: busy
                          ? const SizedBox(
                              width: 14,
                              height: 14,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : Icon(
                              s.canMarkMoved
                                  ? Icons.check_rounded
                                  : Icons.lock_outline_rounded,
                              size: 16,
                            ),
                      label: Text(context.t('penTransferMarkMoved')),
                    ),
                  ),
                ],
              ),
            ],
            // Undo right on the card — fixes an accidental "Mark as moved".
            if (view == 'done') ...[
              const SizedBox(width: 8),
              SizedBox(
                height: 36,
                child: OutlinedButton.icon(
                  key: const Key('penTransferUndo'),
                  onPressed: busy ? null : () => _undoMoved(context, record),
                  icon: const Icon(Icons.undo_rounded, size: 16),
                  label: Text(context.t('penUndo')),
                  style: OutlinedButton.styleFrom(
                    // Content width, not the app's full-width default (in
                    // this row that would be infinite — see Mark as moved).
                    minimumSize: const Size(0, 36),
                    foregroundColor: AppColors.neutral700,
                    backgroundColor: AppColors.white,
                    side: const BorderSide(color: AppColors.neutral200),
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    textStyle: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

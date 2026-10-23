import 'package:flutter/material.dart';
import '../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/pregnancy_lost_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/delete_with_code_dialog.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../state/boar_controller.dart';
import '../../state/breeding_controller.dart';
import '../../state/health_assessment_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../state/sow_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Delete on a gestation / awaiting card (Owner). Still waiting for her
/// check with nothing recorded: a quick "Delete?" that says which one and
/// what else goes. A confirmed pregnancy, or anything recorded (heat checks,
/// health checks, care done): the same warning + code as deleting a sow,
/// with "Pregnancy lost instead" while she's pregnant. Same as Web.
Future<void> deleteBreedingFromCard(BuildContext context, Breeding b) async {
  final pregnancyChecks = context.read<PregnancyCheckController?>();
  final checks = pregnancyChecks?.forBreeding(b.id).length ?? 0;
  final health = context.read<HealthAssessmentController?>();
  await health?.ensureLoaded();
  if (!context.mounted) return;
  final assessments = health?.assessmentsForBreeding(b.id).length ?? 0;
  final vax = readVaxController<VaccinationController>(context);
  final care =
      vax?.records.where((r) => r.breedingId == b.id).toList() ?? const [];
  final hasRecords =
      checks > 0 || assessments > 0 || care.any((r) => r.completed);
  final pregnant = b.pregnancyStatus == Breeding.statusConfirmed;

  // Which breeding this is — the top lines of both popups.
  final day = context.read<BreedingController>().gestationDay(b).clamp(1, 999);
  final boar = context.read<BoarController?>()?.labelFor(b.boarId) ?? b.boarId;
  final bred = context.fmtDateRead(b.breedingDate);
  final summary = [
    [b.sowNumber, b.breed].where((x) => x.isNotEmpty).join(' · '),
    boar.isNotEmpty
        ? context.tRead('deleteSummaryBred', {'date': bred, 'boar': boar})
        : context.tRead('deleteSummaryBredNoBoar', {'date': bred}),
    if (pregnant)
      context.tRead('deleteSummaryPregnant', {
        'n': day,
        'date': context.fmtDateRead(b.expectedFarrowingDate),
      })
    else if (b.pregnancyStatus == Breeding.statusUnsuccessful)
      context.tRead('breedingUnsuccessful')
    else
      context.tRead('deleteSummaryWaiting', {'n': day}),
  ];

  DeleteChoice choice;
  if (!hasRecords && !pregnant) {
    // What else goes — a light note, not a warning.
    final task = pregnancyChecks?.openTaskFor(b.sowId);
    final planned = care.where((r) => !r.completed).length;
    final also = [
      if (b.pregnancyStatus == Breeding.statusPending) ...[
        task?.assigneeName != null
            ? context.tRead('deleteAlsoHeatTaskOf', {
                'name': task!.assigneeName!,
                'date': context.fmtDateRead(task.dueDate),
              })
            : context.tRead('deleteAlsoHeatMine'),
        context.tRead('deleteAlsoHeatReminders'),
      ],
      if (planned > 0) context.tRead('deleteAlsoPlannedCare', {'n': planned}),
    ];
    final ok = await showDialog<bool>(
      context: context,
      animationStyle: dialogAnimation,
      builder: (_) => _QuickDeleteDialog(summary: summary, also: also),
    );
    choice = ok == true ? DeleteChoice.delete : DeleteChoice.cancel;
  } else {
    choice = await showDeleteWithCodeDialog(
      context,
      title: context.tRead('deleteBreedingCodeTitle', {'sow': b.sowNumber}),
      summary: summary,
      intro: context.tRead('deleteErasedForever'),
      items: [
        context.tRead('deleteLineBreeding'),
        if (checks > 0) context.tRead('deleteLineHeatChecks', {'n': checks}),
        if (assessments > 0)
          context.tRead('deleteLineHealthChecks', {'n': assessments}),
        if (care.isNotEmpty)
          context.tRead('deleteLineCareRecords', {'n': care.length}),
      ],
      notes: [
        pregnant
            ? context.tRead('deletePregnantNote', {'day': day})
            : context.tRead('deleteWaitingNote'),
        context.tRead('deleteCycleCurrentNote'),
      ],
      hint: context.tRead('deleteBreedingCodeHint'),
      // Lost the pregnancy? Record that instead — it stays in her history.
      canArchiveInstead: pregnant,
      insteadLabel: context.tRead('pregnancyLostInstead'),
      insteadIcon: Lucide.heartCrack,
    );
  }
  if (!context.mounted) return;
  if (choice == DeleteChoice.archiveInstead) {
    await openPregnancyLostSheet(context, b);
    return;
  }
  if (choice != DeleteChoice.delete) return;
  try {
    // Always with everything on it — her open heat check task and planned
    // care go too (the popup said so).
    await context.read<BreedingController>().deleteCycleWithRecords(b.id);
    if (!context.mounted) return;
    showSnack(
      context,
      context.tRead(
        hasRecords || pregnant
            ? 'cycleDeletedToast'
            : 'breedingRecordDeletedShort',
      ),
    );
    vax?.load(silent: true).ignore();
    health?.load(silent: true).ignore();
    pregnancyChecks?.ensureLoaded(force: true).ignore();
    context.read<SowController?>()?.load(silent: true).ignore();
  } catch (error) {
    if (context.mounted) {
      showSnack(context, describeError(error), isError: true);
    }
  }
}

/// The quick "Delete this breeding?" — which one, and a light grey note on
/// what else goes. Delete (red) / Cancel; no code.
class _QuickDeleteDialog extends StatelessWidget {
  const _QuickDeleteDialog({required this.summary, required this.also});

  final List<String> summary;
  final List<String> also;

  @override
  Widget build(BuildContext context) {
    const small = TextStyle(
      fontSize: 14,
      height: 1.4,
      color: AppColors.neutral600,
    );
    return Dialog(
      key: const Key('deleteBreedingQuick'),
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.red100,
                    shape: BoxShape.circle,
                  ),
                  child: const LucideIcon(
                    Lucide.trash2,
                    size: 20,
                    color: AppColors.red600,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.t('deleteBreedingQuickTitle'),
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      DeleteSummary(lines: summary),
                    ],
                  ),
                ),
              ],
            ),
            Container(
              key: const Key('deleteAlso'),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const LucideIcon(
                        Lucide.info,
                        size: 16,
                        color: AppColors.neutral400,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          context.t(
                            also.isEmpty
                                ? 'deleteBackToOpen'
                                : 'deleteAlsoRemoveTitle',
                          ),
                          style: small.copyWith(
                            fontWeight: FontWeight.w500,
                            color: AppColors.neutral700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (also.isNotEmpty) ...[
                    for (final line in also)
                      Padding(
                        padding: const EdgeInsets.only(left: 22, top: 2),
                        child: Text('•  $line', style: small),
                      ),
                    Padding(
                      padding: const EdgeInsets.only(left: 22, top: 6),
                      child: Text(context.t('deleteBackToOpen'), style: small),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context, false),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    key: const Key('deleteBreedingQuickConfirm'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.red600,
                    ),
                    onPressed: () => Navigator.pop(context, true),
                    child: Text(context.t('delete')),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

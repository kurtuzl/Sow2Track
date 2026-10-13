import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/edit_breeding_sheet.dart';
import '../../breeding/sheets/farrowing_result_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/card_icon_button.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/pill.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../state/breeding_controller.dart';
import '../../state/vaccination_controller.dart';
import 'farrowing_handler_line.dart';
import 'previous_plan_sheet.dart';
import '../../breeding/sheets/pregnancy_lost_sheet.dart';

/// A confirmed-gestation card — Figma `Home.tsx` confirmed section.
class GestationCard extends StatelessWidget {
  const GestationCard({
    super.key,
    required this.breeding,
    this.lockFarrowingDateToToday = false,
    this.showDelete = true,
  });

  /// Off on the Calendar: deleting a breeding stays on Sow in Gestation.
  final bool showDelete;

  final Breeding breeding;

  /// Set from the Calendar's "Expected Farrowing" sheet — see
  /// openFarrowingResultSheet's own doc comment for why.
  final bool lockFarrowingDateToToday;

  ({Color fg, Color bg}) _daysPill(int daysRemaining) {
    if (daysRemaining <= 7) {
      return (fg: AppColors.red600, bg: AppColors.red50);
    }
    if (daysRemaining <= 14) {
      return (fg: AppColors.orange600, bg: AppColors.orange50);
    }
    return (fg: AppColors.emerald600, bg: AppColors.emerald50);
  }

  Future<void> _delete(BuildContext context) async {
    // Care marked done on it is kept — say so up front (no Delete offered).
    final vax = readVaxController<VaccinationController>(context);
    if (vax != null && vax.records.any((r) => r.breedingId == breeding.id && r.completed)) {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          key: const Key('deleteBlockedDialog'),
          title: Text(dialogContext.t('deleteBreedingRecordTitle')),
          content: Text(dialogContext.t('deleteBlockedDoneCare')),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(),
              child: Text(dialogContext.t('close')),
            ),
          ],
        ),
      );
      return;
    }
    if (!context.mounted) return;
    final ok = await showConfirmDialog(
      context,
      icon: Icons.delete_rounded,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteBreedingRecordTitle'),
      message: context.tRead('deleteBreedingRecordDescription'),
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<BreedingController>().deleteBreeding(breeding.id);
      if (context.mounted) {
        showSnack(context, context.tRead('breedingRecordDeletedShort'));
      }
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.read<BreedingController>();
    final daysRemaining = c.daysRemaining(breeding);
    final gestDay = c.gestationDay(breeding);
    final pct = c.progressPercent(breeding);
    final pill = _daysPill(daysRemaining);

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      breeding.sowNumber,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    Text(
                      breeding.breed,
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral600,
                      ),
                    ),
                    FarrowingHandlerLine(breeding: breeding),
                  ],
                ),
              ),
              Pill(
                text: farrowingCountdownText(context.t, daysRemaining),
                foreground: pill.fg,
                background: pill.bg,
              ),
              CardIconButton(
                icon: Icons.edit_rounded,
                tooltip: context.t('edit'),
                onPressed: () => openEditBreedingSheet(context, breeding),
              ),
              if (showDelete)
                CardIconButton(
                  icon: Icons.delete_rounded,
                  tooltip: context.t('delete'),
                  onPressed: () => _delete(context),
                ),
            ],
          ),
          const SizedBox(height: 12),
          _IconLine(
            icon: Icons.calendar_today_rounded,
            text: context.t(
              'expectedShort',
              {'date': context.fmtDate(breeding.expectedFarrowingDate)},
            ),
          ),
          const SizedBox(height: 8),
          _IconLine(
            icon: Icons.trending_up,
            text: context.t('dayOfGestation', {'day': gestDay}),
          ),
          const SizedBox(height: 12),
          _Progress(percent: pct, gestDay: gestDay, total: breeding.gestationDays),
          if (breeding.notes.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.blue50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('notes'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.blue900,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    breeding.notes,
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.blue800,
                    ),
                  ),
                ],
              ),
            ),
          ],
          PenTransferLine(
            vax: watchVaxController<VaccinationController>(context),
            breeding: breeding,
          ),
          FarrowingDayPlanLine(
            plan: farrowingDayPlanFrom(
              watchVaxController<VaccinationController>(context),
              breeding.id,
            ),
          ),
          // Plan this pregnancy like her last one — one tap, then confirm.
          UsePreviousPlanButton(
            vax: watchVaxController<VaccinationController>(context),
            breeding: breeding,
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: TextButton(
              style: TextButton.styleFrom(
                backgroundColor: AppColors.blue50,
                foregroundColor: AppColors.blue700,
                padding: const EdgeInsets.symmetric(vertical: 10),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                textStyle: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                ),
              ),
              onPressed: () => openFarrowingResultSheet(
                context,
                breeding,
                lockDateToToday: lockFarrowingDateToToday,
              ),
              child: Text(context.t('farrowed')),
            ),
          ),
          // She came back into heat / aborted before farrowing.
          Center(
            child: TextButton(
              key: const Key('pregnancyLost'),
              style: TextButton.styleFrom(
                foregroundColor: AppColors.neutral500,
                textStyle: const TextStyle(fontSize: 12),
              ),
              onPressed: () => openPregnancyLostSheet(context, breeding),
              child: Text(context.t('pregnancyLostButton')),
            ),
          ),
        ],
      ),
    );
  }
}

class _IconLine extends StatelessWidget {
  const _IconLine({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 16, color: AppColors.neutral600),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            text,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
          ),
        ),
      ],
    );
  }
}

class _Progress extends StatelessWidget {
  const _Progress({
    required this.percent,
    required this.gestDay,
    required this.total,
  });

  final int percent;
  final int gestDay;
  final int total;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              context.t('gestationProgress'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
            ),
            Text(
              '$percent%',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.emerald600,
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: percent / 100,
            minHeight: 8,
            backgroundColor: AppColors.neutral200,
            valueColor:
                const AlwaysStoppedAnimation<Color>(AppColors.emerald600),
          ),
        ),
        const SizedBox(height: 4),
        Wrap(
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 6,
          runSpacing: 4,
          children: [
            Text(
              context.t('dayOfTotalDays', {'day': cappedGestationDay(gestDay, total), 'total': total}),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(
                color: AppColors.emerald50,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                context.t('weekOfTotalWeeks', {
                  'week': gestationWeek(cappedGestationDay(gestDay, total)),
                  'total': totalGestationWeeks(total),
                }),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: AppColors.emerald700,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

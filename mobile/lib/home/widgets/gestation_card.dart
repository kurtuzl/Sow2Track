import '../../shared/widgets/pen_controls.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/edit_breeding_sheet.dart';
import '../../breeding/sheets/farrowing_result_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/card_icon_button.dart';
import '../../shared/widgets/card_info_row.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../state/breeding_controller.dart';
import '../../state/vaccination_controller.dart';
import 'delete_breeding_flow.dart';
import 'care_row.dart';
import 'farrowing_handler_line.dart';
import 'pen_cleaning_line.dart';
import 'sow_died_link.dart';
import '../../breeding/sheets/pregnancy_lost_sheet.dart';
import '../../shared/widgets/lucide_icons.dart';

/// A confirmed-gestation card — Figma `Home.tsx` confirmed section.
class GestationCard extends StatelessWidget {
  const GestationCard({
    super.key,
    required this.breeding,
    this.lockFarrowingDateToToday = false,
    this.showDelete = true,
    this.showSowDied = false,
  });

  /// Off on the Calendar: deleting a breeding stays on Sow in Gestation.
  final bool showDelete;

  /// "Sow died?" under her buttons (the Owner's Sow in Gestation).
  final bool showSowDied;

  final Breeding breeding;

  /// Set from the Calendar's "Expected Farrowing" sheet — see
  /// openFarrowingResultSheet's own doc comment for why.
  final bool lockFarrowingDateToToday;

  /// Quick "Delete?" when nothing is recorded on it; else warning + code.
  Future<void> _delete(BuildContext context) =>
      deleteBreedingFromCard(context, breeding);

  @override
  Widget build(BuildContext context) {
    final c = context.read<BreedingController>();
    final daysRemaining = c.daysRemaining(breeding);
    final gestDay = c.gestationDay(breeding);
    final pct = c.progressPercent(breeding);
    // Same look as the Sows & Boars card: a strip on top and a tinted box with
    // one big number — green on track, amber near farrowing, red overdue.
    final tone = gestationTone(daysRemaining);

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            key: const Key('gestationCardStrip'),
            height: 4,
            color: tone.strip,
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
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
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                          ),
                          Text(
                            '${breeding.breed.isEmpty ? '—' : breeding.breed} · ${context.t('sowCardBredOn', {'date': context.fmtDate(breeding.breedingDate).replaceFirst(RegExp(r',? \d{4}$'), '')})}',
                            key: const Key('gestationCardSubtitle'),
                            style: const TextStyle(
                              fontSize: 14,
                              color: AppColors.neutral500,
                            ),
                          ),
                          // Where she is (farms that record pens). Same as Web.
                          PenTag(pen: sowPenOf(context, breeding.sowId), farmHasPens: farmPensOf(context).isNotEmpty),
                        ],
                      ),
                    ),
                    CardIconButton(
                      icon: Lucide.pencil,
                      tooltip: context.t('edit'),
                      onPressed: () => openEditBreedingSheet(context, breeding),
                    ),
                    if (showDelete)
                      CardIconButton(
                        icon: Lucide.trash2,
                        tooltip: context.t('delete'),
                        onPressed: () => _delete(context),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                // One big number for what matters now.
                GestationMainBox(
                  breeding: breeding,
                  daysRemaining: daysRemaining,
                  gestationDay: gestDay,
                  progressPercent: pct,
                ),
                // Everything else as short one-line rows with thin lines
                // between — only the big number above keeps a coloured box.
                const SizedBox(height: 8),
                CompactCardRows(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                // Who will farrow her — names her caretaker too.
                FarrowingHandlerLine(breeding: breeding),
                // Her care this cycle — opens it, just her.
                CareRow(
                  breedingId: breeding.id,
                  sowId: breeding.sowId,
                  breeding: breeding,
                ),
                // Clean the pen first, then move her in.
                PenCleaningLine(
                  vax: watchVaxController<VaccinationController>(context),
                  breeding: breeding,
                ),
                PenTransferLine(
                  vax: watchVaxController<VaccinationController>(context),
                  breeding: breeding,
                  canAdd: true,
                ),
                // What to give on the day she farrows — whenever it's planned.
                FarrowingDayPlanLine(
                    plan: farrowingDayPlanFrom(
                      watchVaxController<VaccinationController>(context),
                      breeding.id,
                    ),
                  ),
                if (breeding.notes.isNotEmpty)
                  CardInfoRow(
                    key: const Key('gestationCardNotes'),
                    icon: Lucide.stickyNote,
                    iconColor: AppColors.blue500,
                    label: context.t('notes'),
                    value: breeding.notes,
                    valueWeight: FontWeight.w400,
                    valueColor: AppColors.neutral800,
                  ),
                    ],
                  ),
                ),
                // Plan this pregnancy like her last one — one tap, then confirm.
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: TextButton(
                    // Solid green: her main action, like Record weaning.
                    style: TextButton.styleFrom(
                      backgroundColor: AppColors.emerald600,
                      foregroundColor: AppColors.white,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      textStyle: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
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
                if (showSowDied) SowDiedLink(sowId: breeding.sowId),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

typedef _Tone = ({Color strip, Color box, Color boxBorder, Color big});

/// Green on track, amber near farrowing (7 days), red overdue — same as Web.
const ({_Tone onTrack, _Tone near, _Tone overdue}) _tones = (
  onTrack: (
    strip: AppColors.emerald500,
    box: AppColors.emerald50,
    boxBorder: AppColors.emerald100,
    big: AppColors.emerald700,
  ),
  near: (
    strip: AppColors.amber500,
    box: AppColors.amber50,
    boxBorder: AppColors.amber100,
    big: AppColors.amber900,
  ),
  overdue: (
    strip: AppColors.red600,
    box: AppColors.red50,
    boxBorder: AppColors.red100,
    big: AppColors.red700,
  ),
);

/// The strip / box colours for her countdown: green on track, amber near
/// farrowing (7 days), red overdue. Used by the Owner's and the caretaker's
/// gestation cards.
GestationTone gestationTone(int daysRemaining) => daysRemaining < 0
    ? _tones.overdue
    : daysRemaining <= 7
    ? _tones.near
    : _tones.onTrack;

typedef GestationTone = _Tone;

/// One big number for what matters now — "78 days to farrow", her due
/// date, the bar, day / week and %. Same on the Owner's and the caretaker's
/// gestation cards (and as Web's).
class GestationMainBox extends StatelessWidget {
  const GestationMainBox({
    super.key,
    required this.breeding,
    required this.daysRemaining,
    required this.gestationDay,
    required this.progressPercent,
  });

  final Breeding breeding;
  final int daysRemaining;
  final int gestationDay;
  final int progressPercent;

  @override
  Widget build(BuildContext context) {
    final tone = gestationTone(daysRemaining);
    final pct = progressPercent;
    final shownDay = cappedGestationDay(gestationDay, breeding.gestationDays);
    return Container(
      key: const Key('gestationCardMain'),
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: tone.box,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: tone.boxBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Text.rich(
                  key: const Key('farrowingCountdown'),
                  daysRemaining > 0
                      ? TextSpan(
                          children: [
                            TextSpan(
                              text: '$daysRemaining ',
                              style: const TextStyle(
                                fontSize: 21,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            TextSpan(
                              text: context.t('sowCardDaysToFarrow'),
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        )
                      : TextSpan(
                          text: daysRemaining == 0
                              ? context.t('sowCardFarrowToday')
                              : context.t('sowCardDaysLate', {
                                  'n': -daysRemaining,
                                }),
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                  style: TextStyle(color: tone.big),
                ),
              ),
              const SizedBox(width: 8),
              Text(
                context.t('sowCardDueOn', {
                  'date': context
                      .fmtDate(breeding.expectedFarrowingDate)
                      .replaceFirst(RegExp(r',? \d{4}$'), ''),
                }),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: pct / 100,
              minHeight: 8,
              backgroundColor: AppColors.white,
              valueColor: const AlwaysStoppedAnimation<Color>(
                AppColors.emerald600,
              ),
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: Text(
                  '${context.t('dayOfTotalDays', {'day': shownDay, 'total': breeding.gestationDays})} · '
                  '${context.t('weekOfTotalWeeks', {'week': gestationWeek(shownDay), 'total': totalGestationWeeks(breeding.gestationDays)})}',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral600,
                  ),
                ),
              ),
              Text(
                '$pct%',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.emerald700,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

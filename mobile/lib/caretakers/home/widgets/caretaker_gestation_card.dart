import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../models/health_assessment.dart';
import '../../../home/widgets/gestation_card.dart';
import '../../../home/widgets/pen_cleaning_line.dart';
import '../../../shared/widgets/card_info_row.dart';
import '../../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../../state/vaccination_controller.dart';
import 'caretaker_farrowing_action.dart';
import '../../../shared/widgets/lucide_icons.dart';

/// A confirmed-gestation card for the Caretaker Home — the same look as the
/// Owner's `GestationCard`: a strip in her countdown's colour, one big
/// number, then short rows (who farrows her, the farrowing pen, the
/// farrowing day plan, notes). No Owner-only controls (Edit / Delete,
/// handing the farrowing over, Pregnancy lost).
///
/// "Farrowed" works only when the Owner gave THIS farrowing to them
/// (`CaretakerFarrowingAction`); the backend re-verifies it on every submit
/// (`POST /api/breedings/mine/:id/farrow`).
class CaretakerGestationCard extends StatelessWidget {
  const CaretakerGestationCard({
    super.key,
    required this.breeding,
    required this.daysRemaining,
    required this.gestationDay,
    required this.progressPercent,
    required this.latestAssessment,
    required this.onFarrowed,
  });

  final Breeding breeding;
  final int daysRemaining;
  final int gestationDay;
  final int progressPercent;
  final HealthAssessment? latestAssessment;

  /// Called when "Farrowed" is tapped.
  final VoidCallback onFarrowed;

  @override
  Widget build(BuildContext context) {
    final mine = CaretakerFarrowingAction.isMine(context, breeding);
    return Container(
      key: Key('caretakerGestationCard-${breeding.id}'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(height: 4, color: gestationTone(daysRemaining).strip),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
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
                  style: const TextStyle(
                    fontSize: 14,
                    color: AppColors.neutral500,
                  ),
                ),
                const SizedBox(height: 10),
                GestationMainBox(
                  breeding: breeding,
                  daysRemaining: daysRemaining,
                  gestationDay: gestationDay,
                  progressPercent: progressPercent,
                ),
                const SizedBox(height: 8),
                // One-line rows, same as the Owner's card.
                CompactCardRows(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                // Who farrows her — the Owner decides; no button here.
                CardInfoRow(
                  key: const Key('caretakerFarrowsHer'),
                  icon: Lucide.user,
                  iconColor: mine ? AppColors.emerald600 : AppColors.neutral400,
                  label: context.t('farrowingWhoLabel'),
                  value: mine
                      ? context.t('heatWhoNobody')
                      : breeding.farrowingCaretakerName ??
                            context.t('heatWhoOwner'),
                  valueColor: mine
                      ? AppColors.emerald700
                      : AppColors.neutral900,
                ),
                // Clean the pen first, then move her in.
                PenCleaningLine(
                  vax: watchVaxController<MyVaccinationController>(context),
                  breeding: breeding,
                  canAdd: false,
                  canMark: mine,
                ),
                PenTransferLine(
                  vax: watchVaxController<MyVaccinationController>(context),
                  breeding: breeding,
                  canMark: mine,
                ),
                FarrowingDayPlanLine(
                  plan: farrowingDayPlanFrom(
                    watchVaxController<MyVaccinationController>(context),
                    breeding.id,
                  ),
                ),
                if (breeding.notes.isNotEmpty)
                  CardInfoRow(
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
                const SizedBox(height: 12),
                // Farrowed: given to them, or open to all from 7 days before.
                CaretakerFarrowingAction(
                  breeding: breeding,
                  onFarrowed: onFarrowed,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

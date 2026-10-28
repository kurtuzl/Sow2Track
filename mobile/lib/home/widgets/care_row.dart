import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/owner_work.dart' show planWritable;
import '../../core/vaccination_timeline.dart' show isLockedPlan, vaxAddDays;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/notification.dart' show HealthVaccinationLaunch;
import '../../shared/widgets/card_info_row.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart'
    show watchVaxController;
import '../../state/breeding_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../state/my_home_controller.dart';
import '../../caretakers/sow_condition/caretaker_health_screen.dart';
import 'previous_plan_sheet.dart';

/// Opens her care in Vaccination & Care — just her, with the way back.
void openCareFor(BuildContext context, String sowId) => context.push(
  '/care',
  extra: HealthVaccinationLaunch(sowId: sowId, focused: true),
);

/// One row on a Sows in Gestation card: this cycle's care — what's next
/// (with red / amber counts), or "No care planned yet" — and a button that
/// opens her care, just her. The automatic plans (pen cleaning, pen move,
/// Weaning) don't count as planned care. Same as Web's `CareRow`.
class CareRow extends StatelessWidget {
  const CareRow({
    super.key,
    required this.breedingId,
    required this.sowId,
    this.breeding,
    this.caretaker = false,
  });

  /// A caretaker's card: their care data, and their own Care screen.
  final bool caretaker;

  final String breedingId;
  final String sowId;

  /// Her pregnancy — when given, "Use last cycle's plan" shows as a small
  /// link here (if her last cycle had a plan).
  final Breeding? breeding;

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    String short(String iso) =>
        context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
    final vax = caretaker
        ? watchVaxController<MyVaccinationController>(context)
        : watchVaxController<VaccinationController>(context);
    final records = vax?.records ?? const [];
    final breedings = caretaker
        ? context.watch<MyHomeController>().breedings
        : context.watch<BreedingController>().breedings;
    final care = [
      for (final r in records)
        if (r.breedingId == breedingId &&
            !isLockedPlan(type: r.type, timingKey: r.timingKey, name: r.name))
          r,
    ];
    final soon = vaxAddDays(today, 7);
    final open = [
      for (final r in care)
        if (!r.completed &&
            (r.scheduledDate ?? '').isNotEmpty &&
            planWritable(r, breedings, today, records))
          r,
    ]..sort((a, b) => a.scheduledDate!.compareTo(b.scheduledDate!));
    final overdue = open
        .where((r) => r.scheduledDate!.compareTo(today) < 0)
        .length;
    final dueSoon = open
        .where(
          (r) =>
              r.scheduledDate!.compareTo(today) >= 0 &&
              r.scheduledDate!.compareTo(soon) <= 0,
        )
        .length;
    final next = open.firstOrNull;
    final none = care.isEmpty;
    // Plan this pregnancy like her last one — one tap, then confirm.
    final previous = breeding == null
        ? null
        : previousPlanFrom(vax, breedingId);

    Widget badge(String text, Color fg, Color bg, Color border) => Container(
      margin: const EdgeInsets.only(left: 6),
      padding: const EdgeInsets.symmetric(horizontal: 6),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: fg),
      ),
    );

    final compact = CompactCardRows.of(context);
    return Container(
      key: Key('careRow-$breedingId'),
      padding: EdgeInsets.symmetric(horizontal: 4, vertical: compact ? 5 : 8),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      child: Row(
        children: [
          LucideIcon(
            none ? Lucide.triangleAlert : Lucide.syringe,
            size: 18,
            color: none ? AppColors.amber600 : AppColors.pink500,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    if (!compact)
                    Text(
                      context.t('afCareLabel'),
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                    if (overdue > 0)
                      badge(
                        context.t('vaxOverdueCount', {'n': overdue}),
                        AppColors.red700,
                        AppColors.red50,
                        AppColors.red200,
                      ),
                    if (dueSoon > 0)
                      badge(
                        context.t('vaxDueWeekCount', {'n': dueSoon}),
                        AppColors.amber700,
                        AppColors.amber50,
                        AppColors.amber200,
                      ),
                  ],
                ),
                Text(
                  (compact ? '${context.t('afCareLabel')} · ' : '') +
                  (none
                      ? context.t('afNoCarePlanned')
                      : next != null
                      ? context.t('afNextCare', {
                          'name': next.name,
                          'date': short(next.scheduledDate!),
                        })
                      : context.t('afAllCareDone')),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: compact ? 12.5 : 14,
                    fontWeight: FontWeight.w600,
                    color: none ? AppColors.amber800 : AppColors.neutral900,
                  ),
                ),
                if (vax != null &&
                    previous != null &&
                    previous.items.isNotEmpty)
                  InkWell(
                    key: const Key('usePreviousPlan'),
                    onTap: () => openUsePreviousPlanSheet(
                      context,
                      vax: vax,
                      breeding: breeding!,
                      plan: previous,
                    ),
                    child: Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const LucideIcon(
                            Lucide.rotateCcwClock,
                            size: 14,
                            color: AppColors.emerald700,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            context.t('previousPlanCardButton', {
                              'n': previous.items.length,
                            }),
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: AppColors.emerald700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          CardRowButton(
            key: Key('careRowOpen-$breedingId'),
            label: '${context.t(none ? 'afPlanCare' : 'afHerCare')} ›',
            onPressed: () => caretaker
                ? Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CaretakerHealthScreen(care: true, vaxSowId: sowId),
                    ),
                  )
                : openCareFor(context, sowId),
          ),
        ],
      ),
    );
  }
}

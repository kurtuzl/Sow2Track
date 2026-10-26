import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart'
    show plannedWeaningDays, vaxAddDays, vaxDaysBetween;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/card_info_row.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/pig_icons.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart'
    show readVaxController;
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import '../../state/vaccination_controller.dart';
import 'care_row.dart';
import 'litter_end_choice.dart';

typedef _Tone = ({Color strip, Color box, Color boxBorder, Color big});

/// Same tones as the gestation card's (on track / today / late) — pink is
/// After Farrowing's colour.
const ({_Tone onTrack, _Tone today, _Tone late}) _tones = (
  onTrack: (
    strip: AppColors.pink500,
    box: AppColors.pink50,
    boxBorder: AppColors.pink100,
    big: AppColors.pink700,
  ),
  today: (
    strip: AppColors.amber500,
    box: AppColors.amber50,
    boxBorder: AppColors.amber100,
    big: AppColors.amber900,
  ),
  late: (
    strip: AppColors.red600,
    box: AppColors.red50,
    boxBorder: AppColors.red100,
    big: AppColors.red700,
  ),
);

/// A sow After Farrowing on Sows in Gestation — the same card as In
/// Gestation's: one big number (days to weaning), then short rows (her
/// litter, who looks after her, her litter's care), and the weaning at the
/// bottom: a small "Weaned early?" link before its day, the button from it.
/// Same as Web's `AfterFarrowingCard`.
class AfterFarrowingCard extends StatelessWidget {
  const AfterFarrowingCard({
    super.key,
    required this.breeding,
    required this.sow,
    this.readOnly = false,
    this.caredBy,
  });

  /// Her farrowed breeding (the litter she's nursing).
  final Breeding breeding;
  final Sow sow;

  /// A caretaker's view: no weaning button (the Owner records it) and no
  /// Owner care row — just when weaning is due.
  final bool readOnly;

  /// Who farrowed her, already worked out by the caller ("You", "Ben", "The
  /// farm owner"); null = the Owner's own rule below.
  final String? caredBy;

  Future<void> _recordWeaning(BuildContext context) async {
    final today = todayString();
    final farrowed = breeding.farrowingDate!;
    var date = today;
    var reason = 'weaned';
    final picked = await showAppBottomSheet<String>(
      context,
      title: context.tRead('litterEndTitle', {'sow': sow.tagId}),
      child: StatefulBuilder(
        builder: (context, setSheet) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // What happened: weaned, all piglets died, or moved.
            LitterEndChoice(
              value: reason,
              keyPrefix: 'afterFarrowingReason',
              onChanged: (v) => setSheet(() => reason = v),
            ),
            const SizedBox(height: 10),
            DateField(
              label: context.t('litterEndDateLabel'),
              value: date,
              minDate: vaxAddDays(farrowed, 1),
              maxDate: today,
              onChanged: (v) => setSheet(() => date = v),
            ),
            const SizedBox(height: 20),
            PrimaryButton(
              key: const Key('afterFarrowingWeanSave'),
              label: context.t(litterEndButtonKey(reason)),
              onPressed: () => Navigator.of(context).pop(date),
            ),
          ],
        ),
      ),
    );
    if (picked == null || !context.mounted) return;
    final breedings = context.read<BreedingController>();
    final vax = readVaxController<VaccinationController>(context);
    try {
      await breedings.recordWeaning(breeding.id, picked, reason: reason);
      // Her Weaning plan is done (or gone); her litter's leftovers have ended.
      await vax?.load(silent: true);
      if (context.mounted) {
        showSnack(
          context,
          context.tRead(
            reason == 'weaned' ? 'weaningRecorded' : 'litterEndRecorded',
          ),
        );
      }
    } catch (error) {
      if (!context.mounted) return;
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead('couldNotRecordWeaning') : message,
        isError: true,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    String short(String iso) =>
        context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
    final farrowed = breeding.farrowingDate!;
    final rawDay = vaxDaysBetween(farrowed, today);
    final day = rawDay < 0 ? 0 : rawDay;
    final total = day > plannedWeaningDays ? day : plannedWeaningDays;
    final weaning = vaxAddDays(farrowed, plannedWeaningDays);
    final daysToWeaning = vaxDaysBetween(today, weaning);
    final tone = daysToWeaning < 0
        ? _tones.late
        : daysToWeaning == 0
        ? _tones.today
        : _tones.onTrack;
    final pct = ((day / total) * 100).round().clamp(0, 100);
    // Who farrowed her: the caretaker who recorded it (any may, once she
    // was close), else the one it was given to; you otherwise. Same as Web.
    final farrowedBy = breeding.farrowedBy;
    final caretakerName =
        (farrowedBy != null &&
                farrowedBy.role == 'Caretaker' &&
                farrowedBy.name.isNotEmpty
            ? farrowedBy.name
            : null) ??
        context
            .watch<CaretakerController?>()
            ?.caretakers
            .where((c) => c.id == breeding.farrowingCaretakerId)
            .firstOrNull
            ?.name;
    // Born today: piglets can't be weaned on the day they're born.
    final bornToday = farrowed.compareTo(today) >= 0;
    return Container(
      key: Key('afterFarrowingCard-${breeding.id}'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(height: 4, color: tone.strip),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  sow.tagId,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral900,
                  ),
                ),
                Text(
                  sow.breed.isEmpty ? '—' : sow.breed,
                  style: const TextStyle(
                    fontSize: 14,
                    color: AppColors.neutral500,
                  ),
                ),
                const SizedBox(height: 10),
                // One big number for what matters now: days to weaning.
                Container(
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
                              key: Key('afterFarrowingWeaning-${breeding.id}'),
                              daysToWeaning > 0
                                  ? TextSpan(
                                      children: [
                                        TextSpan(
                                          text: '$daysToWeaning ',
                                          style: const TextStyle(
                                            fontSize: 24,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        TextSpan(
                                          text: context.t('afDaysToWeaning'),
                                          style: const TextStyle(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w500,
                                          ),
                                        ),
                                      ],
                                    )
                                  : TextSpan(
                                      text: daysToWeaning == 0
                                          ? context.t('afWeanToday')
                                          : context.t('afWeaningLate', {
                                              'n': -daysToWeaning,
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
                            context.t('sowCardWeanOn', {
                              'date': short(weaning),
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
                          valueColor: AlwaysStoppedAnimation<Color>(tone.strip),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              context.t('afDayOfNursing', {
                                'day': day,
                                'total': total,
                              }),
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.neutral600,
                              ),
                            ),
                          ),
                          Text(
                            '$pct%',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: tone.big,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                // Her litter — what was recorded at farrowing.
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 4,
                    vertical: 8,
                  ),
                  decoration: const BoxDecoration(
                    border: Border(
                      top: BorderSide(color: AppColors.neutral100),
                    ),
                  ),
                  child: Row(
                    children: [
                      const PigIcon(
                        PigIconKind.sowWithPiglet,
                        size: 22,
                        color: AppColors.pink600,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              context.t('afLitterLabel'),
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.neutral500,
                              ),
                            ),
                            Text(
                              context.t('afBornAlive', {
                                'n': breeding.bornAlive ?? 0,
                                'date': short(farrowed),
                              }),
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                // Who farrowed her — same look as "Farrows her".
                CardInfoRow(
                  key: Key('afterFarrowingWho-${breeding.id}'),
                  icon: Lucide.user,
                  iconColor: caretakerName != null
                      ? AppColors.emerald600
                      : AppColors.neutral400,
                  label: context.t('afCaredByLabel'),
                  value: caredBy ?? caretakerName ?? context.t('heatWhoNobody'),
                  valueColor: (caredBy ?? caretakerName) != null
                      ? AppColors.emerald700
                      : AppColors.neutral900,
                ),
                // Her litter's care: what's next — or that none is planned.
                if (!readOnly) CareRow(breedingId: breeding.id, sowId: sow.id),
                const SizedBox(height: 12),
                // The weaning: a small link before its day, the button from it.
                if (readOnly)
                  Text(
                    context.t('afWeaningOwnerRecords', {'date': short(weaning)}),
                    key: Key('afterFarrowingOwnerWeans-${breeding.id}'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                  )
                else if (bornToday)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text(
                      context.t('afWeaningFrom', {
                        'date': short(vaxAddDays(farrowed, 1)),
                      }),
                      key: Key('afterFarrowingBornToday-${breeding.id}'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                  )
                else if (daysToWeaning <= 0)
                  PrimaryButton(
                    key: Key('afterFarrowingWean-${breeding.id}'),
                    label: context.t('recordWeaningButton'),
                    onPressed: () => _recordWeaning(context),
                  )
                else ...[
                  // Before her weaning day: the button shows (greyed, with
                  // its day) so it's never a surprise; early stays a link.
                  PrimaryButton(
                    key: Key('afterFarrowingWeanLater-${breeding.id}'),
                    label: context.t('recordWeaningFrom', {'date': short(weaning)}),
                    onPressed: null,
                  ),
                  Center(
                    child: TextButton(
                      key: Key('afterFarrowingWean-${breeding.id}'),
                      onPressed: () => _recordWeaning(context),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.neutral500,
                        textStyle: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w500,
                          decoration: TextDecoration.underline,
                        ),
                      ),
                      child: Text(context.t('afWeanedEarly')),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

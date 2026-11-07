import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/pregnancy_check.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../shared/widgets/pig_icons.dart';
import '../../shared/widgets/short_list.dart';
import '../../shared/widgets/sow_stage_chip.dart';

/// SowListCard's own colours (its pig badge and status dot) — a test keeps
/// them the same as the card.
const _badge = {
  'gestation': (
    bg: AppColors.emerald100,
    fg: AppColors.emerald700,
    bar: AppColors.emerald600,
  ),
  'awaiting': (
    bg: AppColors.amber100,
    fg: AppColors.amber700,
    bar: AppColors.amber500,
  ),
  'lactating': (
    bg: AppColors.pink100,
    fg: AppColors.pink700,
    bar: AppColors.pink500,
  ),
  'open': (
    bg: AppColors.blue100,
    fg: AppColors.blue700,
    bar: AppColors.blue500,
  ),
};

/// Her short row on Sow & Boar / Farm Sows (Short list on): the pig badge in
/// her stage's colour, name, breed · pen, and her card's status line. Tap:
/// her card. Same as Web's `SowShortRow`.
class SowShortRow extends StatelessWidget {
  const SowShortRow({
    super.key,
    required this.sow,
    required this.breedings,
    required this.onOpen,
  });

  final Sow sow;
  final List<Breeding> breedings;
  final VoidCallback onOpen;

  static int _dayOf(String breedingDate) {
    final start = parseDate(breedingDate);
    if (start == null) return 0;
    final days = calendarDaysBetween(start, nowInManila());
    return days < 0 ? 0 : days;
  }

  static int _daysFromTo(String from, String to) {
    final a = parseDate(from);
    final b = parseDate(to);
    if (a == null || b == null) return 0;
    return calendarDaysBetween(a, b);
  }

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    String short(String d) =>
        context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');

    // Same as SowListCard: her stage, tone and status line.
    final sowBreedings = breedings.where((b) => b.sowId == sow.id).toList();
    Breeding? lastFarrowed;
    for (final b in sowBreedings.where((b) => b.completed)) {
      final fd = b.farrowingDate;
      if (fd == null) continue;
      if (lastFarrowed == null || fd.compareTo(lastFarrowed.farrowingDate!) > 0) {
        lastFarrowed = b;
      }
    }
    final lastFarrowingDate = lastFarrowed?.farrowingDate;
    final stage = sowStageOrSaved(
      sowBreedings,
      today,
      savedInGestation: sow.isInGestation,
    );
    final life = sowLifecycleOf(sowBreedings, today);
    final pregnancy = life.status == SowLifecycle.gestation
        ? life.breeding
        : null;
    final waiting = stage == SowStage.awaiting
        ? sowBreedings
              .where(
                (b) =>
                    !b.completed && b.pregnancyStatus == Breeding.statusPending,
              )
              .firstOrNull
        : null;
    final lactation = noLiveLitter(life.breeding)
        ? null
        : lactationOf(sowBreedings, today);
    final tone = pregnancy != null
        ? 'gestation'
        : lactation != null
        ? 'lactating'
        : waiting != null
        ? 'awaiting'
        : 'open';
    final c = _badge[tone]!;

    final String statusLine;
    if (pregnancy != null) {
      statusLine = context.t('sbLineGestation', {
        'day': _dayOf(pregnancy.breedingDate),
        'date': short(pregnancy.expectedFarrowingDate),
      });
    } else if (lactation != null) {
      statusLine = context.t('sbLineLactation', {
        'day': lactation.day,
        'total': lactation.total,
        'date': short(lactation.weaningDate),
      });
    } else if (waiting != null) {
      final d = checkDayOf(waiting.breedingDate, today);
      final w = checkWindowsOf(waiting.breedingDate);
      final now = d >= firstWindowFrom && d <= firstWindowTo
          ? 1
          : d >= secondWindowFrom && d <= secondWindowTo
          ? 2
          : 0;
      final next = d < firstWindowFrom
          ? context.t('sowCardHeatFrom', {
              'date': short(w.first.from),
              'day': firstWindowFrom,
            })
          : now == 1
          ? context.t('sowCardHeatNow', {'date': short(w.first.to)})
          : d < secondWindowFrom
          ? context.t('sowCardHeat2From', {
              'date': short(w.second.from),
              'day': secondWindowFrom,
            })
          : now == 2
          ? context.t('sowCardHeat2Now', {'date': short(w.second.to)})
          : context.t('sowCardDecide');
      statusLine = '${context.t('sowCardDayN', {'day': d})} · $next';
    } else {
      final weaned =
          lastFarrowed?.weanedOn ??
          (lastFarrowingDate == null
              ? null
              : vaxAddDays(lastFarrowingDate, lactationWindowDays));
      final openDays = weaned == null ? null : _daysFromTo(weaned, today);
      statusLine = openDays != null && openDays > 0
          ? context.t('sbLineOpenDays', {'n': openDays})
          : context.t('readyForBreeding');
    }

    return InkWell(
      key: Key('sowRow-${sow.id}'),
      onTap: onOpen,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Row(
          children: [
            Container(
              key: const Key('sowRowBadge'),
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: c.bg,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Center(
                child: PigIcon(PigIconKind.sow, size: 22, color: c.fg),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    sow.tagId,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    '${sow.breed.isEmpty ? '—' : sow.breed}${sow.pen.trim().isEmpty ? '' : ' · ${context.t('penShort', {'pen': sow.pen.trim()})}'}',
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 2),
                  // Her card's status line (on a phone, under her name).
                  Row(
                    children: [
                      Container(
                        width: 7,
                        height: 7,
                        decoration: BoxDecoration(
                          color: c.bar,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text.rich(
                          TextSpan(
                            children: [
                              TextSpan(
                                text: context.t(sowStageLabelKey(stage)),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.neutral800,
                                ),
                              ),
                              TextSpan(text: ' · $statusLine'),
                            ],
                          ),
                          key: const Key('sowRowStatus'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.neutral600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            const RowChevron(),
          ],
        ),
      ),
    );
  }
}

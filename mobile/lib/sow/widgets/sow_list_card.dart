import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../models/vaccination_record.dart';
import '../../core/care_summary.dart';
import 'stage_care_card.dart';
import '../../shared/widgets/card_facts.dart';
import '../../shared/widgets/pig_icons.dart';
import 'care_plan_overview_sheet.dart';
import '../../state/vaccination_controller.dart';
import '../../core/date_utils.dart';
import '../../core/pregnancy_check.dart';
import '../../core/vaccination_timeline.dart';
import '../../shared/widgets/sow_stage_chip.dart';
import 'archive_sow_dialog.dart';
import '../../shared/widgets/lucide_icons.dart';
import 'identification_fields.dart';
import '../../home/widgets/litter_end_words.dart' show heatAfterLitter;
import '../../shared/widgets/confirm_dialog.dart';

/// The sow card on Sow Management — the same card for the Owner's list and
/// the Caretaker's (their own assigned sows), and the same as Web's
/// `SowCard`. Her name with a pig badge and her litters; then ONE big number
/// for what matters now, in a box tinted in her stage's colour (days to
/// farrow / a heat check timeline / days to weaning / ready for breeding);
/// her next care with a coloured chip; and her history as one small grey
/// line (empty facts left out). All derived from real breeding records.
class SowListCard extends StatelessWidget {
  const SowListCard({
    super.key,
    required this.sow,
    required this.breedings,
    required this.onTap,
    this.careRecords = const [],
    this.careController,
    this.onOpenFullPlan,
    this.onOpenWork,
  });

  /// "Breeding & Farrowing →" (or "Breed her →" when Open) on her status
  /// line — the Owner's list. Null: no link (the caretaker's list).
  final void Function(bool open)? onOpenWork;

  /// The Owner's or the caretaker's own care controller — Mark done in the
  /// care overview (null = view only).
  final VaccinationController? careController;

  /// "Open full plan" in the care overview.
  final VoidCallback? onOpenFullPlan;

  final Sow sow;

  /// Vaccination / medication / practice records — for her "Next" care line
  /// (In Gestation / After Farrowing). Only hers are used.
  final List<VaccinationRecord> careRecords;

  /// Breedings (the farm's, or the caretaker's own) — this card filters down
  /// to the ones for this sow itself (never another sow's).
  final List<Breeding> breedings;
  final VoidCallback onTap;

  /// Whole days since [breedingDate] (Manila calendar days, never negative).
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

    final sowBreedings = breedings.where((b) => b.sowId == sow.id).toList();
    final completed = sowBreedings.where((b) => b.completed).toList();
    final totalFarrowings = completed.length;
    Breeding? lastFarrowed;
    for (final b in completed) {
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
    // Pregnant (confirmed) — the day / bar / due date.
    final pregnancy = life.status == SowLifecycle.gestation
        ? life.breeding
        : null;
    // Bred, waiting for her pregnancy check (no farrowing date yet).
    final waiting = stage == SowStage.awaiting
        ? sowBreedings
              .where(
                (b) =>
                    !b.completed && b.pregnancyStatus == Breeding.statusPending,
              )
              .firstOrNull
        : null;
    // Nursing her litter: day of lactation and weaning date (none when no
    // piglets were born alive — her cycle ended at farrowing).
    final lactation = noLiveLitter(life.breeding) ? null : lactationOf(sowBreedings, today);
    // What's next in her current stage's care (none when Open).
    final stageCare = stageCareItems(
      [
        for (final r in careRecords)
          if (r.sowId == sow.id) r,
      ],
      sowBreedings,
      today,
    );
    final tone = pregnancy != null
        ? _tones[_Tone.gestation]!
        : lactation != null
        ? _tones[_Tone.lactating]!
        : waiting != null
        ? _tones[_Tone.awaiting]!
        : _tones[_Tone.open]!;

    // ── Her status, as one short line (the work is on Breeding & Farrowing) ──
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
      // Open: how long since she weaned (a sow open a long time costs feed).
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
    final isOpen = pregnancy == null && lactation == null && waiting == null;
    // Open after a litter: when her heat comes (the app's own rule after a
    // litter ends — nursed 21+ days: soon; less: her second heat). Same as Web.
    final litterEnd = isOpen && lastFarrowingDate != null && !sowBreedings.any((b) => !b.completed)
        ? (lastFarrowed?.weanedOn ?? (noLiveLitter(lastFarrowed) ? lastFarrowingDate : null))
        : null;
    final nursedDays = litterEnd == null || lastFarrowingDate == null
        ? 0
        : vaxDaysBetween(lastFarrowingDate, litterEnd).clamp(0, 999);
    final heat = litterEnd == null ? null : heatAfterLitter(litterEnd, nursedDays, short);
    final heatFrom = litterEnd == null ? null : vaxAddDays(litterEnd, nursedDays >= 21 ? 4 : 25);
    final heatTo = litterEnd == null ? null : vaxAddDays(litterEnd, nursedDays >= 21 ? 7 : 28);
    final resting = heatFrom != null && today.compareTo(heatFrom) < 0;
    final showHeat = heat != null && heatTo != null && today.compareTo(heatTo) <= 0;
    final noLiveLast = noLiveLitter(lastFarrowed) && litterEnd == lastFarrowingDate;
    final shownStatus = resting && heat != null
        ? context.t('sbLineResting', {'date': heat.date})
        : statusLine;
    // Her record: average born alive over her litters.
    final sizes = [
      for (final b in completed)
        if (b.bornAlive != null) b.bornAlive!,
    ];
    final avg = sizes.isEmpty
        ? null
        : (sizes.reduce((x, y) => x + y) / sizes.length * 10).round() / 10;
    final avgText = avg == null
        ? '—'
        : (avg == avg.roundToDouble() ? avg.toInt().toString() : avg.toString());


    // A plain record card — not the work page's coloured one. Same as Web.
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                // Her pig badge in her stage's colour — the one colour on the card.
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: tone.badgeBg,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Center(
                    child: PigIcon(
                      PigIconKind.sow,
                      size: 24,
                      color: tone.badgeFg,
                    ),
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
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: AppColors.neutral900,
                        ),
                      ),
                      Text(
                        '${sow.breed.isEmpty ? '—' : sow.breed}${sow.pen.trim().isEmpty ? '' : ' · ${context.t('penShort', {'pen': sow.pen.trim()})}'}',
                        key: const Key('sowCardSubtitle'),
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppColors.neutral500,
                        ),
                      ),
                      IdTypeBadge(type: sow.idType, pen: '', boar: false),
                    ],
                  ),
                ),
              ],
            ),
            if (sow.looks.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                sow.looks,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  fontStyle: FontStyle.italic,
                  color: AppColors.neutral600,
                ),
              ),
            ],
            const SizedBox(height: 10),
            // Her record.
            RecordStats(
              key: const Key('sowCardRecord'),
              stats: [
                ('$totalFarrowings', context.t('sbFarrowings')),
                (avgText, context.t('sbAvgBornAlive')),
                (
                  lastFarrowingDate == null ? '—' : short(lastFarrowingDate),
                  context.t('sbLastFarrowed'),
                ),
              ],
            ),
            // Open after a litter: when her heat comes.
            if (showHeat) ...[
              const SizedBox(height: 8),
              Container(
                key: const Key('sowCardHeat'),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: tone.panel,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: tone.panelBorder),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t(heat.soon ? 'sbHeatWatch' : 'sbHeatSecond', {'date': heat.date}),
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: tone.big),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      context.t('sbHeatSigns'),
                      style: const TextStyle(fontSize: 12, height: 1.4, color: AppColors.neutral600),
                    ),
                    if (noLiveLast) ...[
                      const SizedBox(height: 8),
                      Container(
                        key: const Key('sowCardNoLive'),
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: AppColors.amber50,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          context.t('sbNoLiveVet'),
                          style: const TextStyle(fontSize: 12, color: AppColors.amber800),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
            // Her next care — tap for her whole plan.
            if (nextCareItem(stageCare) != null) ...[
              const SizedBox(height: 8),
              SowCardNextCare(
                items: stageCare,
                onTap: () => openCarePlanOverviewSheet(
                  context,
                  sowLabel: sow.tagId,
                  afterFarrowing: pregnancy == null,
                  items: stageCare,
                  controller: careController,
                  onOpenFull: onOpenFullPlan,
                ),
              ),
            ],
            // Her status — one small line; the work is on Breeding & Farrowing.
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 10),
              child: Divider(height: 1, color: AppColors.neutral100),
            ),
            Row(
              key: const Key('sowCardStatus'),
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(color: tone.bar, shape: BoxShape.circle),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text.rich(
                    TextSpan(children: [
                      TextSpan(
                        text: context.t(sowStageLabelKey(stage)),
                        style: const TextStyle(
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral800,
                        ),
                      ),
                      TextSpan(text: ' · $shownStatus'),
                    ]),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                  ),
                ),
                if (onOpenWork != null)
                  TextButton(
                    key: const Key('sowCardToWork'),
                    onPressed: () async {
                      // Before her heat: ask first (the Owner decides).
                      if (isOpen && resting && heat != null) {
                        final ok = await showConfirmDialog(
                          context,
                          icon: Lucide.hourglass,
                          iconColor: AppColors.amber600,
                          iconBackground: AppColors.amber100,
                          title: context.tRead('breedEarlyTitle', {'sow': sow.tagId}),
                          message: context.tRead(
                            heat.soon ? 'breedEarlyBodySoon' : 'breedEarlyBodySecond',
                            {'date': heat.date},
                          ),
                          cancelLabel: context.tRead('breedEarlyWait'),
                          confirmLabel: context.tRead('breedEarlyAnyway'),
                          confirmColor: AppColors.emerald600,
                        );
                        if (!ok) return;
                      }
                      onOpenWork!(isOpen);
                    },
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.emerald700,
                      textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      minimumSize: const Size(0, 32),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    child: Text(context.t(isOpen ? 'sbBreedHer' : 'sbOpen')),
                  ),
              ],
            ),
            CardFacts(
              key: const Key('sowCardHistory'),
              facts: [
                if (sow.weight.isNotEmpty) (Lucide.scale, '${sow.weight} kg'),
                if (sow.createdAt != null)
                  (
                    Lucide.calendarCheck,
                    context.t('sowCardRegistered', {
                      'date': context.fmtDate(sow.createdAt!.toIso8601String()),
                    }),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Three small boxes in a row — her record (farrowings, average born alive,
/// last farrowed) or a boar's (sows bred, times used, last bred). Same as Web.
class RecordStats extends StatelessWidget {
  const RecordStats({super.key, required this.stats});

  final List<(String value, String label)> stats;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < stats.length; i++)
              Expanded(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 7),
                  decoration: BoxDecoration(
                    border: i < stats.length - 1
                        ? const Border(right: BorderSide(color: AppColors.neutral100))
                        : null,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        stats[i].$1,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.neutral900,
                        ),
                      ),
                      Text(
                        stats[i].$2.toUpperCase(),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 9.5,
                          letterSpacing: 0.3,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

enum _Tone { gestation, awaiting, lactating, open }

typedef _ToneColors = ({
  Color strip,
  Color badgeBg,
  Color badgeFg,
  Color panel,
  Color panelBorder,
  Color big,
  Color bar,
  Color track,
});

/// Each card wears its stage's colour (same as the stage chips and Web).
const Map<_Tone, _ToneColors> _tones = {
  _Tone.gestation: (
    strip: AppColors.emerald500,
    badgeBg: AppColors.emerald100,
    badgeFg: AppColors.emerald700,
    panel: AppColors.emerald50,
    panelBorder: AppColors.emerald100,
    big: AppColors.emerald700,
    bar: AppColors.emerald600,
    track: AppColors.emerald100,
  ),
  _Tone.awaiting: (
    strip: AppColors.amber500,
    badgeBg: AppColors.amber100,
    badgeFg: AppColors.amber700,
    panel: AppColors.amber50,
    panelBorder: AppColors.amber100,
    big: AppColors.amber900,
    bar: AppColors.amber500,
    track: AppColors.amber100,
  ),
  _Tone.lactating: (
    strip: AppColors.pink500,
    badgeBg: AppColors.pink100,
    badgeFg: AppColors.pink700,
    panel: AppColors.pink50,
    panelBorder: AppColors.pink100,
    big: AppColors.pink700,
    bar: AppColors.pink500,
    track: AppColors.pink100,
  ),
  _Tone.open: (
    strip: AppColors.blue500,
    badgeBg: AppColors.blue100,
    badgeFg: AppColors.blue700,
    panel: AppColors.blue50,
    panelBorder: AppColors.blue100,
    big: AppColors.blue700,
    bar: AppColors.blue500,
    track: AppColors.blue100,
  ),
};

/// Dimmed card in the "Archived Sows" section — Figma `SowProfile.tsx`.
class ArchivedSowCard extends StatelessWidget {
  const ArchivedSowCard({super.key, required this.sow, required this.onTap});

  final Sow sow;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final archivedAt = sow.archivedAt;

    return Opacity(
      opacity: 0.6,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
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
                          sow.tagId,
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral700,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          sow.breed.isEmpty ? '—' : sow.breed,
                          style: const TextStyle(
                            fontSize: 14,
                            color: AppColors.neutral500,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  _Chip(
                    text: context.t('archived'),
                    foreground: AppColors.neutral500,
                    background: AppColors.neutral100,
                  ),
                ],
              ),
              if (archivedAt != null) ...[
                const SizedBox(height: 8),
                Text(
                  context.t('archivedOn', {
                        'date': context.fmtDate(archivedAt.toIso8601String()),
                      }) +
                      (sow.archiveReason != null
                          ? ' · ${context.t(archiveReasonKey(sow.archiveReason!))}'
                          : ''),
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral400,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Status badge — Figma `getStatusColor`: In Gestation → emerald, Open → blue,
/// anything else → neutral.
class SowStatusPill extends StatelessWidget {
  const SowStatusPill({super.key, required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    Color fg;
    Color bg;
    String label;
    switch (status) {
      case Sow.statusInGestation:
        fg = AppColors.emerald700;
        bg = AppColors.emerald50;
        label = context.t('inGestation');
      case Sow.statusOpen:
        fg = AppColors.blue700;
        bg = AppColors.blue50;
        label = context.t('openStatus');
      default:
        fg = AppColors.neutral700;
        bg = AppColors.neutral50;
        label = status;
    }
    return _Chip(text: label, foreground: fg, background: bg);
  }
}

class _Chip extends StatelessWidget {
  const _Chip({
    required this.text,
    required this.foreground,
    required this.background,
  });

  final String text;
  final Color foreground;
  final Color background;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: foreground,
        ),
      ),
    );
  }
}

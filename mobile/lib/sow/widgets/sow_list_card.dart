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
import '../../core/parity.dart';
import '../../core/pregnancy_check.dart';
import '../../core/vaccination_timeline.dart';
import '../../shared/widgets/sow_stage_chip.dart';
import 'archive_sow_dialog.dart';
import '../../shared/widgets/lucide_icons.dart';
import 'identification_fields.dart';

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
  });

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
    // Nursing her litter: day of lactation and weaning date.
    final lactation = lactationOf(sowBreedings, today);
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

    // ── The main box: one big number for what matters now ──
    Widget main;
    if (pregnancy != null) {
      final day = _dayOf(pregnancy.breedingDate);
      final total = pregnancy.gestationDays;
      final progress = total <= 0
          ? 0
          : (day / total * 100).round().clamp(0, 100);
      final left = _daysFromTo(today, pregnancy.expectedFarrowingDate);
      main = Column(
        key: const Key('sowCardGestation'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _BigRow(
            key: const Key('sowCardDue'),
            big: left > 0 ? '$left' : null,
            bigLabel: left > 0
                ? context.t('sowCardDaysToFarrow')
                : left == 0
                ? context.t('sowCardFarrowToday')
                : context.t('sowCardDaysLate', {'n': -left}),
            color: left > 0
                ? tone.big
                : (left == 0 ? AppColors.amber700 : AppColors.red600),
            side: context.t('sowCardDueOn', {
              'date': short(pregnancy.expectedFarrowingDate),
            }),
          ),
          const SizedBox(height: 8),
          _Bar(value: progress / 100, color: tone.bar, track: tone.track),
          const SizedBox(height: 6),
          _SmallRow(
            left: context.t('dayXofY', {'day': day, 'total': total}),
            right: '$progress%',
            rightColor: tone.big,
          ),
        ],
      );
    } else if (lactation != null) {
      final weanLeft = _daysFromTo(today, lactation.weaningDate).clamp(0, 999);
      final piglets = lastFarrowed?.bornAlive;
      main = Column(
        key: const Key('sowCardLactation'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _BigRow(
            big: '$weanLeft',
            bigLabel: context.t('sowCardDaysToWeaning'),
            color: tone.big,
            side: context.t('sowCardWeanOn', {
              'date': short(lactation.weaningDate),
            }),
          ),
          const SizedBox(height: 8),
          _Bar(
            value: lactation.day / lactation.total,
            color: tone.bar,
            track: tone.track,
          ),
          const SizedBox(height: 6),
          _SmallRow(
            left: context.t('dayXofY', {
              'day': lactation.day,
              'total': lactation.total,
            }),
            right: piglets != null && piglets > 0
                ? context.t('sowCardPiglets', {'n': piglets})
                : null,
            rightColor: tone.big,
          ),
        ],
      );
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
      main = Column(
        key: const Key('sowCardAwaiting'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _BigRow(
            big: null,
            bigLabel: context.t('sowCardDayN', {'day': d}),
            bigLabelSize: 22,
            color: tone.big,
            side: context.t('sowCardBredOn', {
              'date': short(waiting.breedingDate),
            }),
          ),
          const SizedBox(height: 2),
          Text(
            next,
            key: const Key('sowCardWaitingNext'),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.amber700,
            ),
          ),
          const SizedBox(height: 10),
          // Her two heat check windows on a line, with a dot for today.
          _HeatTimeline(day: d, now: now, track: tone.track),
          const SizedBox(height: 4),
          _SmallRow(
            left: context.t('sowCardWindow1', {
              'from': short(w.first.from),
              'to': short(w.first.to),
            }),
            right: context.t('sowCardWindow2', {
              'from': short(w.second.from),
              'to': short(w.second.to),
            }),
            rightColor: AppColors.neutral500,
            size: 11,
          ),
        ],
      );
    } else {
      // Open: how long since she weaned (a sow open a long time costs feed).
      // Her recorded weaning, else when her litter's time ended (37 days).
      final weaned =
          lastFarrowed?.weanedOn ??
          (lastFarrowingDate == null
              ? null
              : vaxAddDays(lastFarrowingDate, lactationWindowDays));
      final openDays = weaned == null ? null : _daysFromTo(weaned, today);
      main = Column(
        key: const Key('sowCardReady'),
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('readyForBreeding'),
            style: TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w700,
              color: tone.big,
            ),
          ),
          if (openDays != null && openDays > 0) ...[
            const SizedBox(height: 2),
            Text(
              context.t('sowCardOpenFor', {'n': openDays}),
              key: const Key('sowCardOpenDays'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
            ),
          ],
        ],
      );
    }

    // How many times she has given birth, in plain words.
    final litters = parityLabel(context, totalFarrowings);

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral100),
          boxShadow: const [
            BoxShadow(
              color: Color(0x0A000000),
              blurRadius: 3,
              offset: Offset(0, 1),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Her stage's colour, as a strip on top.
            Container(
              key: const Key('sowCardStrip'),
              height: 4,
              color: tone.strip,
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: tone.badgeBg,
                          shape: BoxShape.circle,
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
                                fontSize: 18,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${sow.breed.isEmpty ? '—' : sow.breed} · $litters',
                              key: const Key('sowCardSubtitle'),
                              style: const TextStyle(
                                fontSize: 14,
                                color: AppColors.neutral500,
                              ),
                            ),
                            IdTypeBadge(
                              type: sow.idType,
                              pen: sow.pen,
                              boar: false,
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      SowStageChip(stage: stage),
                    ],
                  ),
                  const SizedBox(height: 14),
                  // 1. What matters now — one big number in her stage's colour.
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: tone.panel,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: tone.panelBorder),
                    ),
                    child: main,
                  ),
                  // 2. Her next care — with a coloured chip.
                  if (nextCareItem(stageCare) != null) ...[
                    const SizedBox(height: 12),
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
                  // 3. Her facts at the foot — small icons; empty ones left out.
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 12),
                    child: Divider(height: 1, color: AppColors.neutral100),
                  ),
                  CardFacts(
                    key: const Key('sowCardHistory'),
                    facts: [
                      if (lastFarrowingDate != null)
                        (
                          Lucide.baby,
                          context.t('sowCardLastFarrowed', {
                            'date': context.fmtDate(lastFarrowingDate),
                          }),
                        ),
                      if (sow.weight.isNotEmpty)
                        (Lucide.scale, '${sow.weight} kg'),
                      if (sow.createdAt != null)
                        (
                          Lucide.calendarCheck,
                          context.t('sowCardRegistered', {
                            'date': context.fmtDate(
                              sow.createdAt!.toIso8601String(),
                            ),
                          }),
                        ),
                    ],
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

/// "69 days to farrow" (big number + label) and a small note on the right.
class _BigRow extends StatelessWidget {
  const _BigRow({
    super.key,
    required this.big,
    required this.bigLabel,
    required this.color,
    required this.side,
    this.bigLabelSize,
  });

  final String? big;
  final String bigLabel;
  final Color color;
  final String side;

  /// When there's no number, the label itself is the big text.
  final double? bigLabelSize;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Text.rich(
            TextSpan(
              children: [
                if (big != null)
                  TextSpan(
                    text: '$big ',
                    style: const TextStyle(
                      fontSize: 24,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                TextSpan(
                  text: bigLabel,
                  style: TextStyle(
                    fontSize: big != null ? 14 : (bigLabelSize ?? 17),
                    fontWeight: big != null ? FontWeight.w500 : FontWeight.w700,
                  ),
                ),
              ],
            ),
            style: TextStyle(color: color),
          ),
        ),
        const SizedBox(width: 8),
        Text(
          side,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral600,
          ),
        ),
      ],
    );
  }
}

/// A small line under the bar: "Day 45 of 114 …… 39%".
class _SmallRow extends StatelessWidget {
  const _SmallRow({
    required this.left,
    this.right,
    required this.rightColor,
    this.size = 12,
  });

  final String left;
  final String? right;
  final Color rightColor;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            left,
            style: TextStyle(fontSize: size, color: AppColors.neutral600),
          ),
        ),
        if (right != null)
          Text(
            right!,
            style: TextStyle(
              fontSize: size,
              fontWeight: FontWeight.w600,
              color: rightColor,
            ),
          ),
      ],
    );
  }
}

/// Her two heat check windows (Day 18–24, 38–45) on a line from breeding to
/// the decision day, the open one filled, with a dot for today. Same as Web.
class _HeatTimeline extends StatelessWidget {
  const _HeatTimeline({
    required this.day,
    required this.now,
    required this.track,
  });

  final int day;

  /// 1 / 2 = that window is open now; 0 = neither.
  final int now;
  final Color track;

  static const double _days = secondWindowTo + 1;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      key: const Key('sowCardHeatTimeline'),
      height: 16,
      child: LayoutBuilder(
        builder: (context, box) {
          final w = box.maxWidth;
          double x(num d) => (d / _days).clamp(0, 1) * w;
          Widget window(int from, int to, bool active) => Positioned(
            left: x(from),
            width: x(to - from + 1),
            top: 2,
            height: 12,
            child: Container(
              decoration: BoxDecoration(
                color: active ? AppColors.amber500 : AppColors.white,
                borderRadius: BorderRadius.circular(999),
                border: active ? null : Border.all(color: AppColors.amber200),
              ),
            ),
          );
          return Stack(
            clipBehavior: Clip.none,
            children: [
              Positioned(
                left: 0,
                right: 0,
                top: 6,
                height: 4,
                child: Container(
                  decoration: BoxDecoration(
                    color: track,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              window(firstWindowFrom, firstWindowTo, now == 1),
              window(secondWindowFrom, secondWindowTo, now == 2),
              Positioned(
                left: x(day.clamp(0, _days)) - 7,
                top: 1,
                child: Container(
                  width: 14,
                  height: 14,
                  decoration: BoxDecoration(
                    color: AppColors.amber700,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.white, width: 2),
                    boxShadow: const [
                      BoxShadow(color: Color(0x33000000), blurRadius: 2),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// A rounded progress bar (gestation / lactation).
class _Bar extends StatelessWidget {
  const _Bar({
    required this.value,
    required this.color,
    this.track = AppColors.neutral200,
  });

  final double value;
  final Color color;
  final Color track;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: LinearProgressIndicator(
        value: value.clamp(0, 1).toDouble(),
        minHeight: 8,
        backgroundColor: track,
        valueColor: AlwaysStoppedAnimation<Color>(color),
      ),
    );
  }
}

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

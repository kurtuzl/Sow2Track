import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/care_summary.dart';
import '../../core/cycle_status.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../core/pregnancy_check.dart';
import '../../models/breeding.dart';
import '../../core/gestation.dart' show gestationTagOf, lostReasonKeys;
import '../../core/vaccination_timeline.dart' show vaxDaysBetween;
import '../../state/auth_controller.dart';
import '../../state/breeding_controller.dart';
import '../../home/widgets/litter_end_words.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/health_icon.dart';

/// "Reproductive History" card on Sow Details — Figma `SowDetails.tsx`.
/// One block per breeding cycle. The "Cycle #" label is the chronological cycle
/// number (Cycle #1 = the sow's first reproductive cycle by record creation
/// time, highest number = most recent); the list is then displayed strictly by
/// that number, highest first (Cycle #4 → #3 → #2 → #1). Active/completed status
/// never affects the number or the order.
/// [dayOf] / [progressOf] are the client-side gestation-day / progress
/// computations from `SowController`.
///
/// [onViewAssessments] opens the read-only per-cycle Health Assessments sheet
/// (Figma `SowDetails` → "View Health Assessments"), scoped to that one
/// gestation cycle — it never mixes another cycle's assessments in, and keeps
/// working after the cycle is completed / farrowed.
class ReproductiveHistory extends StatelessWidget {
  const ReproductiveHistory({
    super.key,
    required this.breedings,
    required this.dayOf,
    required this.progressOf,
    required this.onViewAssessments,
    this.boarLabel,
    this.careOf,
    this.onViewCare,
    this.checksOf,
    this.onEditFarrowing,
    this.onDeleteCycle,
    this.onFixLitter,
  });

  /// Owner only: "Fix this record" under her latest litter end (before she's
  /// bred again). Null = not shown. Same as Web.
  final void Function(Breeding breeding)? onFixLitter;

  /// Owner only: a visible "Delete cycle" on every cycle (warning + code
  /// first). Null = not shown (the Caretaker's view). Same as Web.
  final void Function(Breeding breeding, int cycleNumber)? onDeleteCycle;

  /// Owner only: a quiet "Edit farrowing" on each farrowed cycle (Remove is
  /// inside that form). Null = not shown (the Caretaker's view). Same as Web.
  final void Function(Breeding breeding)? onEditFarrowing;

  final List<Breeding> breedings;
  final int Function(Breeding) dayOf;
  final int Function(Breeding) progressOf;
  final void Function(Breeding breeding, int cycleNumber) onViewAssessments;

  /// Resolves a stored boarId (the boar's document id) to its number for the
  /// per-attempt line. Falls back to the raw value when null / unresolved.
  final String Function(String? boarId)? boarLabel;

  /// This cycle's care (vaccines / medications / practices) — a summary line
  /// and a "View Care Records" button per cycle. Null = not shown.
  final List<CareItem> Function(Breeding)? careOf;
  final void Function(Breeding breeding, int cycleNumber)? onViewCare;

  /// This cycle's heat checks / scans (guided pregnancy check). Null = not shown.
  final List<PregnancyCheck> Function(Breeding)? checksOf;

  @override
  Widget build(BuildContext context) {
    // Rank every breeding for this sow oldest -> newest (by record creation
    // time) so Cycle #1 is the first reproductive cycle, then display strictly
    // by that cycle number, highest first — independent of breeding date or
    // active/completed status.
    final chronological = [...breedings]..sort(Breeding.compareChronology);
    final cycleNumbers = <String, int>{
      for (var i = 0; i < chronological.length; i++) chronological[i].id: i + 1,
    };
    final ordered = [...breedings]..sort(
        (a, b) => (cycleNumbers[b.id] ?? 0).compareTo(cycleNumbers[a.id] ?? 0),
      );

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('reproductiveHistory'),
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 16),
          if (breedings.isEmpty)
            Text(
              context.t('noReproductiveHistory'),
              style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
            )
          else
            for (var i = 0; i < ordered.length; i++) ...[
              _CycleEntry(
                latest: i == 0,
                block: _CycleBlock(
                  latest: i == 0,
                  breeding: ordered[i],
                  cycleNumber: cycleNumbers[ordered[i].id] ?? (ordered.length - i),
                  dayOf: dayOf,
                  progressOf: progressOf,
                  onViewAssessments: onViewAssessments,
                  boarLabel: boarLabel,
                  care: careOf?.call(ordered[i]),
                  onViewCare: onViewCare,
                  checks: checksOf?.call(ordered[i]) ?? const [],
                  onEditFarrowing: onEditFarrowing,
                  onDeleteCycle: onDeleteCycle,
                  // Her latest litter, before she's bred again: fixable.
                  onFixLitter:
                      breedings.any(
                        (x) =>
                            x.id != ordered[i].id &&
                            x.breedingDate.compareTo(
                                  ordered[i].farrowingDate ?? '',
                                ) >
                                0,
                      )
                      ? null
                      : onFixLitter,
                ),
              ),
              if (i != ordered.length - 1) const SizedBox(height: 10),
            ],
        ],
      ),
    );
  }
}

/// Her latest cycle shows open; an older one is one line until tapped.
class _CycleEntry extends StatefulWidget {
  const _CycleEntry({required this.latest, required this.block});

  final bool latest;
  final _CycleBlock block;

  @override
  State<_CycleEntry> createState() => _CycleEntryState();
}

class _CycleEntryState extends State<_CycleEntry> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    if (widget.latest || _open) return widget.block;
    final b = widget.block.breeding;
    final st = cycleStatusOf(b, todayString());
    final status = context.t(st.key);
    final line = !b.completed
        ? '${context.t('nowBredTick', {'date': context.fmtDate(b.breedingDate)})} · $status'
        : [
            if (b.farrowingDate != null) context.t('nowFarrowedTick', {'date': context.fmtDate(b.farrowingDate)}),
            if (b.bornAlive != null) context.t('factBornAlive', {'n': b.bornAlive!}),
            status[0].toLowerCase() + status.substring(1),
          ].join(' · ');
    return InkWell(
      key: Key('cycleLine-${b.id}'),
      onTap: () => setState(() => _open = true),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: AppColors.neutral50,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.neutral100),
        ),
        child: Row(
          children: [
            Text(
              context.t('cycleNumber', {'n': widget.block.cycleNumber}),
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(line, style: const TextStyle(fontSize: 13, color: AppColors.neutral600)),
            ),
            const LucideIcon(Lucide.chevronRight, size: 18, color: AppColors.neutral400),
          ],
        ),
      ),
    );
  }
}

class _CycleBlock extends StatelessWidget {
  const _CycleBlock({
    this.latest = false,
    required this.breeding,
    required this.cycleNumber,
    required this.dayOf,
    required this.progressOf,
    required this.onViewAssessments,
    this.boarLabel,
    this.care,
    this.onViewCare,
    this.checks = const [],
    this.onEditFarrowing,
    this.onDeleteCycle,
    this.onFixLitter,
  });

  /// Her newest cycle: "Cycle #3 · now" / "· latest".
  final bool latest;
  final void Function(Breeding breeding)? onFixLitter;
  final void Function(Breeding breeding)? onEditFarrowing;
  final void Function(Breeding breeding, int cycleNumber)? onDeleteCycle;
  final Breeding breeding;
  final int cycleNumber;
  final int Function(Breeding) dayOf;
  final int Function(Breeding) progressOf;
  final void Function(Breeding breeding, int cycleNumber) onViewAssessments;
  final String Function(String? boarId)? boarLabel;
  final List<CareItem>? care;
  final void Function(Breeding breeding, int cycleNumber)? onViewCare;
  final List<PregnancyCheck> checks;

  @override
  Widget build(BuildContext context) {
    final b = breeding;
    final isActive = !b.completed;
    final st = cycleStatusOf(b, todayString());
    final notes = _notes(b).trim();
    final myUid = context.watch<AuthController>().user?.uid;

    final cells = <Widget>[
      _Cell(label: context.t('breedingDate'), value: context.fmtDate(b.breedingDate)),
      _Cell(
        label: context.t('expectedFarrowingLabel'),
        value: context.fmtDate(b.expectedFarrowingDate),
      ),
      _Cell(
        label: context.t('expectedGestationDaysLabel'),
        value: context.t('daysLeftShort', {'n': b.gestationDays}),
      ),
      if (!isActive) ...[
        _Cell(
          label: context.t('actualFarrowingLabel'),
          value: b.farrowingDate != null ? context.fmtDate(b.farrowingDate) : '—',
          bold: true,
        ),
        _Cell(
          label: context.t('actualGestationDaysLabel'),
          value: b.actualGestationDays != null
              ? context.t('daysLeftShort', {'n': b.actualGestationDays!})
              : '—',
          bold: true,
          tag: switch (gestationTagOf(b.actualGestationDays)) {
            'early' => context.t('gestationTagEarly'),
            'late' => context.t('gestationTagLate'),
            'normal' => context.t('gestationTagNormal'),
            _ => null,
          },
          tagGood: gestationTagOf(b.actualGestationDays) == 'normal',
        ),
        if (b.farrowedBy != null)
          _Cell(
            label: context.t('farrowedByLabel'),
            value: b.farrowedBy!.userId == myUid
                ? context.t('youLabel')
                : '${b.farrowedBy!.name} (${b.farrowedBy!.role})',
            bold: true,
          ),
        _Cell(
          label: context.t('totalBorn'),
          value: b.totalBorn?.toString() ?? '—',
          bold: true,
        ),
        _Cell(
          label: context.t('bornAlive'),
          value: b.bornAlive?.toString() ?? '—',
          bold: true,
          labelColor: AppColors.emerald600,
          valueColor: AppColors.emerald700,
        ),
        _Cell(label: context.t('stillborn'), value: '${b.stillborn ?? 0}'),
        _Cell(label: context.t('mummified'), value: '${b.mummified ?? 0}'),
        // How her litter ended: weaned, all died, gone early (or, older, moved).
        if ((b.weanedOn ?? '').isNotEmpty)
          _Cell(
            label: context.t('cycleWeaningLabel'),
            value: context.t(litterEndSummaryKey(b.litterEndReason), {
              'date': context.fmtDate(b.weanedOn!),
            }),
            sub: litterEndDetails(context, b),
            bold: true,
          ),
        // Another sow's piglets taken to her during this litter.
        for (final g in context.watch<BreedingController>().breedings)
          if (g.litterTakenSowId == b.sowId &&
              (g.weanedOn ?? '').isNotEmpty &&
              b.farrowingDate != null &&
              g.weanedOn!.compareTo(b.farrowingDate!) >= 0 &&
              ((b.weanedOn ?? '').isEmpty ||
                  g.weanedOn!.compareTo(b.weanedOn!) <= 0))
            _Cell(
              label: context.t('litterHistGotLabel'),
              value: context.t('litterHistGot', {
                'sow': g.sowNumber,
                'date': context.fmtDate(g.weanedOn!),
              }),
              bold: true,
            ),
      ],
    ];

    PopupMenuItem<String> item(String value, Key key, LucideGlyph icon, String label, {Color color = AppColors.neutral700}) =>
        PopupMenuItem<String>(
          key: key,
          value: value,
          child: Row(
            children: [
              LucideIcon(icon, size: 16, color: color),
              const SizedBox(width: 12),
              Text(label, style: TextStyle(color: color)),
            ],
          ),
        );
    final menu = <PopupMenuItem<String>>[
      if (onEditFarrowing != null && b.completed && b.farrowingDate != null)
        item('edit', Key('editFarrowing-${b.id}'), Lucide.pencil, context.t('editFarrowingShort')),
      if (onFixLitter != null && (b.weanedOn ?? '').isNotEmpty)
        item('fix', Key('litterFix-${b.id}'), Lucide.pencil, context.t('litterFixLink')),
      if (onDeleteCycle != null)
        item('delete', Key('deleteCycle-${b.id}'), Lucide.trash2, context.t('deleteCycleButton'), color: AppColors.red600),
    ];

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: latest ? AppColors.white : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: latest ? AppColors.neutral200 : AppColors.neutral100,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  latest
                      ? context.t(
                          (isActive && b.pregnancyStatus != Breeding.statusUnsuccessful) || st.key == 'cycleStatusNursing'
                              ? 'cycleNow'
                              : 'cycleLatest',
                          {'n': cycleNumber},
                        )
                      : context.t('cycleNumber', {'n': cycleNumber}),
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral900,
                  ),
                ),
              ),
              if (menu.isNotEmpty)
                PopupMenuButton<String>(
                  key: Key('cycleMenu-${b.id}'),
                  tooltip: context.t('cycleActions'),
                  icon: const LucideIcon(Lucide.ellipsis, size: 18, color: AppColors.neutral600),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  onSelected: (value) => switch (value) {
                    'edit' => onEditFarrowing!(b),
                    'fix' => onFixLitter!(b),
                    'delete' => onDeleteCycle!(b, cycleNumber),
                    _ => null,
                  },
                  itemBuilder: (_) => menu,
                ),
            ],
          ),
          const SizedBox(height: 4),
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              key: Key('cycleStatus-${b.id}'),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: st.background, borderRadius: BorderRadius.circular(999)),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(width: 7, height: 7, decoration: BoxDecoration(color: st.dot, shape: BoxShape.circle)),
                  const SizedBox(width: 6),
                  Text(
                    context.t(st.key),
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: st.foreground),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          _CellGrid(cells: cells),
          if (b.breedingAttempts.length > 1 ||
              b.breedingAttempts.any((a) => a.result == Breeding.statusUnsuccessful)) ...[
            const SizedBox(height: 12),
            _Attempts(attempts: b.breedingAttempts, boarLabel: boarLabel),
          ],
          // Her pen moves this cycle: to the farrowing pen and back. Same as Web.
          if (b.penMovedTo != null || b.penBackTo != null) ...[
            const SizedBox(height: 10),
            Column(
              key: Key('cyclePenMoves-${b.id}'),
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (b.penMovedTo != null)
                  Text(
                    '🏠 ${context.t('penMovedTo', {'pen': b.penMovedTo!, 'date': b.penMovedOn == null ? '—' : context.fmtDate(b.penMovedOn!)})}',
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                  ),
                if (b.penBackTo != null)
                  Text(
                    '↩ ${context.t('penBackTo', {'pen': b.penBackTo!, 'date': b.penBackOn == null ? '—' : context.fmtDate(b.penBackOn!)})}',
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                  ),
              ],
            ),
          ],
          if (b.decidedBy != null && b.pregnancyStatus != Breeding.statusPending) ...[
            const SizedBox(height: 10),
            Text(
              context.t(b.pregnancyStatus == Breeding.statusUnsuccessful ? 'unsuccessfulByLine' : 'confirmedByLine', {
                'name': b.decidedBy!.userId != null && b.decidedBy!.userId == myUid
                    ? context.t('decidedByYouName')
                    : '${b.decidedBy!.name} (${b.decidedBy!.role})',
                'date': b.decidedBy!.at == null ? '—' : context.fmtDate(b.decidedBy!.at!.substring(0, 10)),
              }),
              key: Key('cycleDecidedBy-${b.id}'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
            ),
          ],
          if (checks.isNotEmpty) ...[
            const SizedBox(height: 12),
            _HeatChecks(checks: checks, myUid: myUid),
          ],
          if (notes.isNotEmpty) ...[
            const SizedBox(height: 8),
            const Divider(height: 1, color: AppColors.neutral100),
            const SizedBox(height: 8),
            Text(
              context.t('notes'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            const SizedBox(height: 2),
            Text(
              notes,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral700),
            ),
          ],
          const SizedBox(height: 12),
          const Divider(height: 1, color: AppColors.neutral100),
          const SizedBox(height: 12),
          // "View Health Assessments" — the read-only per-cycle history
          // (Figma `SowDetails`). Scoped to this exact gestation cycle.
          _ViewAssessmentsButton(
            onTap: () => onViewAssessments(b, cycleNumber),
          ),
          if (onViewCare != null) ...[
            const SizedBox(height: 8),
            _ViewCareButton(
              key: Key('view-care-${b.id}'),
              counts: care == null || care!.isEmpty ? null : careCountsOf(care!),
              onTap: () => onViewCare!(b, cycleNumber),
            ),
          ],
        ],
      ),
    );
  }

  String _notes(Breeding b) => b.completed ? (b.farrowingNotes ?? '') : b.notes;

}

/// Full-width `bg-emerald-50 border-emerald-200 text-emerald-700` button —
/// Figma `SowDetails` per-cycle "View Health Assessments".
class _ViewAssessmentsButton extends StatelessWidget {
  const _ViewAssessmentsButton({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.emerald50,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.emerald200),
          ),
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const LucideIcon(healthGlyph,
                  size: 16, color: AppColors.emerald700),
              const SizedBox(width: 8),
              Text(
                context.t('viewHealthAssessments'),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.emerald700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Outlined "View Care Records" — this cycle's vaccines / medications /
/// practices, view only.
class _ViewCareButton extends StatelessWidget {
  const _ViewCareButton({super.key, required this.onTap, this.counts});

  final VoidCallback onTap;

  /// "View care records · 1 of 2" (and missed) when she has care.
  final CareCounts? counts;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: onTap,
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.neutral700,
        side: const BorderSide(color: AppColors.neutral200),
        padding: const EdgeInsets.symmetric(vertical: 10),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      icon: const LucideIcon(Lucide.syringe, size: 16),
      label: Text(
        counts == null
            ? context.t('viewCareRecords')
            : [
                context.t('viewCareCount', {'done': counts!.done, 'total': counts!.total}),
                if (counts!.missed > 0) context.t('careMissedCount', {'n': counts!.missed}),
              ].join(' · '),
        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
      ),
    );
  }
}

class _CellGrid extends StatelessWidget {
  const _CellGrid({required this.cells});

  final List<Widget> cells;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var i = 0; i < cells.length; i += 2) {
      rows.add(
        Padding(
          padding: EdgeInsets.only(top: i == 0 ? 0 : 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: cells[i]),
              const SizedBox(width: 8),
              Expanded(
                child: i + 1 < cells.length
                    ? cells[i + 1]
                    : const SizedBox.shrink(),
              ),
            ],
          ),
        ),
      );
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: rows);
  }
}

class _Cell extends StatelessWidget {
  const _Cell({
    required this.label,
    required this.value,
    this.bold = false,
    this.labelColor = AppColors.neutral500,
    this.valueColor = AppColors.neutral900,
    this.tag,
    this.tagGood = true,
    this.sub,
  });

  final String label;
  final String value;
  final bool bold;
  final Color labelColor;
  final Color valueColor;

  /// A small chip after the value (e.g. Normal / Early / Late).
  final String? tag;
  final bool tagGood;

  /// A small grey line under the value (empty = none).
  final String? sub;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(fontSize: 12, color: labelColor)),
        const SizedBox(height: 2),
        Wrap(
          spacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              value,
              style: TextStyle(
                fontSize: 14,
                fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
                color: valueColor,
              ),
            ),
            if (tag != null)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                decoration: BoxDecoration(
                  color: tagGood ? AppColors.emerald50 : AppColors.amber50,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  tag!,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                    color: tagGood ? AppColors.emerald700 : AppColors.amber700,
                  ),
                ),
              ),
          ],
        ),
        if ((sub ?? '').isNotEmpty)
          Text(
            sub!,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
      ],
    );
  }
}


class _Attempts extends StatelessWidget {
  const _Attempts({required this.attempts, this.boarLabel});

  final List<BreedingAttempt> attempts;
  final String Function(String? boarId)? boarLabel;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('breedingAttemptsLabel'),
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral600,
            ),
          ),
          const SizedBox(height: 8),
          for (var i = 0; i < attempts.length; i++) ...[
            if (i != 0) const SizedBox(height: 6),
            _AttemptRow(
              index: i + 1,
              attempt: attempts[i],
              boarLabel: boarLabel,
            ),
          ],
        ],
      ),
    );
  }
}

class _AttemptRow extends StatelessWidget {
  const _AttemptRow({
    required this.index,
    required this.attempt,
    this.boarLabel,
  });

  final int index;
  final BreedingAttempt attempt;
  final String Function(String? boarId)? boarLabel;

  @override
  Widget build(BuildContext context) {
    LucideGlyph icon;
    Color color;
    switch (attempt.result) {
      case Breeding.statusConfirmed:
        icon = Lucide.circleCheck;
        color = AppColors.emerald600;
      case Breeding.statusUnsuccessful:
        icon = Lucide.circleX;
        color = AppColors.red500;
      default:
        icon = Lucide.clock;
        color = AppColors.amber500;
    }

    final rawBoar = (attempt.boarId ?? '').trim();
    final boar =
        boarLabel != null ? boarLabel!(attempt.boarId).trim() : rawBoar;
    final label = context.t('attemptLabel', {
          'n': index,
          'date': context.fmtDate(attempt.date),
        }) +
        (boar.isEmpty ? '' : ' — $boar');
    // "Not pregnant" (never took) is different from "Pregnancy lost" (she
    // was pregnant): when, and why.
    final lost = attempt.lostDate;
    final result = switch (attempt.result) {
      Breeding.statusConfirmed => context.t('attemptPregnant'),
      Breeding.statusUnsuccessful when lost != null && lost.isNotEmpty =>
        context.t('attemptLost', {
          'day': vaxDaysBetween(attempt.date, lost),
          'date': context.fmtDate(lost),
          'reason': context.t(lostReasonKeys[attempt.lostReason ?? 'other'] ?? 'lostReasonOther'),
        }) +
            ((attempt.lostNote ?? '').isEmpty ? '' : ' — ${attempt.lostNote}'),
      Breeding.statusUnsuccessful => context.t(
        attempt.reason == 'heat-seen' ? 'attemptNotPregnantHeat' : 'attemptNotPregnant',
      ),
      _ => attempt.result.isEmpty ? '' : context.t('attemptWaiting'),
    };

    return Row(
      children: [
        LucideIcon(icon, size: 14, color: color),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            label,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.neutral700,
            ),
          ),
        ),
        const SizedBox(width: 8),
        Flexible(
          child: Text(
            result,
            textAlign: TextAlign.end,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: color,
            ),
          ),
        ),
      ],
    );
  }
}

/// The cycle's heat checks / scans, oldest first.
class _HeatChecks extends StatelessWidget {
  const _HeatChecks({required this.checks, required this.myUid});

  final List<PregnancyCheck> checks;
  final String? myUid;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('cycleHeatChecks'),
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('heatChecksLabel'),
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral600),
          ),
          for (final c in checks)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Row(
                children: [
                  Container(
                    width: 6,
                    height: 6,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: c.notPregnantSign ? AppColors.red500 : AppColors.emerald500,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${context.fmtDate(c.checkDate)} · ${context.t('heatCheckDayLine', {'day': c.day})} · '
                      '${context.t(checkResultKeys[c.result] ?? 'heatResultNoHeatShort')} · '
                      '${context.t(checkMethodKeys[c.method] ?? 'heatMethodBoar')} · '
                      '${c.checkedByUid != null && c.checkedByUid == myUid ? context.t('heatCheckByYou') : context.t('heatCheckByLine', {'name': c.checkedByName})}',
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral700),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

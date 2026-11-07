import 'package:flutter/material.dart';
import '../../shared/widgets/scroll_hint.dart';
import '../../core/motion.dart';

import '../../core/app_colors.dart';
import '../../core/care_summary.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/vax_record_card.dart'
    show careAddedByText, penFarrowedByOther, penFarrowerName, planAssigneeText, viewerCanDoPlan, viewerCanUndoRecord, viewerIsCaretaker;
import '../../state/vaccination_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Sow Details — her care for the stage she's in now: "Before Farrowing
/// Care" (In Gestation) or "After Farrowing Care" (Sow + Piglets). A
/// checklist with Mark done / Undo; planning stays on the Health page
/// ([onOpenHealth]). Same as Web's StageCareCard.
class StageCareCard extends StatefulWidget {
  const StageCareCard({
    super.key,
    required this.stage,
    required this.stageLine,
    required this.items,
    required this.controller,
    required this.onOpenHealth,
  });

  final SowLifecycle stage;
  final String stageLine;
  final List<CareItem> items;

  /// Owner's [VaccinationController] or the Caretaker's own.
  final VaccinationController controller;
  final VoidCallback onOpenHealth;

  @override
  State<StageCareCard> createState() => _StageCareCardState();
}

class _StageCareCardState extends State<StageCareCard> {
  /// How many rows show before "Show all". Same as Web.
  static const _preview = 3;
  bool _showAll = false;

  Future<void> _run(Future<void> Function() action, String successKey) async {
    try {
      await action();
      if (mounted) showSnack(context, context.tRead(successKey));
    } catch (error) {
      if (!mounted) return;
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead('couldNotUpdateRecordGeneric') : message,
        isError: true,
      );
    }
  }

  Widget _row(CareItem item) {
    final controller = widget.controller;
    return ListenableBuilder(
      listenable: controller,
      builder: (context, _) => _CareRow(
        item: item,
        busy: controller.busyId == item.record.id,
        onDone: () => _run(() => controller.complete(item.record), 'recordMarkedDone'),
        onUndo: () => _run(() => controller.undo(item.record), 'recordUndone'),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = widget.items;
    final counts = careCountsOf(items);
    final gestation = widget.stage == SowLifecycle.gestation;
    final groups = gestation
        ? [(context.t('beforeFarrowingPhase'), CareGroup.before)]
        : [
            (context.t('careSowGroup'), CareGroup.after),
            (context.t('vaxPigletViewLabel'), CareGroup.piglets),
          ];
    // What's next first (by date), then what's done or missed.
    final open = [
      for (final i in items)
        if (!i.record.completed && i.status.kind != VaxStatusKind.missed) i,
    ]..sort((x, y) => (x.date ?? '9999').compareTo(y.date ?? '9999'));
    final ordered = [...open, for (final i in items) if (!open.contains(i)) i];
    final preview = ordered.take(_preview).toList();
    final hidden = ordered.skip(_preview).toList();

    return Container(
      key: const Key('stage-care-card'),
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // The title on the left, the count on the right (the mockup).
              Expanded(
                child: Text(
                  context.t(gestation ? 'careTitleBefore' : 'careTitleAfter'),
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                ),
              ),
              if (items.isNotEmpty) ...[
                const SizedBox(width: 8),
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text.rich(
                    TextSpan(
                      children: [
                        TextSpan(text: context.t('careDoneCount', {'done': counts.done, 'total': counts.total})),
                        if (counts.overdue > 0)
                          TextSpan(
                            text: ' · ${context.t('careOverdueCount', {'n': counts.overdue})}',
                            style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.red600),
                          ),
                      ],
                    ),
                    key: const Key('care-summary'),
                    style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
                  ),
                ),
              ],
            ],
          ),
          if (items.isEmpty) ...[
            const SizedBox(height: 12),
            Text(
              context.t('careNothingPlanned'),
              style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
            ),
            const SizedBox(height: 4),
            InkWell(
              onTap: widget.onOpenHealth,
              child: Text(
                context.t('carePlanInHealth'),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.emerald700,
                ),
              ),
            ),
          ] else if (_showAll) ...[
            for (final (label, group) in groups)
              if (items.any((i) => i.group == group)) ...[
                if (groups.length > 1) ...[
                  const SizedBox(height: 12),
                  _GroupHeader(
                    key: Key('care-group-${group.name}'),
                    label: label,
                    counts: careCountsOf([for (final i in items) if (i.group == group) i]),
                  ),
                ],
                for (final item in items)
                  if (item.group == group) _row(item),
              ],
            _ShowAllButton(label: context.t('careShowLess'), onTap: () => setState(() => _showAll = false)),
          ] else ...[
            for (final item in preview) _row(item),
            if (hidden.isNotEmpty)
              _ShowAllButton(
                label: context.t('careShowAll', {'n': items.length}),
                onTap: () => setState(() => _showAll = true),
              ),
          ],
          // Planning stays on Vaccination & Care: a small link under the list.
          if (items.isNotEmpty)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: widget.onOpenHealth,
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.emerald700,
                  padding: const EdgeInsets.symmetric(horizontal: 2),
                  minimumSize: const Size(0, 36),
                ),
                child: Text('${context.t('careOpenInHealth')} →', style: const TextStyle(fontSize: 13)),
              ),
            ),
        ],
      ),
    );
  }
}

/// The dashed "Show all 7" / "Show less" button under the rows.
class _ShowAllButton extends StatelessWidget {
  const _ShowAllButton({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: OutlinedButton(
        key: const Key('care-show-all'),
        onPressed: onTap,
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(44),
          foregroundColor: AppColors.neutral700,
          side: const BorderSide(color: AppColors.neutral300),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
        child: Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
      ),
    );
  }
}

/// A group label ("Sow", "Piglets") with its done count.
class _GroupHeader extends StatelessWidget {
  const _GroupHeader({super.key, required this.label, required this.counts});

  final String label;
  final CareCounts counts;

  @override
  Widget build(BuildContext context) {
    return Text(
      '${label.toUpperCase()} · ${context.t('careDoneCount', {'done': counts.done, 'total': counts.total})}',
      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.5, color: AppColors.neutral500),
    );
  }
}

class _CareRow extends StatelessWidget {
  const _CareRow({
    required this.item,
    required this.busy,
    this.onDone,
    this.onUndo,
  });

  final CareItem item;
  final bool busy;

  /// Null = view only (history).
  final VoidCallback? onDone;
  final VoidCallback? onUndo;

  @override
  Widget build(BuildContext context) {
    final r = item.record;
    final s = item.status;
    // A caretaker marks only what's given to them (same rule as the server).
    final mine = viewerCanDoPlan(context, r);
    final canDone = !r.completed && s.blockedKey == null && s.kind != VaxStatusKind.missed && mine;
    // From a caretaker's side, who does it when it isn't them (a given task
    // already says so in its own line).
    final whoDoes = !viewerIsCaretaker(context) || mine || r.completed || r.task != null
        ? null
        : penFarrowedByOther(context, r)
        ? context.t('penOtherDoesShort', {'name': penFarrowerName(context, r)})
        : context.t('penOwnerDoesShort');
    // One grey line: when, and who added it ("4 weeks before · Dec 22,
    // 2026 · Added by you") — same as Web.
    final details = [
      if (item.timingLabel != null) item.timingLabel!,
      if (item.date != null) context.fmtDate(item.date),
      ?careAddedByText(context, r),
      ?whoDoes,
    ].join(' · ');
    final assignee = r.task == null || r.completed
        ? null
        : planAssigneeText(context, r.task!);

    return Container(
      key: Key('care-row-${r.id}'),
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  r.name,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral900,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              CareStatusPill(status: s),
            ],
          ),
          if (details.isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(details, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          ],
          if (assignee != null) ...[
            const SizedBox(height: 2),
            Text(assignee, style: const TextStyle(fontSize: 12, color: AppColors.teal700)),
          ],
          if (r.completed && (r.completedBy ?? '').isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              context.t('completedByNameOnDate', {
                'name': r.completedBy!,
                'date': context.fmtDate(r.completedDate),
              }),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ],
          if ((r.completionNotes ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              r.completionNotes!.trim(),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
            ),
          ],
          if (onDone != null && canDone) ...[
            const SizedBox(height: 8),
            SizedBox(
              height: 34,
              child: FilledButton.icon(
                onPressed: busy ? null : onDone,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.emerald600,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                ),
                icon: const LucideIcon(Lucide.check, size: 16),
                label: Text(context.t('markDone'), style: const TextStyle(fontSize: 13)),
              ),
            ),
          ] else if (onUndo != null && r.completed && viewerCanUndoRecord(context, r)) ...[
            const SizedBox(height: 8),
            SizedBox(
              height: 34,
              child: OutlinedButton.icon(
                onPressed: busy ? null : onUndo,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.neutral600,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                ),
                icon: const LucideIcon(Lucide.rotateCcw, size: 16),
                label: Text(context.t('undoCompletion'), style: const TextStyle(fontSize: 13)),
              ),
            ),
            // Planned: the pill already says when ("Planned · in 54 days").
          ] else if (!r.completed && s.blockedKey != null && s.kind != VaxStatusKind.planned) ...[
            const SizedBox(height: 4),
            Text(
              context.t(s.blockedKey!, s.blockedValues),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ],
        ],
      ),
    );
  }
}

/// Status pill — same words and colours as the Health page.
class CareStatusPill extends StatelessWidget {
  const CareStatusPill({super.key, required this.status});

  final VaxStatus status;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = careStatusColors(status.kind);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Text(
        context.t(status.labelKey, status.labelValues),
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg),
      ),
    );
  }
}

/// "Bred, awaiting her pregnancy check" — care starts once confirmed.
class CareAwaitingNote extends StatelessWidget {
  const CareAwaitingNote({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('care-awaiting-note'),
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.amber100),
      ),
      child: Text(
        context.t('careAwaitingNote'),
        style: const TextStyle(fontSize: 14, color: AppColors.amber900),
      ),
    );
  }
}

/// One cycle's care records, view only (Reproductive History → "View Care
/// Records").
Future<void> openCareRecordsSheet(
  BuildContext context, {
  required int cycleNumber,
  required List<CareItem> items,
}) {
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.6),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _CareRecordsSheet(cycleNumber: cycleNumber, items: items),
  );
}

class _CareRecordsSheet extends StatelessWidget {
  const _CareRecordsSheet({required this.cycleNumber, required this.items});

  final int cycleNumber;
  final List<CareItem> items;

  @override
  Widget build(BuildContext context) {
    final counts = careCountsOf(items);
    final groups = [
      (context.t('beforeFarrowingPhase'), CareGroup.before),
      (context.t('afterFarrowingPhase'), CareGroup.after),
      (context.t('vaxPigletViewLabel'), CareGroup.piglets),
    ];
    return SafeArea(
      key: const Key('care-records-sheet'),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.85),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 8, 4),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      context.t('careRecordsTitle', {'n': cycleNumber}),
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral900,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const LucideIcon(Lucide.x, color: AppColors.neutral500),
                  ),
                ],
              ),
            ),
            if (items.isNotEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Text(
                  [
                    context.t('careDoneCount', {'done': counts.done, 'total': counts.total}),
                    if (counts.missed > 0) context.t('careMissedCount', {'n': counts.missed}),
                  ].join(' · '),
                  style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
                ),
              ),
            Flexible(
              child: HintedScrollView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
                children: [
                  if (items.isEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 24),
                      child: Text(
                        context.t('careNoRecords'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                      ),
                    ),
                  for (final (label, group) in groups)
                    if (items.any((i) => i.group == group)) ...[
                      const SizedBox(height: 12),
                      Text(
                        label,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral500,
                        ),
                      ),
                      for (final item in items)
                        if (item.group == group) _CareRow(item: item, busy: false),
                    ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The "Next" care line on sow cards (In Gestation / After Farrowing).
class SowCardNextCare extends StatelessWidget {
  const SowCardNextCare({super.key, required this.items, this.onTap});

  final List<CareItem> items;

  /// Tap: her whole plan for this stage (the overview).
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final next = nextCareItem(items);
    if (next == null) return const SizedBox.shrink();
    final counts = careCountsOf(items);
    final piglet = next.record.type == VaccinationRecord.typePiglet;
    // Its name (and "1 of 7 done" once some are done), with its status in a
    // coloured chip on the right — same as Web.
    final row = Row(
      children: [
        Container(
          width: 28,
          height: 28,
          decoration: const BoxDecoration(color: AppColors.pink50, shape: BoxShape.circle),
          child: const LucideIcon(Lucide.syringe, size: 15, color: AppColors.pink600),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text.rich(
                TextSpan(
                  children: [
                    TextSpan(text: next.record.name),
                    if (piglet)
                      TextSpan(
                        text: ' (${context.t('vaxPigletViewLabel')})',
                        style: const TextStyle(fontWeight: FontWeight.w400, color: AppColors.neutral500),
                      ),
                  ],
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral800),
              ),
              // One dot per plan, filled when done — there's more inside.
              const SizedBox(height: 3),
              Row(
                children: [
                  for (final i in items)
                    Container(
                      key: Key('sowCardCareDot-${i.record.id}'),
                      width: 6,
                      height: 6,
                      margin: const EdgeInsets.only(right: 3),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i.status.kind == VaxStatusKind.done
                            ? AppColors.emerald500
                            : i.status.kind == VaxStatusKind.overdue
                                ? AppColors.red600
                                : AppColors.neutral300,
                      ),
                    ),
                  const SizedBox(width: 4),
                  Text(
                    context.t('careDoneCount', {'done': counts.done, 'total': counts.total}),
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        CareStatusPill(status: next.status),
        if (onTap != null) const LucideIcon(Lucide.chevronRight, size: 20, color: AppColors.neutral400),
      ],
    );
    return InkWell(
      key: const Key('sow-card-next-care'),
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: row),
    );
  }
}

/// The care block between Sow Information and Reproductive History: the
/// stage card (In Gestation / After Farrowing), a note while bred and
/// awaiting her check, nothing when Open.
class SowStageCare extends StatelessWidget {
  const SowStageCare({
    super.key,
    required this.sowBreedings,
    required this.records,
    required this.controller,
    required this.dayOf,
    required this.onOpenHealth,
    this.showAwaitingNote = true,
  });

  final List<Breeding> sowBreedings;

  /// The amber "care starts once she's confirmed" box — off where her Now
  /// card already says it.
  final bool showAwaitingNote;

  /// This sow's records (all cycles).
  final List<VaccinationRecord> records;
  final VaccinationController controller;
  final int Function(Breeding) dayOf;
  final VoidCallback onOpenHealth;

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    if (sowStageOf(sowBreedings, today) == SowStage.awaiting) {
      if (!showAwaitingNote) return const SizedBox.shrink();
      return const Padding(
        padding: EdgeInsets.only(bottom: 24),
        child: CareAwaitingNote(),
      );
    }
    final life = sowLifecycleOf(sowBreedings, today);
    final breeding = life.breeding;
    if (life.status == SowLifecycle.none || breeding == null) {
      return const SizedBox.shrink();
    }
    final String line;
    if (life.status == SowLifecycle.gestation) {
      line =
          '${context.t('dayXofY', {'day': dayOf(breeding), 'total': breeding.gestationDays})} · '
          '${context.t('expectedFarrowingLabel')} ${context.fmtDate(breeding.expectedFarrowingDate)}';
    } else {
      final lactation = lactationOf(sowBreedings, today);
      line = lactation == null
          ? ''
          : '${context.t('dayXofY', {'day': lactation.day, 'total': lactation.total})} · '
              '${context.t('weaningOnLabel', {'date': context.fmtDate(lactation.weaningDate)})}';
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: StageCareCard(
        stage: life.status,
        stageLine: line,
        items: stageCareItems(records, sowBreedings, today),
        controller: controller,
        onOpenHealth: onOpenHealth,
      ),
    );
  }
}

/// The breeding whose care is still to do (her confirmed pregnancy or her
/// litter) — every other cycle is history (view only, never-done = Missed).
String? currentCareBreedingId(List<Breeding> sowBreedings) {
  final life = sowLifecycleOf(sowBreedings, todayString());
  return life.status == SowLifecycle.none ? null : life.breeding?.id;
}

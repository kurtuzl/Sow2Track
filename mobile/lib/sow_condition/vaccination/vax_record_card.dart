import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/vaccination_record.dart';
import '../../core/not_needed.dart';
import '../../state/auth_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';

/// Whether the viewer is a caretaker (not while the role is still loading).
bool viewerIsCaretaker(BuildContext context) =>
    context.watch<AuthController?>()?.isCaretaker ?? false;

/// "Assigned to Maria · due Jan 4" — or, for the caretaker it was given to,
/// "The Owner assigned this to you · due Jan 4".
String planAssigneeText(BuildContext context, VaccinationRecordTask task) {
  final myId = context.watch<MyCaretakerController?>()?.record?.id;
  final date = context.fmtDate(task.dueDate);
  if (viewerIsCaretaker(context) && (myId == null || task.assignedTo == myId)) {
    return context.t('vaxRecordAssignedToYou', {'date': date});
  }
  return context.t('vaxRecordAssignedTo', {
    'name': task.assigneeName ?? context.t('caretakerRoleWord'),
    'date': date,
  });
}

String? _viewerUid(BuildContext context) =>
    context.watch<AuthController?>()?.uid;

/// Whether the viewer may add plans: the Owner, or a caretaker with the
/// Owner's Care Planning switch on. Without it a caretaker still marks care
/// done and records care given (same rules as the server).
bool viewerCanPlanCare(BuildContext context) =>
    !viewerIsCaretaker(context) ||
    (context.watch<MyCaretakerController?>()?.record?.canManageCare ?? false);

/// Whether the viewer may edit or delete [r]. A caretaker: never a plan the
/// Owner gave as a task; otherwise anything with Care Planning, or what
/// they added themselves.
bool viewerCanChangeRecord(BuildContext context, VaccinationRecord r) {
  if (!viewerIsCaretaker(context)) return true;
  if (r.task != null) return false;
  if (viewerCanPlanCare(context)) return true;
  final uid = _viewerUid(context);
  return uid != null && r.createdByUid == uid;
}

/// Whether the viewer may mark [r] done / undo it at all: the pen cleaning /
/// pen move only by whoever farrows her (a caretaker when the Owner handed
/// her farrowing to them, or gave it to them as a task earlier).
bool viewerCanDoPenPrep(BuildContext context, VaccinationRecord r) {
  if (!viewerIsCaretaker(context)) return true;
  if (!isPenPrep(type: r.type, timingKey: r.timingKey, name: r.name)) {
    return true;
  }
  final me = context.watch<MyCaretakerController?>()?.record?.id;
  if (me == null) return false;
  if (r.task != null && r.task!.assignedTo == me) return true;
  final breedings = context.watch<MyHomeController?>()?.breedings ?? const [];
  return breedings.any(
    (b) => b.id == r.breedingId && b.farrowingCaretakerId == me,
  );
}

/// Whether the viewer may mark [r] done (or undo it): the Owner always; a
/// caretaker only planned care given to them (pen cleaning / pen move: whoever
/// farrows her) and care they recorded themselves. Same rule as the server.
bool viewerCanDoPlan(BuildContext context, VaccinationRecord r) {
  if (!viewerIsCaretaker(context)) return true;
  if (isPenPrep(type: r.type, timingKey: r.timingKey, name: r.name)) {
    return viewerCanDoPenPrep(context, r);
  }
  // Given to them (while their record loads, a task is taken as theirs —
  // same as planAssigneeText; the server checks it anyway).
  final me = context.watch<MyCaretakerController?>()?.record?.id;
  if (r.task != null) return me == null || r.task!.assignedTo == me;
  final uid = _viewerUid(context);
  return uid != null && r.createdByUid == uid;
}

/// A pen job the viewer can't do: farrowed by another caretaker (else the
/// Owner farrows her).
bool penFarrowedByOther(BuildContext context, VaccinationRecord r) {
  if (!viewerIsCaretaker(context)) return false;
  final me = context.watch<MyCaretakerController?>()?.record?.id;
  final breedings = context.watch<MyHomeController?>()?.breedings ?? const [];
  final farrower = breedings.where((b) => b.id == r.breedingId).firstOrNull?.farrowingCaretakerId;
  return farrower != null && farrower != me;
}

/// The caretaker who farrows [r]'s sow, by name ("Kurt does this").
String penFarrowerName(BuildContext context, VaccinationRecord r) {
  final breedings = context.watch<MyHomeController?>()?.breedings ?? const [];
  final name = breedings.where((b) => b.id == r.breedingId).firstOrNull?.farrowingCaretakerName;
  return (name ?? '').isEmpty ? context.t('caretakerRoleWord') : name!;
}

/// Whether the viewer may undo [r]'s completion: the Owner, or the caretaker
/// who marked it done.
bool viewerCanUndoRecord(BuildContext context, VaccinationRecord r) {
  if (!viewerIsCaretaker(context)) return true;
  final uid = _viewerUid(context);
  return uid != null && r.completedByUid == uid;
}

/// Who planned it. The Owner sees "Added by you" (their own, or made before
/// 2026-10-11) or "Added by Kurtaker"; a caretaker sees "Added by Owner",
/// "Added by you" or another caretaker's name. Null on a caretaker's plan the
/// Owner gave as a task — "The Owner assigned this to you" already says so.
String? careAddedByText(BuildContext context, VaccinationRecord r) {
  // The pen cleaning, the pen move, Weaning: planned by the system.
  if (isLockedPlan(type: r.type, timingKey: r.timingKey, name: r.name)) {
    return context.t('careAddedAuto');
  }
  final name = r.createdByCaretakerName;
  final caretaker = viewerIsCaretaker(context);
  if (name == null || name.isEmpty) {
    if (caretaker && r.task != null) return null;
    return context.t(caretaker ? 'careAddedByOwner' : 'careAddedByYou');
  }
  final uid = _viewerUid(context);
  return uid != null && r.createdByUid == uid
      ? context.t('careAddedByYou')
      : context.t('careAddedBy', {'name': name});
}

/// Category → icon + label key. Neutral, icon-only distinction — same rule
/// as Web's `categoryStyles.ts` (Syringe / Pill / Hand): color is
/// reserved for completion/urgency status, never for category.
({LucideGlyph icon, LucideGlyph glyph, String labelKey}) vaxCategoryStyle(
  String category,
) => switch (category) {
  VaccinationRecord.categoryMedication => (
    icon: Lucide.pill,
    glyph: Lucide.pill,
    labelKey: 'medicationCategory',
  ),
  VaccinationRecord.categoryPractice => (
    icon: Lucide.hand,
    glyph: Lucide.hand,
    labelKey: 'practiceCategory',
  ),
  _ => (
    icon: Lucide.syringe,
    glyph: Lucide.syringe,
    labelKey: 'vaccineCategory',
  ),
};

const List<String> vaxCategoryOrder = [
  VaccinationRecord.categoryVaccine,
  VaccinationRecord.categoryMedication,
  VaccinationRecord.categoryPractice,
];

/// Compact, tap-to-expand card for one record — Mobile port of Web's
/// `VaxRecordCard`: a planned card leads with category + urgency status, a
/// completed card leads with a checkmark + name and always shows its
/// completion date/by-whom. Expanding reveals notes and the actions.
class VaxRecordCard extends StatefulWidget {
  const VaxRecordCard({
    super.key,
    required this.record,
    required this.busy,
    required this.onComplete,
    required this.onUndo,
    required this.onEdit,
    required this.onDelete,
    this.readOnly = false,
    this.completableFrom,
    this.awaitingFarrowing = false,
    this.missed = false,
    this.ended = false,
    this.notNeeded = false,
    this.onRecordDone,
    this.onAssign,
    this.assignBlockedReason,
    this.onUnassign,
    this.showDate = true,
  });

  /// False on a timeline row, which already shows the date.
  final bool showDate;

  /// "Assign to caretaker" — opens Create Task for this plan (a dated, open
  /// plan with no task yet).
  final VoidCallback? onAssign;

  /// Why it can't be assigned yet (e.g. the sow has no caretaker) — shown
  /// under a greyed-out Assign, instead of an error after tapping.
  final String? assignBlockedReason;

  /// "Unassign" — removes the caretaker's open task for this plan (the plan
  /// stays). The caller confirms first.
  final VoidCallback? onUnassign;

  /// A before-farrowing plan she never reached (the cycle has farrowed).
  final bool missed;

  /// Not done and its cycle has ended: grey ("Not done · cycle ended"), with
  /// "Record as done" for care that was given but never ticked.
  final bool ended;
  final VoidCallback? onRecordDone;

  /// Flushing once she's bred again: "Not needed · already bred", view only.
  final bool notNeeded;

  /// An After Farrowing record planned during gestation: no date yet, and it
  /// can't be marked done until she farrows.
  final bool awaitingFarrowing;

  /// View-only (sow not in gestation/lactating, or a past cycle): no Mark
  /// Done / Undo / Edit / Delete — the server refuses them too.
  final bool readOnly;

  /// Earliest date Mark Done is allowed (the timing window's start); before
  /// it the button is disabled with "Can be done from {date}".
  final String? completableFrom;

  final VaccinationRecord record;
  final bool busy;
  final VoidCallback onComplete;
  final VoidCallback onUndo;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  State<VaxRecordCard> createState() => _VaxRecordCardState();
}

class _VaxRecordCardState extends State<VaxRecordCard> {
  bool _open = false;

  /// View only — or Flushing she no longer needs, or a plan not needed any
  /// more (pregnancy lost, sow died…).
  bool get _readOnly =>
      widget.readOnly ||
      (widget.notNeeded && !widget.record.completed) ||
      widget.record.isNotNeeded;

  @override
  Widget build(BuildContext context) {
    final r = widget.record;
    final cat = vaxCategoryStyle(r.category);
    final today = todayString();

    final Color bg;
    final Color border;
    final Color statusColor;
    final Color accent;
    // The one shared status (same as the sow card, and as Web).
    final status = vaxRecordStatus(
      r,
      today: today,
      completableFrom: widget.completableFrom,
      awaitingFarrowing: widget.awaitingFarrowing,
      missed: widget.missed,
      ended: widget.ended && !widget.record.completed,
      notNeeded:
          (widget.notNeeded || r.isNotNeeded) && !widget.record.completed,
    );
    String statusText = '';
    if (r.completed) {
      bg = AppColors.emerald50;
      border = _open ? AppColors.emerald500 : AppColors.emerald200;
      accent = AppColors.emerald500;
      statusColor = AppColors.emerald700;
    } else {
      switch (status.kind) {
        // Its date comes from the actual farrowing day.
        case VaxStatusKind.waiting:
          bg = AppColors.pink50;
          border = _open ? AppColors.pink700 : AppColors.pink100;
          accent = AppColors.pink700;
          statusColor = AppColors.pink700;
        case VaxStatusKind.overdue:
          bg = AppColors.red50;
          border = _open ? AppColors.red500 : AppColors.red200;
          accent = AppColors.red500;
          statusColor = AppColors.red600;
        case VaxStatusKind.today || VaxStatusKind.dueSoon:
          bg = AppColors.amber50;
          border = _open ? AppColors.amber500 : AppColors.amber200;
          accent = AppColors.amber500;
          statusColor = AppColors.amber700;
        default:
          bg = AppColors.white;
          border = _open ? AppColors.neutral400 : AppColors.neutral200;
          accent = AppColors.neutral200;
          statusColor = AppColors.neutral500;
      }
      statusText = r.isNotNeeded
          ? context.t(notNeededStatusKey(r.notNeededReason!))
          : context.t(status.labelKey, status.labelValues);
    }
    final canDoEarly = status.canDoEarly;

    // Second line: category, then status/date (planned) or completion
    // date/by-whom (completed).
    final meta = [
      context.t(cat.labelKey),
      if (r.completed) ...[
        if ((r.completedDate ?? '').isNotEmpty) formatDate(r.completedDate),
        if ((r.completedBy ?? '').isNotEmpty) r.completedBy!,
      ] else ...[
        statusText,
        if (r.isNotNeeded && (r.scheduledDate ?? '').isNotEmpty)
          context.t('vaxWasPlanned', {'date': formatDate(r.scheduledDate)})
        else if (widget.showDate && (r.scheduledDate ?? '').isNotEmpty)
          formatDate(r.scheduledDate),
      ],
    ].join(' · ');

    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(12),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => setState(() => _open = !_open),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: border),
          ),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Status strip — the card's colour cue, matching the legend.
                Container(width: 4, color: accent),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 7, 6, 7),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            // Same icons as Web: a check in a circle when
                            // done, else the category's (syringe / pill / hand).
                            SizedBox(
                              key: const Key('vaxRecordIcon'),
                              width: 18,
                              height: 18,
                              child: Center(
                                child: LucideIcon(
                                  r.completed ? Lucide.circleCheck : cat.icon,
                                  size: r.completed ? 18 : 16,
                                  color: r.completed
                                      ? AppColors.emerald500
                                      : AppColors.neutral500,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    r.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.neutral800,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    meta,
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: r.completed
                                          ? FontWeight.w400
                                          : FontWeight.w600,
                                      color: statusColor,
                                    ),
                                  ),
                                  // The caretaker task made for this plan.
                                  if (r.task != null && !r.task!.completed)
                                    Padding(
                                      key: const Key('vaxRecordAssigned'),
                                      padding: const EdgeInsets.only(top: 2),
                                      child: Row(
                                        children: [
                                          const LucideIcon(
                                            Lucide.user,
                                            size: 13,
                                            color: AppColors.teal700,
                                          ),
                                          const SizedBox(width: 3),
                                          Flexible(
                                            child: Text(
                                              planAssigneeText(
                                                context,
                                                r.task!,
                                              ),
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 11,
                                                fontWeight: FontWeight.w500,
                                                color: AppColors.teal700,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  // Farrowing-day care is ticked on the
                                  // Farrowing Result form.
                                  // The small extras — where it's ticked
                                  // and who added it — share one line.
                                  Padding(
                                    padding: const EdgeInsets.only(top: 1),
                                    child: Wrap(
                                      spacing: 8,
                                      children: [
                                        if (widget.awaitingFarrowing &&
                                            !r.completed &&
                                            isFarrowingDayKey(
                                              r.type,
                                              r.timingKey,
                                            ))
                                          Text(
                                            context.t('farrowingDayFormHint'),
                                            key: const Key(
                                              'vaxFarrowingFormHint',
                                            ),
                                            style: const TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w500,
                                              color: AppColors.pink700,
                                            ),
                                          ),
                                        if (careAddedByText(context, r)
                                            case final addedBy?)
                                          Text(
                                            addedBy,
                                            key: const Key('vaxRecordAddedBy'),
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontSize: 11,
                                              color: AppColors.neutral500,
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                  if (canDoEarly)
                                    Container(
                                      key: const Key('vaxCanDoEarly'),
                                      margin: const EdgeInsets.only(top: 4),
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppColors.emerald100,
                                        borderRadius: BorderRadius.circular(
                                          999,
                                        ),
                                      ),
                                      child: Text(
                                        widget.completableFrom == null
                                            ? context.t('vaxCanDoEarly')
                                            : context.t('vaxCanDoEarlySince', {
                                                'date': formatDate(
                                                  widget.completableFrom,
                                                ),
                                              }),
                                        style: const TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.emerald700,
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            AnimatedRotation(
                              turns: _open ? 0.5 : 0,
                              duration: const Duration(milliseconds: 150),
                              child: const LucideIcon(
                                Lucide.chevronDown,
                                size: 20,
                                color: AppColors.neutral400,
                              ),
                            ),
                          ],
                        ),
                        if (_open) _actions(context, r),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _actions(BuildContext context, VaccinationRecord r) {
    final busy = widget.busy;
    final status = vaxRecordStatus(
      r,
      today: todayString(),
      completableFrom: widget.completableFrom,
      awaitingFarrowing: widget.awaitingFarrowing,
      missed: widget.missed,
      ended: widget.ended && !widget.record.completed,
      notNeeded: widget.notNeeded && !widget.record.completed,
    );
    final notYetCompletable = !r.completed && status.blockedKey != null;
    // Planned automatically — the pen cleaning / pen move (part of every
    // pregnancy, done by whoever farrows her; never given as a task) and
    // Weaning (part of every litter): never edited or deleted.
    final penPrep = isPenPrep(
      type: r.type,
      timingKey: r.timingKey,
      name: r.name,
    );
    final weaning = isWeaningPlan(
      type: r.type,
      timingKey: r.timingKey,
      name: r.name,
    );
    final penLocked = penPrep || weaning;
    final canDo = viewerCanDoPlan(context, r);
    // A caretaker changes only what they may (see viewerCanChangeRecord).
    final canChange = viewerCanChangeRecord(context, r) && !penLocked;
    // Undo: their own completion (pen jobs: only whoever farrows her) —
    // same as the server.
    final canUndo = viewerCanUndoRecord(context, r) && (!penPrep || canDo);
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (r.notes.trim().isNotEmpty) ...[
            Text(
              r.notes,
              style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
            ),
            const SizedBox(height: 8),
          ],
          if (r.completed && (r.completionNotes ?? '').trim().isNotEmpty) ...[
            Text(
              r.completionNotes!,
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
            const SizedBox(height: 8),
          ],
          // One compact action row: the primary action, then Edit/Delete as
          // labelled icon buttons. None of it on a view-only record.
          // Why Mark Done isn't available yet — on its own line, so the
          // date is never cut off inside the button.
          // An ended cycle's open plan: record it as done (asks the day).
          if (_readOnly &&
              widget.ended &&
              !r.completed &&
              widget.onRecordDone != null) ...[
            SizedBox(
              width: double.infinity,
              height: 40,
              child: OutlinedButton.icon(
                key: const Key('vaxRecordDone'),
                onPressed: busy ? null : widget.onRecordDone,
                icon: const LucideIcon(Lucide.check, size: 18),
                label: Text(context.t('vaxRecordAsDone')),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.emerald700,
                  side: const BorderSide(color: AppColors.emerald200),
                  backgroundColor: AppColors.white,
                ),
              ),
            ),
            const SizedBox(height: 6),
          ],
          if (!_readOnly && notYetCompletable && canDo) ...[
            Row(
              key: const Key('vaxBlockedReason'),
              children: [
                const LucideIcon(
                  Lucide.clock,
                  size: 14,
                  color: AppColors.neutral500,
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    context.t(status.blockedKey!, status.blockedValues),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral600,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
          ],
          if (!_readOnly && ((!r.completed && canDo) || canUndo || canChange))
            Row(
              children: [
                if ((!r.completed && canDo) || canUndo)
                  Expanded(
                    child: SizedBox(
                      height: 40,
                      child: r.completed
                          ? OutlinedButton.icon(
                              onPressed: busy ? null : widget.onUndo,
                              icon: const LucideIcon(
                                Lucide.rotateCcw,
                                size: 16,
                                color: AppColors.blue700,
                              ),
                              label: Text(
                                context.t('undoCompletion'),
                                overflow: TextOverflow.ellipsis,
                              ),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.blue700,
                                side: const BorderSide(color: AppColors.blue200),
                                backgroundColor: AppColors.blue50,
                                textStyle: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                ),
                              ),
                            )
                          : ElevatedButton.icon(
                              key: const Key('vaxMarkDone'),
                              onPressed: busy || notYetCompletable
                                  ? null
                                  : widget.onComplete,
                              icon: busy
                                  ? const SizedBox(
                                      width: 16,
                                      height: 16,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : const LucideIcon(Lucide.check, size: 18),
                              label: Text(
                                context.t('markDone'),
                                overflow: TextOverflow.ellipsis,
                              ),
                              style: ElevatedButton.styleFrom(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                ),
                              ),
                            ),
                    ),
                  ),
                if (canChange) ...[
                  const SizedBox(width: 8),
                  _IconAction(
                    key: const Key('vaxEdit'),
                    icon: Lucide.pencil,
                    tooltip: context.t('edit'),
                    color: AppColors.neutral700,
                    background: AppColors.white,
                    border: AppColors.neutral200,
                    onTap: busy ? null : widget.onEdit,
                  ),
                  const SizedBox(width: 8),
                  _IconAction(
                    key: const Key('vaxDelete'),
                    icon: Lucide.trash2,
                    tooltip: context.t('delete'),
                    color: AppColors.red600,
                    background: AppColors.red50,
                    border: AppColors.red200,
                    onTap: busy ? null : widget.onDelete,
                  ),
                ],
              ],
            ),
          if (!_readOnly && !canChange) ...[
            const SizedBox(height: 6),
            Text(
              context.t(
                weaning
                    ? 'weaningLocked'
                    : penLocked
                    ? (canDo
                          ? 'penPrepLocked'
                          : penFarrowedByOther(context, r)
                          ? 'penOtherCaretakerDoes'
                          : 'penOwnerDoes')
                    // A caretaker, not given this one: whose it is.
                    : !canDo && !r.completed && r.task?.assignedTo != null
                    ? 'vaxGivenToOther'
                    : !canDo && !r.completed
                    ? 'vaxOwnerDoesPlan'
                    : r.task != null
                    ? 'vaxOwnerTaskLockedNote'
                    : 'vaxOwnerPlanLockedNote',
                {
                  'name': penLocked && !canDo && penFarrowedByOther(context, r)
                      ? penFarrowerName(context, r)
                      : r.task?.assigneeName ?? context.t('caretakerRoleWord'),
                },
              ),
              key: const Key('vaxOwnerTaskLockedNote'),
              style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
            ),
          ],
          if (!_readOnly && r.completed && !canUndo && (canDo || !penPrep)) ...[
            const SizedBox(height: 6),
            Text(
              context.t('vaxUndoNotYoursNote'),
              key: const Key('vaxUndoNotYoursNote'),
              style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
            ),
          ],
          if (widget.onUnassign != null &&
              !_readOnly &&
              r.task != null &&
              !r.task!.completed) ...[
            const SizedBox(height: 8),
            SizedBox(
              height: 38,
              child: OutlinedButton.icon(
                key: const Key('vaxUnassign'),
                onPressed: busy ? null : widget.onUnassign,
                icon: const LucideIcon(Lucide.userMinus, size: 16),
                label: Text(
                  context.t('vaxUnassignName', {
                    'name':
                        r.task!.assigneeName ?? context.t('caretakerRoleWord'),
                  }),
                ),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.neutral600,
                  side: const BorderSide(color: AppColors.neutral200),
                ),
              ),
            ),
          ],
          if (widget.onAssign != null &&
              !penPrep &&
              !_readOnly &&
              !r.completed &&
              r.task == null &&
              (r.scheduledDate ?? '').isNotEmpty &&
              !widget.awaitingFarrowing) ...[
            const SizedBox(height: 8),
            SizedBox(
              height: 38,
              child: OutlinedButton.icon(
                key: const Key('vaxAssignToCaretaker'),
                onPressed: busy || widget.assignBlockedReason != null
                    ? null
                    : widget.onAssign,
                icon: const LucideIcon(Lucide.userPlus, size: 16),
                label: Text(context.t('vaxAssignToCaretaker')),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.teal700,
                  side: const BorderSide(color: AppColors.teal200),
                  backgroundColor: AppColors.teal50,
                ),
              ),
            ),
            if (widget.assignBlockedReason != null) ...[
              const SizedBox(height: 4),
              Text(
                widget.assignBlockedReason!,
                key: const Key('vaxAssignBlocked'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.neutral500,
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}

class _IconAction extends StatelessWidget {
  const _IconAction({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.color,
    required this.background,
    required this.border,
    required this.onTap,
  });

  final LucideGlyph icon;

  /// Also the button's word ("Edit" / "Delete").
  final String tooltip;
  final Color color;
  final Color background;
  final Color border;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final fg = onTap == null ? color.withValues(alpha: 0.4) : color;
    return Semantics(
      button: true,
      label: tooltip,
      child: Material(
        color: background,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: Container(
            height: 40,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: border),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                LucideIcon(icon, size: 16, color: fg),
                const SizedBox(width: 6),
                Text(tooltip, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: fg)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

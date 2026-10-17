import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../sow_condition/vaccination/vax_record_card.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import 'cal_detail.dart';
import '../../core/vaccination_timeline.dart' show isPenPrep;
import '../../shared/widgets/health_icon.dart';

/// A planned vaccine / medication / practice on the Calendar, read-only: its
/// type, sow, date, status and who it's assigned to. (A plan that has a task
/// opens that task instead — completing the task completes the plan.) Same
/// layout as every calendar sheet ([CalDetail]).
Future<void> openPlanDetailSheet(
  BuildContext context, {
  required VaccinationRecord plan,
  String? sowLabel,
  String? assigneeName,
}) {
  final style = vaxCategoryStyle(plan.category);
  return showAppBottomSheet<void>(
    context,
    title: sowLabel ?? plan.name,
    child: Builder(
      builder: (context) => CalDetail(
        key: const Key('calPlanDetail'),
        icon: style.glyph,
        foreground: AppColors.pink700,
        background: AppColors.pink50,
        what: '${context.t(style.labelKey)} · ${plan.name}',
        when: context.fmtDate(plan.scheduledDate),
        status: plan.completed
            ? CalStatusChip(
                tone: CalTone.done,
                icon: Lucide.circleCheck,
                label:
                    '${context.t('filterCompleted')} · ${context.fmtDate(plan.completedDate)}',
              )
            : CalStatusChip(
                tone: CalTone.planned,
                icon: Lucide.clock,
                label: context.t('vaxPlannedStatus'),
              ),
        rows: [
          CalRow.text(label: context.t('relatedSow'), value: sowLabel ?? '—'),
          if (assigneeName != null)
            CalRow.text(label: context.t('calRowWho'), value: assigneeName),
        ],
        footerNote: context.t(
          isPenPrep(type: plan.type, timingKey: plan.timingKey, name: plan.name)
              ? 'calPenPrepHint'
              : 'calPlanDetailHint',
        ),
      ),
    ),
  );
}

/// "Task" on the Calendar — the same layout as every calendar sheet: who
/// (her, else the task) as the title, "Category · task" and the due date +
/// status, then the facts (sow, description, Created By / Assigned To /
/// Completed By — each from its own field — and completion notes), then
/// `[Edit] [main action]`. The Owner may complete a Caretaker-assigned task
/// too (the assignment is kept server-side; the Owner is recorded as the
/// completer). [onUndo] (reopen) is only passed when the Owner completed it.
Future<void> openTaskDetailSheet(
  BuildContext context, {
  required Task task,
  // A late heat check task whose window is still open (its last day).
  String? heatOpenUntil,
  Sow? relatedSow,
  String? assignedCaretakerName,
  required VoidCallback onEdit,
  VoidCallback? onMarkDone,
  VoidCallback? onUndo,
  bool? needsAssessment,
  bool needsHeatCheck = false,
}) {
  return showAppBottomSheet<void>(
    context,
    title: relatedSow?.tagId ?? task.title,
    child: _TaskDetail(
      task: task,
      heatOpenUntil: heatOpenUntil,
      relatedSow: relatedSow,
      assignedCaretakerName: assignedCaretakerName,
      onEdit: onEdit,
      onMarkDone: onMarkDone,
      onUndo: onUndo,
      needsAssessment: needsAssessment ?? task.isHealthAssessment,
      needsHeatCheck: needsHeatCheck,
    ),
  );
}

/// Due date (+ time) and the status chip for a task — shared by the Owner's
/// and the Caretaker's task sheets.
({String when, Widget status}) taskWhenAndStatus(
  BuildContext context,
  Task task,
  String? heatOpenUntil,
) {
  final dueTime = task.dueTime.trim();
  // Shared with TaskController/MyTaskController's own isOverdue() (see
  // core/date_utils.dart) — not a separate calculation.
  final raw = taskStatus(
    completed: task.completed,
    dueDate: task.dueDate,
    dueTime: task.dueTime,
  );
  // A late heat check task with her window still open isn't overdue yet.
  final stillTime = raw == TaskStatus.overdue && heatOpenUntil != null;
  final when =
      '${formatDate(task.dueDate)}${dueTime.isNotEmpty ? ' · ${formatTimeString12h(dueTime)}' : ''}';
  final Widget status = stillTime
      ? CalStatusChip(
          tone: CalTone.soon,
          icon: Lucide.clock,
          labelKey: const Key('taskHeatStillTime'),
          label: context.t('heatStillTimeUntil', {
            'date': context
                .fmtDate(heatOpenUntil)
                .replaceFirst(RegExp(r',? \d{4}$'), ''),
          }),
        )
      : switch (raw) {
          TaskStatus.completed => CalStatusChip(
            tone: CalTone.done,
            icon: Lucide.circleCheck,
            label: context.t('filterCompleted'),
          ),
          TaskStatus.overdue => CalStatusChip(
            tone: CalTone.overdue,
            icon: Lucide.circleAlert,
            label: context.t('overdue'),
          ),
          TaskStatus.upcoming => CalStatusChip(
            tone: CalTone.planned,
            icon: Lucide.clock,
            label: context.t('taskStatusUpcoming'),
          ),
        };
  return (when: when, status: status);
}

/// A person row: the name, plus "· Caretaker" when they are one.
Widget calPersonValue(
  BuildContext context,
  String name, {
  required bool caretaker,
}) => Wrap(
  children: [
    CalValue(name),
    if (caretaker)
      CalValue(
        ' · ${context.t('caretakerRoleWord')}',
        bold: false,
        color: AppColors.neutral500,
      ),
  ],
);

class _TaskDetail extends StatelessWidget {
  const _TaskDetail({
    required this.task,
    this.heatOpenUntil,
    required this.relatedSow,
    required this.assignedCaretakerName,
    required this.onEdit,
    required this.onMarkDone,
    this.onUndo,
    this.needsAssessment = false,
    this.needsHeatCheck = false,
  });

  /// A Health Assessment task whose sow can still be assessed: its button
  /// opens the assessment instead of ticking it.
  final bool needsAssessment;

  /// A Heat Check task while her check is open: "Do Heat Check".
  final bool needsHeatCheck;

  final Task task;
  final String? heatOpenUntil;
  final Sow? relatedSow;
  final String? assignedCaretakerName;
  final VoidCallback onEdit;
  final VoidCallback? onMarkDone;
  final VoidCallback? onUndo;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final completionNotes = (task.completionNotes ?? '').trim();
    final description = task.description.trim();
    // A Caretaker's own task still assigned to them shows only "Created By" —
    // "Assigned To" would just repeat the same person.
    final showAssignedTo =
        assignedCaretakerName != null &&
        !(task.createdByCaretaker &&
            task.createdByName == assignedCaretakerName);
    final ws = taskWhenAndStatus(context, task, heatOpenUntil);
    final sow = relatedSow;

    return CalDetail(
      icon: cfg.glyph,
      foreground: cfg.foreground,
      background: cfg.background,
      what: sow != null
          ? '${context.t(cfg.labelKey)} · ${task.title}'
          : context.t(cfg.labelKey),
      when: ws.when,
      status: ws.status,
      rows: [
        if (sow != null)
          CalRow.text(
            label: context.t('relatedSow'),
            value: '${sow.tagId} · ${sow.breed}',
          ),
        if (description.isNotEmpty)
          CalRow(
            label: context.t('descriptionLabel'),
            child: CalValue(description, bold: false),
          ),
        // People — who created, who owns, who completed it.
        if (task.createdByCaretaker)
          CalRow(
            label: context.t('createdByHeading'),
            child: calPersonValue(
              context,
              task.createdByName ?? context.t('caretakerRoleWord'),
              caretaker: true,
            ),
          ),
        if (showAssignedTo)
          CalRow(
            label: context.t('assignedToHeading'),
            child: calPersonValue(
              context,
              assignedCaretakerName!,
              caretaker: true,
            ),
          ),
        if (task.completed && task.completedByRole != null)
          CalRow(
            label: context.t('completedByHeading'),
            child: task.completedByRole == 'owner'
                ? CalValue(context.t('youLabel'))
                : calPersonValue(
                    context,
                    task.completedByName ?? context.t('caretakerRoleWord'),
                    caretaker: true,
                  ),
          ),
        if (task.completed && completionNotes.isNotEmpty)
          CalRow(
            label: context.t('completionNotesLabel'),
            child: CalValue(completionNotes, bold: false),
          ),
      ],
      actions: [
        OutlinedButton.icon(
          onPressed: onEdit,
          icon: const LucideIcon(Lucide.squarePen, size: 16),
          label: Text(context.t('edit')),
          style: calSecondaryStyle(),
        ),
        if (onMarkDone != null)
          ElevatedButton.icon(
            onPressed: onMarkDone,
            icon: LucideIcon(
              needsAssessment
                  ? healthGlyph
                  : needsHeatCheck
                  ? Lucide.clipboardCheck
                  : Lucide.circleCheck,
              size: 16,
            ),
            label: Text(
              context.t(
                needsAssessment
                    ? 'doAssessmentButton'
                    : needsHeatCheck
                    ? 'doHeatCheckButton'
                    : 'markDone',
              ),
            ),
            style: calPrimaryStyle(),
          ),
        if (onUndo != null)
          ElevatedButton.icon(
            onPressed: onUndo,
            icon: const LucideIcon(Lucide.rotateCcw, size: 16),
            label: Text(context.t('reopenTaskButton')),
            style: calUndoStyle(),
          ),
      ],
    );
  }
}

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../sow_condition/vaccination/vax_record_card.dart';
import '../../shared/widgets/app_bottom_sheet.dart';

/// "Task Details" sheet — Figma `Calendar.tsx` task-detail modal, top to
/// bottom: the bold title (the focus); a Due/Status row; Category with the
/// related sow beside it (Category full-width when there's none); the task's
/// own Description; then the people — "Created By" (Caretaker-created only),
/// "Assigned To" (skipped when it's that same Caretaker), "Completed By" —
/// three separate facts, each with its own icon, never inferred from one
/// another; then the Completion Notes the completer wrote. Every section is
/// hidden when its field is empty — the Owner never sees a "No notes added"
/// placeholder here (that's the Caretaker's own workflow, see
/// caretaker_task_detail_sheet.dart). Finally `[Edit] [Mark as Done]`. The
/// Owner may complete a Caretaker-assigned task
/// too (same as Caretaker → View Details): the assignment is kept server-side
/// and the Owner is recorded separately as the completer. For an already-
/// completed task, [onUndo] replaces it with an "Undo"/reopen button — but
/// only when the caller passes one; the caller (calendar_screen.dart) only
/// ever does so when `task.completedByRole == 'owner'`, mirroring the
/// backend's canReopenTask (only the person who completed a task may reopen
/// it) and CaretakerDetailModal.tsx's `byOwner` gate on Web, so a task a
/// Caretaker completed never gets an Undo button here.
/// A planned vaccine / medication / practice on the Calendar, read-only: its
/// type, sow, date, status and who it's assigned to. (A plan that has a task
/// opens that task instead — completing the task completes the plan.)
Future<void> openPlanDetailSheet(
  BuildContext context, {
  required VaccinationRecord plan,
  String? sowLabel,
  String? assigneeName,
}) {
  final style = vaxCategoryStyle(plan.category);
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('categoryVaccination'),
    child: Builder(
      builder: (context) => Column(
        key: const Key('calPlanDetail'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AppColors.pink50,
                  borderRadius: BorderRadius.circular(12),
                ),
                alignment: Alignment.center,
                child: Icon(style.icon, size: 20, color: AppColors.pink700),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      plan.name,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral900,
                      ),
                    ),
                    Text(
                      context.t(style.labelKey),
                      style: const TextStyle(fontSize: 12, color: AppColors.pink700),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          _PlanRow(label: context.t('relatedSow'), value: sowLabel ?? '—'),
          _PlanRow(label: context.t('scheduledDateLabel'), value: context.fmtDate(plan.scheduledDate)),
          _PlanRow(
            label: context.t('statusLabel'),
            value: plan.completed
                ? '${context.t('filterCompleted')} · ${context.fmtDate(plan.completedDate)}'
                : context.t('vaxPlannedStatus'),
          ),
          if (assigneeName != null) _PlanRow(label: context.t('assignTo'), value: assigneeName),
          const SizedBox(height: 8),
          Text(
            context.t('calPlanDetailHint'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ],
      ),
    ),
  );
}

class _PlanRow extends StatelessWidget {
  const _PlanRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 110,
            child: Text(label, style: const TextStyle(fontSize: 13, color: AppColors.neutral500)),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
          ),
        ],
      ),
    );
  }
}

Future<void> openTaskDetailSheet(
  BuildContext context, {
  required Task task,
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
    title: context.tRead('taskDetailsTitle'),
    child: _TaskDetail(
      task: task,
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

class _TaskDetail extends StatelessWidget {
  const _TaskDetail({
    required this.task,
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
    final dueTime = task.dueTime.trim();
    // A Caretaker's own task that is still assigned to them shows only
    // "Created By" — "Assigned To" would just repeat the same person (same
    // name comparison as the Tasks screen and Web).
    final showAssignedTo = assignedCaretakerName != null &&
        !(task.createdByCaretaker && task.createdByName == assignedCaretakerName);
    // Shared with TaskController/MyTaskController's own isOverdue() (see
    // core/date_utils.dart) — not a separate calculation.
    final status = taskStatus(completed: task.completed, dueDate: task.dueDate);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: cfg.background,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            task.title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              height: 1.3,
              color: AppColors.neutral900,
            ),
          ),
        ),
        const SizedBox(height: 12),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: _InfoBox(
                label: context.t('dueLabel'),
                child: Text.rich(
                  TextSpan(
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral900,
                    ),
                    children: [
                      TextSpan(text: formatDate(task.dueDate)),
                      if (dueTime.isNotEmpty)
                        TextSpan(
                          text: ' · ${formatTimeString12h(dueTime)}',
                          style: const TextStyle(
                            fontWeight: FontWeight.w400,
                            color: AppColors.neutral500,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _InfoBox(
                label: context.t('statusLabel'),
                child: _StatusValue(status: status),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        // Category, plus the related sow beside it when there is one —
        // Category takes the full width otherwise (no empty slot).
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: _InfoBox(
                label: context.t('categoryLabel'),
                child: Text(
                  context.t(cfg.labelKey),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: cfg.foreground,
                  ),
                ),
              ),
            ),
            if (relatedSow != null) ...[
              const SizedBox(width: 12),
              Expanded(
                child: _InfoBox(
                  label: context.t('relatedSow'),
                  child: Text(
                    '${relatedSow!.tagId} · ${relatedSow!.breed}',
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral900,
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ],
          ],
        ),
        if (description.isNotEmpty) ...[
          const SizedBox(height: 12),
          _InfoBox(
            label: context.t('descriptionLabel'),
            child: _NotesText(description),
          ),
        ],
        // People — who created, who owns, who completed it — three separate
        // facts, each from its own field, never inferred from one another.
        // "Created By" only appears for a Caretaker-created task.
        if (task.createdByCaretaker) ...[
          const SizedBox(height: 12),
          _PersonBox(
            label: context.t('createdByHeading'),
            icon: Icons.person_add_alt_1_rounded,
            iconColor: AppColors.blue600,
            name: task.createdByName ?? context.t('caretakerRoleWord'),
            caretaker: true,
          ),
        ],
        if (showAssignedTo) ...[
          const SizedBox(height: 12),
          _PersonBox(
            label: context.t('assignedToHeading'),
            icon: Icons.assignment_ind_rounded,
            iconColor: AppColors.purple600,
            name: assignedCaretakerName!,
            caretaker: true,
          ),
        ],
        if (task.completed && task.completedByRole != null) ...[
          const SizedBox(height: 12),
          _PersonBox(
            label: context.t('completedByHeading'),
            icon: Icons.check_circle_rounded,
            iconColor: AppColors.emerald600,
            name: task.completedByRole == 'owner'
                ? context.t('youLabel')
                : (task.completedByName ?? context.t('caretakerRoleWord')),
            caretaker: task.completedByRole == 'caretaker',
          ),
        ],
        // What the completer wrote — after "Completed By", separate from the
        // task's own description.
        if (task.completed && completionNotes.isNotEmpty) ...[
          const SizedBox(height: 12),
          _InfoBox(
            label: context.t('completionNotesLabel'),
            child: _NotesText(completionNotes),
          ),
        ],
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: onEdit,
                icon: const Icon(Icons.edit_rounded, size: 16),
                label: Text(context.t('edit')),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.neutral700,
                  side: const BorderSide(color: AppColors.neutral300),
                  minimumSize: const Size.fromHeight(48),
                  textStyle:
                      const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                ),
              ),
            ),
            if (onMarkDone != null) ...[
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: onMarkDone,
                  icon: Icon(
                    needsAssessment
                        ? Icons.monitor_heart_rounded
                        : Icons.check_circle_rounded,
                    size: 16,
                  ),
                  // A Health Assessment task: do the sow's assessment.
                  label: Text(context.t(needsAssessment
                      ? 'doAssessmentButton'
                      : needsHeatCheck
                          ? 'doHeatCheckButton'
                          : 'markDone')),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.emerald600,
                    foregroundColor: AppColors.white,
                    elevation: 0,
                    minimumSize: const Size.fromHeight(48),
                    textStyle:
                        const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ],
            if (onUndo != null) ...[
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: onUndo,
                  icon: const Icon(Icons.replay_rounded, size: 16),
                  label: Text(context.t('reopenTaskButton')),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.amber50,
                    foregroundColor: AppColors.amber700,
                    elevation: 0,
                    minimumSize: const Size.fromHeight(48),
                    textStyle:
                        const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ],
          ],
        ),
      ],
    );
  }
}

/// The Status box's value — Completed (green) / Overdue (red) / Upcoming
/// (blue), each with its own icon, replacing the old flat "Active"/
/// "Completed" binary. Shared between the Owner's and Caretaker's task
/// detail sheets.
class _StatusValue extends StatelessWidget {
  const _StatusValue({required this.status});

  final TaskStatus status;

  @override
  Widget build(BuildContext context) {
    final (icon, color, labelKey) = switch (status) {
      TaskStatus.completed => (Icons.check_circle_rounded, AppColors.emerald600, 'filterCompleted'),
      TaskStatus.overdue => (Icons.error_rounded, AppColors.red600, 'overdue'),
      TaskStatus.upcoming => (Icons.schedule_rounded, AppColors.blue600, 'taskStatusUpcoming'),
    };
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: color),
        const SizedBox(width: 6),
        Text(
          context.t(labelKey),
          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: color),
        ),
      ],
    );
  }
}

/// Body text of the Description / Completion Notes boxes.
class _NotesText extends StatelessWidget {
  const _NotesText(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(
          fontSize: 14,
          height: 1.4,
          color: AppColors.neutral700,
        ),
      );
}

/// Created By / Assigned To / Completed By box: a role icon beside the label
/// (so the three read as distinct at a glance), the person's name, plus the
/// "Caretaker" role word under it when [caretaker]. White with a border,
/// setting the people apart from the grey task-fact boxes above.
class _PersonBox extends StatelessWidget {
  const _PersonBox({
    required this.label,
    required this.icon,
    required this.iconColor,
    required this.name,
    required this.caretaker,
  });

  final String label;
  final IconData icon;
  final Color iconColor;
  final String name;
  final bool caretaker;

  @override
  Widget build(BuildContext context) {
    return _InfoBox(
      label: label,
      labelIcon: Icon(icon, size: 14, color: iconColor),
      outlined: true,
      trailing: caretaker
          ? Text(
              context.t('caretakerRoleWord'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            )
          : null,
      child: Text(
        name,
        style: const TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w600,
          color: AppColors.neutral900,
        ),
      ),
    );
  }
}

/// The Due / Status / Assigned To / Notes boxes — Figma `Calendar.tsx`
/// task-detail modal (`bg-neutral-50 rounded-xl px-4 py-3`). [trailing] adds
/// a second, smaller line under [child] (used for the "Caretaker" role word
/// under the Assigned To name).
class _InfoBox extends StatelessWidget {
  const _InfoBox({
    required this.label,
    required this.child,
    this.trailing,
    this.labelIcon,
    this.outlined = false,
  });

  final String label;
  final Widget child;
  final Widget? trailing;

  /// Optional small icon before [label] (the people boxes).
  final Widget? labelIcon;

  /// White with a border instead of the grey fill (the people boxes).
  final bool outlined;

  @override
  Widget build(BuildContext context) {
    final labelText = Text(
      label,
      style: const TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w500,
        color: AppColors.neutral500,
      ),
    );
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: outlined ? AppColors.white : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: outlined ? Border.all(color: AppColors.neutral100) : null,
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (labelIcon != null)
            Row(
              children: [labelIcon!, const SizedBox(width: 6), labelText],
            )
          else
            labelText,
          const SizedBox(height: 2),
          child,
          if (trailing != null) ...[
            const SizedBox(height: 2),
            trailing!,
          ],
        ],
      ),
    );
  }
}


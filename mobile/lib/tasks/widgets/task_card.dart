import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import 'task_due_line.dart';
import 'task_stat_cards.dart' show isTaskDueToday;
import 'vax_plan_task.dart';
import 'task_card_parts.dart';
import '../../shared/widgets/health_icon.dart';

/// One task row on the Tasks screen — Figma Make `Tasks.tsx` card (same
/// design as Web's Tasks page). Checkbox toggles complete/reopen; edit is
/// hidden once completed; delete always shows. Status styling: Overdue (red),
/// Due Today (amber), Completed (green), Pending/Upcoming (neutral).
class TaskCard extends StatelessWidget {
  const TaskCard({
    super.key,
    required this.task,
    required this.sow,
    required this.assignmentSummary,
    required this.completionSummary,
    required this.overdue,
    required this.busy,
    required this.onToggle,
    required this.onEdit,
    required this.onDelete,
    this.onDoAssessment,
    this.onDoHeatCheck,
    this.notNeeded = false,
  });

  final Task task;
  final Sow? sow;

  /// Already-composed "Created by {name}" (a Caretaker-created task) and/or
  /// "Assigned to {name}" line, or null when neither applies. Composed by the
  /// screen from `createdByRole`/`createdByName` and `assignedTo` — this card
  /// never inspects `createdBy` itself, kept entirely independent of
  /// [completionSummary].
  final String? assignmentSummary;

  /// Already-composed "Completed by {name} on {date}" line (or a truthful
  /// generic "Completed by Owner/Caretaker" fallback when no name could be
  /// resolved) — only read when [Task.completed] is true. Composed by the
  /// screen from the backend's own `completedByName`/`completedByRole`,
  /// never inferred from `assignedTo`.
  final String completionSummary;
  final bool overdue;
  final bool busy;
  final VoidCallback onToggle;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  /// A Health Assessment task (the Owner's own recheck): done by assessing
  /// its sow. Null hides the button.
  final VoidCallback? onDoAssessment;

  /// A Heat Check task while her check is open: record it. Null hides it.
  final VoidCallback? onDoHeatCheck;

  /// A Heat Check task whose pregnancy was already decided.
  final bool notNeeded;

  @override
  Widget build(BuildContext context) {
    final completed = task.completed;
    final showRed = !completed && overdue;
    // A Heat Check task: due any day in its window.
    final win = heatTaskWindowOf(context, task);
    // Her heat check window isn't open yet: nothing to record — it says
    // from when (same as Web).
    final heatNotYet =
        !completed && win != null && todayString().compareTo(win.from) < 0;
    final dueToday = win != null
        ? !overdue && isTaskDueToday(task, win)
        : !completed && !overdue && task.dueDate == todayString();

    // Subtle tints over white — Web's `bg-*-50/30` card backgrounds.
    Color tint(Color c) =>
        Color.alphaBlend(c.withValues(alpha: 0.3), AppColors.white);
    final (Color background, Color borderColor) = completed
        ? (tint(AppColors.emerald50), AppColors.emerald100)
        : showRed
        ? (tint(AppColors.red50), AppColors.red200)
        : dueToday
        ? (tint(AppColors.amber50), AppColors.amber200)
        // Upcoming: plain white, neutral gray border (same as Web).
        : (AppColors.white, AppColors.neutral200);

    final status = completed
        ? CardStatus.completed
        : showRed
        ? CardStatus.overdue
        : dueToday
        ? CardStatus.dueToday
        : CardStatus.upcoming;

    // Line 1: kind (every card has one), the plan, the sow, who.
    final chips = <Widget>[
      kindChipOf(task),
      // A task for a planned vaccine / medicine / practice.
      if (task.vaccinationRecord != null)
        VaxPlanTaskChip(plan: task.vaccinationRecord!),
      if (sow != null) SowTag(label: sow!.tagId),
      if (assignmentSummary != null)
        CardChip(
          label: assignmentSummary!,
          icon: Lucide.user,
          foreground: AppColors.teal700,
          background: AppColors.teal50,
          border: AppColors.teal200,
        ),
    ];

    return Container(
      key: Key('taskCard-${task.id}'),
      padding: const EdgeInsets.fromLTRB(14, 14, 8, 14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor),
        boxShadow: const [
          BoxShadow(
            color: Color(0x0A000000),
            blurRadius: 3,
            offset: Offset(0, 1),
          ),
        ],
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: InkWell(
              onTap: busy ? null : onToggle,
              customBorder: const CircleBorder(),
              child: LucideIcon(
                completed ? Lucide.circleCheck : Lucide.circle,
                size: 24,
                color: completed ? AppColors.emerald600 : AppColors.neutral300,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Hierarchy: title → description → due line → chips →
                // (completed) notes + completed-by.
                // Title row: the edit/delete actions sit beside the title only,
                // so the due line and chips below use the card's full width.
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        task.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 15,
                          height: 1.3,
                          fontWeight: FontWeight.w600,
                          color: completed
                              ? AppColors.neutral500
                              : AppColors.neutral900,
                          decoration: completed
                              ? TextDecoration.lineThrough
                              : null,
                        ),
                      ),
                    ),
                    StatusPill(status: status),
                    const SizedBox(width: 4),
                    // Figma `Tasks.tsx`: `flex gap-1 flex-shrink-0` — the edit + delete
                    // actions sit side by side at the card's top-right. Edit is hidden
                    // once the task is completed; delete always shows.
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (!completed) ...[
                          _IconButton(
                            icon: Lucide.squarePen,
                            tooltip: context.t('editTaskTitle'),
                            tint: AppColors.emerald50,
                            onTap: busy ? null : onEdit,
                          ),
                          const SizedBox(width: 4),
                        ],
                        _IconButton(
                          icon: Lucide.trash2,
                          tooltip: context.t('deleteTaskTitle'),
                          tint: AppColors.red50,
                          onTap: busy ? null : onDelete,
                        ),
                      ],
                    ),
                  ],
                ),
                if (task.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    task.description.trim(),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      height: 1.35,
                      color: AppColors.neutral600,
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                Wrap(spacing: 6, runSpacing: 6, children: chips),
                // Line 2: when — calm grey (the status pill says if it's late).
                const SizedBox(height: 8),
                TaskDueLine(
                  task: task,
                  emphasized: false,
                  color: AppColors.neutral500,
                ),
                if (!completed && notNeeded)
                  Padding(
                    key: Key('taskNotNeeded-${task.id}'),
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(
                      context.t('taskNotNeeded'),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ),
                if (completed && (task.completionNotes ?? '').trim().isNotEmpty)
                  Container(
                    key: const Key('taskCompletionNotes'),
                    width: double.infinity,
                    margin: const EdgeInsets.only(top: 10),
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: AppColors.emerald50,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AppColors.emerald200),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('completionNotesLabel'),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: AppColors.emerald900,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          task.completionNotes!.trim(),
                          style: const TextStyle(
                            fontSize: 13,
                            color: AppColors.emerald800,
                          ),
                        ),
                      ],
                    ),
                  ),
                if (heatNotYet)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(
                      context.t('heatCalRecordFrom', {
                        'date': context
                            .fmtDate(win.from)
                            .replaceFirst(RegExp(r',? \d{4}$'), ''),
                      }),
                      key: Key('taskHeatFrom-${task.id}'),
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ),
                // Footer: the one thing to do — a health check / heat check,
                // else Mark Done (same as the circle, e.g. a Farm Task).
                if (!completed)
                  CardFooter(
                    action: onDoAssessment != null
                        ? FooterButton(
                            key: Key('taskDoAssessment-${task.id}'),
                            icon: healthGlyph,
                            label: context.t('doAssessmentButton'),
                            onPressed: busy ? null : onDoAssessment,
                          )
                        : onDoHeatCheck != null
                        ? FooterButton(
                            key: Key('taskDoHeatCheck-${task.id}'),
                            icon: Lucide.clipboardCheck,
                            label: context.t('doHeatCheckButton'),
                            onPressed: busy || heatNotYet
                                ? null
                                : onDoHeatCheck,
                          )
                        : FooterButton(
                            key: Key('taskMarkDone-${task.id}'),
                            icon: Lucide.circleCheck,
                            label: context.t('markDone'),
                            onPressed: busy ? null : onToggle,
                          ),
                  ),
                if (completed && completionSummary.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Row(
                      children: [
                        const LucideIcon(
                          Lucide.user,
                          size: 12,
                          color: AppColors.neutral500,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            completionSummary,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.neutral500,
                            ),
                          ),
                        ),
                      ],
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

/// `p-2 rounded-full` icon action — Figma `Tasks.tsx` task-card buttons.
/// Resting state is a `size-4` (16px) `neutral-400` glyph; the press ripple
/// and highlight take the action's [tint] (emerald-50 for edit, red-50 for
/// delete), standing in for the prototype's `hover:bg-*`.
class _IconButton extends StatelessWidget {
  const _IconButton({
    required this.icon,
    required this.tooltip,
    required this.tint,
    required this.onTap,
  });

  final LucideGlyph icon;
  final String tooltip;
  final Color tint;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        type: MaterialType.transparency,
        shape: const CircleBorder(),
        child: InkWell(
          onTap: onTap,
          customBorder: const CircleBorder(),
          highlightColor: tint,
          splashColor: tint,
          hoverColor: tint,
          child: Padding(
            padding: const EdgeInsets.all(6),
            child: LucideIcon(icon, size: 16, color: AppColors.neutral400),
          ),
        ),
      ),
    );
  }
}

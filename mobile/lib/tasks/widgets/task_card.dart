import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../models/task.dart';

/// One task row on the Tasks screen — Figma Make `Tasks.tsx` card.
/// Checkbox toggles complete/reopen; edit is hidden once completed; delete
/// always shows. Overdue (active + past due) tasks get the red treatment.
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
  });

  final Task task;
  final Sow? sow;

  /// Already-composed "Assigned to {name}" (Owner-assigned, or a legacy task
  /// predating `createdBy`) or "Created by {name}" (the Caretaker created it
  /// for themselves) line, or null when unassigned or the `assignedTo` id no
  /// longer resolves to a known caretaker. Composed by the screen — this
  /// card never inspects `createdBy` itself, kept entirely independent of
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

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final completed = task.completed;
    final showRed = !completed && overdue;

    final meta = StringBuffer()
      ..write(overdue ? context.t('overdueDash') : '')
      ..write(formatDate(task.dueDate));
    if (task.dueTime.isNotEmpty) {
      meta.write(context.t('atTime', {'time': formatTimeString12h(task.dueTime)}));
    }

    final card = Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: showRed ? AppColors.red50 : AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: showRed ? AppColors.red200 : AppColors.neutral100,
        ),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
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
              child: Icon(
                completed ? Icons.check_circle : Icons.circle_outlined,
                size: 26,
                color: completed
                    ? AppColors.emerald600
                    : AppColors.neutral300,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  task.title,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w500,
                    color: completed
                        ? AppColors.neutral500
                        : AppColors.neutral900,
                    decoration:
                        completed ? TextDecoration.lineThrough : null,
                  ),
                ),
                if (task.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    task.description.trim(),
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral600,
                    ),
                  ),
                ],
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    _Chip(
                      label: context.t(cfg.labelKey),
                      foreground: cfg.foreground,
                      background: cfg.background,
                      border: cfg.border,
                    ),
                    if (sow != null)
                      _Chip(
                        label: sow!.tagId,
                        foreground: const Color(0xFFEC4899),
                        background: const Color(0xFFFDF2F8),
                        border: const Color(0xFFF9A8D4),
                      ),
                    if (assignmentSummary != null)
                      _Chip(
                        label: assignmentSummary!,
                        foreground: AppColors.blue700,
                        background: AppColors.blue50,
                        border: AppColors.blue200,
                      ),
                    Text(
                      meta.toString(),
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight:
                            overdue ? FontWeight.w500 : FontWeight.w400,
                        color: overdue
                            ? AppColors.red600
                            : AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
                if (completed) ...[
                  const SizedBox(height: 8),
                  if ((task.completionNotes ?? '').trim().isNotEmpty)
                    Container(
                      width: double.infinity,
                      margin: const EdgeInsets.only(bottom: 6),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.neutral50,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            context.t('completionNotesLabel'),
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral500,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            task.completionNotes!.trim(),
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.neutral700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  if (completionSummary.isNotEmpty)
                    Text(
                      completionSummary,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.neutral400,
                      ),
                    ),
                ],
              ],
            ),
          ),
          const SizedBox(width: 4),
          // Figma `Tasks.tsx`: `flex gap-1 flex-shrink-0` — the edit + delete
          // actions sit side by side at the card's top-right. Edit is hidden
          // once the task is completed; delete always shows.
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!completed) ...[
                _IconButton(
                  icon: Icons.edit_rounded,
                  tooltip: context.t('editTaskTitle'),
                  tint: AppColors.emerald50,
                  onTap: busy ? null : onEdit,
                ),
                const SizedBox(width: 4),
              ],
              _IconButton(
                icon: Icons.delete_rounded,
                tooltip: context.t('deleteTaskTitle'),
                tint: AppColors.red50,
                onTap: busy ? null : onDelete,
              ),
            ],
          ),
        ],
      ),
    );

    return Opacity(opacity: completed ? 0.6 : 1, child: card);
  }
}

class _Chip extends StatelessWidget {
  const _Chip({
    required this.label,
    required this.foreground,
    required this.background,
    required this.border,
  });

  final String label;
  final Color foreground;
  final Color background;
  final Color border;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: foreground,
        ),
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

  final IconData icon;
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
            padding: const EdgeInsets.all(8),
            child: Icon(icon, size: 16, color: AppColors.neutral400),
          ),
        ),
      ),
    );
  }
}

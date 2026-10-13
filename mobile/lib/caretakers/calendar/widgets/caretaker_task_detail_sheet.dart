import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../core/task_categories.dart';
import '../../../i18n/t.dart';
import '../../../models/sow.dart';
import '../../../models/task.dart';
import '../../../shared/widgets/app_bottom_sheet.dart';

/// "Task Details" sheet for the Caretaker Calendar — visually matches Owner's
/// `calendar/widgets/event_detail_sheet.dart` exactly, minus the Edit button
/// (Owner-only). "Mark as Done" is wired by the caller to the Phase 5
/// completion flow (the completion-notes sheet), never a second, notes-less
/// completion path. [onMarkDone] is only ever shown for a not-yet-completed
/// task; [onUndo] replaces it once completed, and only when the caller
/// passes one — the caller (caretaker_calendar_screen.dart) only does so
/// when `task.completedByRole == 'caretaker'`, mirroring the backend's
/// canReopenTask (only the person who completed a task may reopen it) and
/// the exact same gate already used by caretaker_tasks_screen.dart's own
/// `onToggle`.
Future<void> openCaretakerTaskDetailSheet(
  BuildContext context, {
  required Task task,
  Sow? relatedSow,
  required VoidCallback onMarkDone,
  VoidCallback? onUndo,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('taskDetailsTitle'),
    child: _CaretakerTaskDetail(
      task: task,
      relatedSow: relatedSow,
      onMarkDone: onMarkDone,
      onUndo: onUndo,
    ),
  );
}

class _CaretakerTaskDetail extends StatelessWidget {
  const _CaretakerTaskDetail({
    required this.task,
    required this.relatedSow,
    required this.onMarkDone,
    this.onUndo,
  });

  final Task task;
  final Sow? relatedSow;
  final VoidCallback onMarkDone;
  final VoidCallback? onUndo;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final completionNotes = (task.completionNotes ?? '').trim();
    final description = task.description.trim();
    final notes = completionNotes.isNotEmpty ? completionNotes : description;
    final dueTime = task.dueTime.trim();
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
            const SizedBox(width: 12),
            Expanded(
              child: relatedSow != null
                  ? _InfoBox(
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
                    )
                  : const SizedBox.shrink(),
            ),
          ],
        ),
        const SizedBox(height: 12),
        _InfoBox(
          label: context.t('assignedToHeading'),
          child: Text(
            context.t('assignedToMe'),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        ),
        // Only shown once completed — a not-yet-done task has nothing to
        // report here, so there's no "No notes added" placeholder to show.
        if (task.completed && notes.isNotEmpty) ...[
          const SizedBox(height: 12),
          _InfoBox(
            label: context.t(
              completionNotes.isNotEmpty ? 'completionNotesLabel' : 'taskNotesLabel',
            ),
            child: Text(
              notes,
              style: const TextStyle(
                fontSize: 14,
                height: 1.4,
                color: AppColors.neutral700,
              ),
            ),
          ),
        ],
        const SizedBox(height: 16),
        if (!task.completed)
          ElevatedButton.icon(
            onPressed: onMarkDone,
            icon: Icon(
              task.isHealthAssessment
                  ? Icons.monitor_heart_rounded
                  : task.isHeatCheck
                      ? Icons.fact_check_rounded
                      : Icons.check_circle_rounded,
              size: 16,
            ),
            // A Health Assessment task is done by assessing; a Heat Check
            // task by recording the check.
            label: Text(context.t(task.isHealthAssessment
                ? 'doAssessmentButton'
                : task.isHeatCheck
                    ? 'recordHeatCheck'
                    : 'markDone')),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.emerald600,
              foregroundColor: AppColors.white,
              elevation: 0,
              minimumSize: const Size.fromHeight(48),
              textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
          )
        else if (onUndo != null)
          ElevatedButton.icon(
            onPressed: onUndo,
            icon: const Icon(Icons.replay_rounded, size: 16),
            label: Text(context.t('reopenTaskButton')),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.amber50,
              foregroundColor: AppColors.amber700,
              elevation: 0,
              minimumSize: const Size.fromHeight(48),
              textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
          ),
      ],
    );
  }
}

/// The Status box's value — Completed (green) / Overdue (red) / Upcoming
/// (blue), each with its own icon, replacing the old flat "Active"/
/// "Completed" binary. Mirrors Owner's event_detail_sheet.dart.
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

/// The Due / Status "grid-cols-2" boxes — Figma `Calendar.tsx` task-detail
/// modal (`bg-neutral-50 rounded-xl px-4 py-3`).
class _InfoBox extends StatelessWidget {
  const _InfoBox({required this.label, required this.child});

  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral500,
            ),
          ),
          const SizedBox(height: 2),
          child,
        ],
      ),
    );
  }
}


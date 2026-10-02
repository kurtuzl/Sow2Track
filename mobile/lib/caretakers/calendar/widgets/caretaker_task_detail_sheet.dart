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
/// completion path.
Future<void> openCaretakerTaskDetailSheet(
  BuildContext context, {
  required Task task,
  Sow? relatedSow,
  required VoidCallback onMarkDone,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('taskDetailsTitle'),
    child: _CaretakerTaskDetail(
      task: task,
      relatedSow: relatedSow,
      onMarkDone: onMarkDone,
    ),
  );
}

class _CaretakerTaskDetail extends StatelessWidget {
  const _CaretakerTaskDetail({
    required this.task,
    required this.relatedSow,
    required this.onMarkDone,
  });

  final Task task;
  final Sow? relatedSow;
  final VoidCallback onMarkDone;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final description = task.description.trim();
    final dueTime = task.dueTime.trim();
    // Shared with TaskController/MyTaskController's own isOverdue() (see
    // core/date_utils.dart) — not a separate calculation.
    final status = taskStatus(completed: task.completed, dueDate: task.dueDate);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          task.title,
          style: const TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w700,
            height: 1.3,
            color: AppColors.neutral900,
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _CategoryChip(
              label: context.t(cfg.labelKey),
              background: cfg.background,
              foreground: cfg.foreground,
              border: cfg.border,
            ),
            if (relatedSow != null) _SowChip(label: relatedSow!.tagId),
          ],
        ),
        const SizedBox(height: 16),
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
        const SizedBox(height: 12),
        _InfoBox(
          label: context.t('taskNotesLabel'),
          child: Text(
            description.isNotEmpty ? description : context.t('noNotesAdded'),
            style: TextStyle(
              fontSize: 14,
              height: 1.4,
              color: description.isNotEmpty ? AppColors.neutral700 : AppColors.neutral400,
              fontStyle: description.isNotEmpty ? FontStyle.normal : FontStyle.italic,
            ),
          ),
        ),
        const SizedBox(height: 16),
        ElevatedButton.icon(
          onPressed: onMarkDone,
          icon: const Icon(Icons.check_circle_rounded, size: 16),
          label: Text(context.t('markDone')),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.emerald600,
            foregroundColor: AppColors.white,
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

class _CategoryChip extends StatelessWidget {
  const _CategoryChip({
    required this.label,
    required this.background,
    required this.foreground,
    required this.border,
  });

  final String label;
  final Color background;
  final Color foreground;
  final Color border;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        label,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: foreground),
      ),
    );
  }
}

class _SowChip extends StatelessWidget {
  const _SowChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFFFDF2F8),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: const Color(0xFFF9A8D4)),
      ),
      child: Text(
        label,
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFEC4899)),
      ),
    );
  }
}

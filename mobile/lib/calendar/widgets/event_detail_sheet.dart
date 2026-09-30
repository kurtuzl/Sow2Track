import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';

/// "Task Details" sheet — Figma `Calendar.tsx` task-detail modal. Bold title,
/// category + sow chips, a Due/Status box row, an "Assigned To" box (only
/// when the task belongs to a Caretaker — never shown for the Owner's own
/// unassigned tasks, so the Owner is never confused into thinking a
/// caretaker-assigned task is their own), then a Notes section (the task's
/// own [Task.description] field, labelled "Notes" here — same backend field
/// the Tasks page shows, never a calendar-only copy), and finally
/// `[Edit] [Mark as Done]`. [onMarkDone] is omitted entirely (button hidden)
/// when the task is assigned to a Caretaker — Requirement: prevent the Owner
/// from thinking they personally need to complete it.
Future<void> openTaskDetailSheet(
  BuildContext context, {
  required Task task,
  Sow? relatedSow,
  String? assignedCaretakerName,
  required VoidCallback onEdit,
  VoidCallback? onMarkDone,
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
  });

  final Task task;
  final Sow? relatedSow;
  final String? assignedCaretakerName;
  final VoidCallback onEdit;
  final VoidCallback? onMarkDone;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final description = task.description.trim();
    final dueTime = task.dueTime.trim();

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
                          text: ' · $dueTime',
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
                child: Text(
                  task.completed ? context.t('filterCompleted') : context.t('taskStatusActive'),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: task.completed ? AppColors.emerald600 : AppColors.blue600,
                  ),
                ),
              ),
            ),
          ],
        ),
        if (assignedCaretakerName != null) ...[
          const SizedBox(height: 12),
          _InfoBox(
            label: context.t('assignedToHeading'),
            trailing: Text(
              context.t('caretakerRoleWord'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            child: Text(
              assignedCaretakerName!,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
          ),
        ],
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
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: onEdit,
                icon: const Icon(Icons.edit_outlined, size: 16),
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
                  icon: const Icon(Icons.check_circle_outline, size: 16),
                  label: Text(context.t('markDone')),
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
          ],
        ),
      ],
    );
  }
}

/// The Due / Status / Assigned To / Notes boxes — Figma `Calendar.tsx`
/// task-detail modal (`bg-neutral-50 rounded-xl px-4 py-3`). [trailing] adds
/// a second, smaller line under [child] (used for the "Caretaker" role word
/// under the Assigned To name).
class _InfoBox extends StatelessWidget {
  const _InfoBox({required this.label, required this.child, this.trailing});

  final String label;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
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
          if (trailing != null) ...[
            const SizedBox(height: 2),
            trailing!,
          ],
        ],
      ),
    );
  }
}

/// Task category chip — Figma `categoryUtils.ts` styling
/// (`text-xs px-2.5 py-1 rounded-full border font-semibold`).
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
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: foreground,
        ),
      ),
    );
  }
}

/// The pink "sow number" chip — Figma inline style `#fdf2f8 / #EC4899 / #f9a8d4`.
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
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: Color(0xFFEC4899),
        ),
      ),
    );
  }
}

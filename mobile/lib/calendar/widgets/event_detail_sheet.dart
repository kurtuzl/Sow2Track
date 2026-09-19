import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';

/// "Task Details" sheet — Figma `Calendar.tsx` task-detail modal. Bold title,
/// optional description, category + sow chips, a "Due" box, then
/// `[Edit] [Mark as Done]` side by side. Actions are wired by the caller.
Future<void> openTaskDetailSheet(
  BuildContext context, {
  required Task task,
  Sow? relatedSow,
  required VoidCallback onEdit,
  required VoidCallback onMarkDone,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('taskDetailsTitle'),
    child: _TaskDetail(
      task: task,
      relatedSow: relatedSow,
      onEdit: onEdit,
      onMarkDone: onMarkDone,
    ),
  );
}

class _TaskDetail extends StatelessWidget {
  const _TaskDetail({
    required this.task,
    required this.relatedSow,
    required this.onEdit,
    required this.onMarkDone,
  });

  final Task task;
  final Sow? relatedSow;
  final VoidCallback onEdit;
  final VoidCallback onMarkDone;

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
        if (description.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text(
            description,
            style: const TextStyle(
              fontSize: 14,
              height: 1.5,
              color: AppColors.neutral600,
            ),
          ),
        ],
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
        Container(
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                context.t('dueLabel'),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral500,
                ),
              ),
              const SizedBox(height: 2),
              Text.rich(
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
            ],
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
        ),
      ],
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

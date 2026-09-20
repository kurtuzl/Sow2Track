import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../core/task_categories.dart';
import '../../../i18n/t.dart';
import '../../../models/sow.dart';
import '../../../models/task.dart';

/// One task row on the Caretaker Tasks screen — visually matches the Owner
/// `TaskCard` (`tasks/widgets/task_card.dart`) exactly, minus every
/// Owner-only control (no Edit, no Delete, no "New Task"). The checkbox
/// still toggles complete/reopen; the caller (`CaretakerTasksScreen`) decides
/// whether that opens the completion-notes sheet or reopens directly,
/// exactly like Owner's screen decides complete-vs-reopen around its own
/// card. The assignee chip is a plain "Assigned" label — no caretaker/owner
/// name lookup, per the approved scope.
class CaretakerTaskCard extends StatelessWidget {
  const CaretakerTaskCard({
    super.key,
    required this.task,
    required this.sow,
    required this.overdue,
    required this.busy,
    required this.onToggle,
  });

  final Task task;
  final Sow? sow;
  final bool overdue;
  final bool busy;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final completed = task.completed;
    final showRed = !completed && overdue;

    final meta = StringBuffer()
      ..write(overdue ? context.t('overdueDash') : '')
      ..write(formatDate(task.dueDate));
    if (task.dueTime.isNotEmpty) {
      meta.write(context.t('atTime', {'time': task.dueTime}));
    }

    final card = Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        // Figma `bg-red-50/30` — a translucent tint, not a solid fill.
        color: showRed ? AppColors.red50.withValues(alpha: 0.3) : AppColors.white,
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
                Text(
                  task.title,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w500,
                    color: completed ? AppColors.neutral500 : AppColors.neutral900,
                    decoration: completed ? TextDecoration.lineThrough : null,
                  ),
                ),
                if (task.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    task.description.trim(),
                    style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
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
                    if (task.assignedTo != null)
                      _Chip(
                        label: context.t('assignedStatLabel'),
                        foreground: AppColors.blue700,
                        background: AppColors.blue50,
                        border: AppColors.blue200,
                      ),
                    Text(
                      meta.toString(),
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: overdue ? FontWeight.w500 : FontWeight.w400,
                        color: overdue ? AppColors.red600 : AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ],
            ),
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
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: foreground),
      ),
    );
  }
}

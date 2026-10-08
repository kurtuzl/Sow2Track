import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../core/task_categories.dart';
import '../../../i18n/t.dart';
import '../../../models/sow.dart';
import '../../../models/task.dart';

/// One task row on the Caretaker Tasks screen — visually matches the Owner
/// `TaskCard` (`tasks/widgets/task_card.dart`), minus the Owner-only "New
/// Task" control. The checkbox still toggles complete/reopen; the caller
/// (`CaretakerTasksScreen`) decides whether that opens the completion-notes
/// sheet or reopens directly, exactly like Owner's screen decides
/// complete-vs-reopen around its own card. The assignee chip reads "Assigned
/// by {Owner name}" (`Caretaker.ownerName`, resolved server-side by
/// `serializeCaretakerForSelf`) — but ONLY when the task was actually
/// assigned by the Owner (`task.createdBy` is not this caller's own uid); a
/// task the Caretaker created for themselves via `createMyTask` has
/// `createdBy == assignedTo`'s own uid, so the chip is correctly omitted
/// rather than falsely claiming the Owner assigned it. Edit/Delete icon
/// buttons appear ONLY for a task this Caretaker created (`onEdit`/`onDelete`
/// are non-null) — never for one merely assigned to them by the Owner, since
/// the backend rejects (404) an edit/delete of a non-self-created task.
class CaretakerTaskCard extends StatelessWidget {
  const CaretakerTaskCard({
    super.key,
    required this.task,
    required this.sow,
    required this.ownerName,
    required this.currentUid,
    required this.overdue,
    required this.busy,
    required this.onToggle,
    this.onEdit,
    this.onDelete,
  });

  final Task task;
  final Sow? sow;

  /// The farm owner's display name (`MyCaretakerController.record?.ownerName`),
  /// or null while not yet loaded.
  final String? ownerName;

  /// The signed-in Caretaker's own Firebase uid (`AuthController.user?.uid`)
  /// — used only to tell an Owner-assigned task apart from one the Caretaker
  /// created for themselves, never trusted for authorization (the backend
  /// already enforces that).
  final String? currentUid;
  final bool overdue;
  final bool busy;

  /// Null when this Caretaker is not allowed to toggle it right now — for a
  /// completed task, that means someone else (the Owner) completed it: only
  /// the actual completer may reopen it (backend-enforced; this is UI parity
  /// with that rule, not the only enforcement of it). Always non-null for a
  /// not-yet-completed task, since completing their own assigned task is
  /// always available to them.
  final VoidCallback? onToggle;

  /// Non-null only when the caller has already determined this Caretaker
  /// created this task (`task.createdBy == currentUid`) — see
  /// `CaretakerTasksScreen`.
  final VoidCallback? onEdit;
  final VoidCallback? onDelete;

  // Never infers the completer from `assignedTo` — `completedByName`/
  // `completedByRole` are resolved server-side from the task's actual
  // `completedBy` (or `ownerId` when null). When a name can't be resolved
  // (e.g. a deleted account), falls back to a truthful generic "Completed by
  // Owner/Caretaker" label rather than guessing a name.
  String _completionLine(BuildContext context) {
    if (task.completedByName != null) {
      return context.t('completedByNameOnDate', {
        'name': task.completedByName!,
        'date': task.completedAt != null ? formatDate(task.completedAt!) : '',
      });
    }
    if (task.completedByRole == 'owner') return context.t('completedByOwnerLabel');
    if (task.completedByRole == 'caretaker') return context.t('completedByCaretakerLabel');
    return '';
  }

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final completed = task.completed;
    final showRed = !completed && overdue;
    final completionLine = completed ? _completionLine(context) : '';
    final assignedByOwner = task.assignedTo != null && task.createdBy != currentUid;

    final meta = StringBuffer()
      ..write(overdue ? context.t('overdueDash') : '')
      ..write(formatDate(task.dueDate));
    if (task.dueTime.isNotEmpty) {
      meta.write(context.t('atTime', {'time': formatTimeString12h(task.dueTime)}));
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
              child: Opacity(
                opacity: onToggle == null ? 0.5 : 1,
                child: Icon(
                  completed ? Icons.check_circle : Icons.circle_outlined,
                  size: 24,
                  color: completed ? AppColors.emerald600 : AppColors.neutral300,
                ),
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
                    if (assignedByOwner)
                      _Chip(
                        label: ownerName != null
                            ? context.t('assignedByOwnerLabel', {'name': ownerName!})
                            : context.t('assignedStatLabel'),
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
                // Health Assessment task — same card, plus a subtle cue that
                // the circle opens the sow's assessment instead of ticking it.
                if (task.isHealthAssessment && !completed) ...[
                  const SizedBox(height: 8),
                  InkWell(
                    onTap: busy ? null : onToggle,
                    borderRadius: BorderRadius.circular(8),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.health_and_safety_rounded, size: 16, color: AppColors.emerald700),
                          const SizedBox(width: 4),
                          Text(
                            context.t('openAssessmentLabel'),
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppColors.emerald700,
                            ),
                          ),
                          const Icon(Icons.chevron_right_rounded, size: 16, color: AppColors.emerald700),
                        ],
                      ),
                    ),
                  ),
                ],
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
                            style: const TextStyle(fontSize: 13, color: AppColors.neutral700),
                          ),
                        ],
                      ),
                    ),
                  if (completionLine.isNotEmpty)
                    Text(
                      completionLine,
                      style: const TextStyle(fontSize: 11, color: AppColors.neutral400),
                    ),
                ],
              ],
            ),
          ),
          if (onEdit != null || onDelete != null) ...[
            const SizedBox(width: 4),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (onEdit != null && !completed) ...[
                  _IconButton(
                    icon: Icons.edit_rounded,
                    tooltip: context.t('editTaskTitle'),
                    tint: AppColors.emerald50,
                    onTap: busy ? null : onEdit,
                  ),
                  const SizedBox(width: 4),
                ],
                if (onDelete != null)
                  _IconButton(
                    icon: Icons.delete_rounded,
                    tooltip: context.t('deleteTaskTitle'),
                    tint: AppColors.red50,
                    onTap: busy ? null : onDelete,
                  ),
              ],
            ),
          ],
        ],
      ),
    );

    return Opacity(opacity: completed ? 0.6 : 1, child: card);
  }
}

/// `p-2 rounded-full` icon action — matches Owner's `TaskCard._IconButton`
/// exactly (duplicated per this project's per-widget convention).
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

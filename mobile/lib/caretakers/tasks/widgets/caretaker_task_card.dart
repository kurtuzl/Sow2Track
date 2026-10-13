import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../core/task_categories.dart';
import '../../../i18n/t.dart';
import '../../../models/sow.dart';
import '../../../models/task.dart';
import '../../../tasks/widgets/task_due_line.dart';
import '../../../tasks/widgets/vax_plan_task.dart';

/// One task row on the Caretaker Tasks screen — the same Figma card design
/// as the Owner `TaskCard` (`tasks/widgets/task_card.dart`): Overdue (red),
/// Due Today (amber), Completed (green), Pending/Upcoming (neutral). The checkbox still toggles complete/reopen; the caller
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
    final dueToday = !completed && !overdue && task.dueDate == todayString();
    final completionLine = completed ? _completionLine(context) : '';
    final assignedByOwner = task.assignedTo != null && task.createdBy != currentUid;

    // Subtle tints over white — the Figma `bg-*-50/30` card backgrounds.
    Color tint(Color c) => Color.alphaBlend(c.withValues(alpha: 0.3), AppColors.white);
    final (Color background, Color borderColor) = completed
        ? (tint(AppColors.emerald50), AppColors.emerald100)
        : showRed
            ? (tint(AppColors.red50), AppColors.red200)
            : dueToday
                ? (tint(AppColors.amber50), AppColors.amber200)
                // Upcoming: plain white, neutral gray border (same as Web).
                : (AppColors.white, AppColors.neutral200);

    final chips = <Widget>[
      // A task for a planned vaccine / medicine / practice.
      if (task.vaccinationRecord != null) VaxPlanTaskChip(plan: task.vaccinationRecord!),
      // Figma: no chip for the default General category.
      if (task.category != TaskCategory.general)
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
          icon: Icons.person_outline,
          foreground: AppColors.teal700,
          background: AppColors.teal50,
          border: AppColors.teal200,
        ),
    ];
    final hasActions = onEdit != null || onDelete != null;

    return Container(
      key: Key('caretakerTaskCard-${task.id}'),
      padding: EdgeInsets.fromLTRB(14, 14, hasActions ? 8 : 14, 14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor),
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
                // Hierarchy: title → description → due line → chips →
                // (completed) notes + completed-by → assessment cue.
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
                          color: completed ? AppColors.neutral500 : AppColors.neutral900,
                          decoration: completed ? TextDecoration.lineThrough : null,
                        ),
                      ),
                    ),
                    if (hasActions) ...[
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
                if (task.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    task.description.trim(),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 13, height: 1.35, color: AppColors.neutral600),
                  ),
                ],
                const SizedBox(height: 8),
                TaskDueLine(
                  task: task,
                  emphasized: showRed || dueToday,
                  color: showRed
                      ? AppColors.red600
                      : dueToday
                          ? AppColors.amber600
                          : AppColors.neutral500,
                ),
                if (chips.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Wrap(spacing: 6, runSpacing: 6, children: chips),
                ],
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
                          style: const TextStyle(fontSize: 13, color: AppColors.emerald800),
                        ),
                      ],
                    ),
                  ),
                if (completed && completionLine.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Row(
                      children: [
                        const Icon(Icons.person_outline, size: 12, color: AppColors.neutral500),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            completionLine,
                            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                          ),
                        ),
                      ],
                    ),
                  ),
                // Heat Check task — the circle opens her page to record it.
                if (task.isHeatCheck && !completed) ...[
                  const SizedBox(height: 8),
                  InkWell(
                    key: Key('caretakerDoHeatCheck-${task.id}'),
                    onTap: busy ? null : onToggle,
                    borderRadius: BorderRadius.circular(8),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.assignment_turned_in_outlined, size: 16, color: AppColors.emerald700),
                          const SizedBox(width: 4),
                          Text(
                            context.t('doHeatCheckButton'),
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppColors.emerald700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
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
              ],
            ),
          ),
        ],
      ),
    );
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
            padding: const EdgeInsets.all(6),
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
    this.icon,
  });

  final String label;
  final IconData? icon;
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
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: foreground),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(
              label,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: foreground),
            ),
          ),
        ],
      ),
    );
  }
}

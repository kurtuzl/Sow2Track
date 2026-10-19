import 'package:flutter/material.dart';

import '../../../shared/widgets/lucide_icons.dart';

import '../../../calendar/widgets/cal_detail.dart';
import '../../../calendar/widgets/event_detail_sheet.dart' show heatTaskRows, taskWhenAndStatus;
import '../../../core/heat_calendar.dart' show HeatWindowEntry;
import '../../../core/task_categories.dart';
import '../../../i18n/t.dart';
import '../../../models/sow.dart';
import '../../../models/task.dart';
import '../../../shared/widgets/app_bottom_sheet.dart';
import '../../../shared/widgets/health_icon.dart';

/// "Task" sheet for the Caretaker Calendar — the same layout as the Owner's
/// ([CalDetail]), minus Edit (Owner-only). The main action is wired by the
/// caller: Mark as Done (the completion-notes sheet), Do Assessment, or
/// Record heat check. [onUndo] replaces it once completed, only when the
/// caller passes one (when this caretaker completed it — backend
/// canReopenTask).
Future<void> openCaretakerTaskDetailSheet(
  BuildContext context, {
  required Task task,
  // A late heat check task whose window is still open (its last day).
  String? heatOpenUntil,
  // A Heat Check task drawn as its check's window.
  HeatWindowEntry? heat,
  Sow? relatedSow,
  required VoidCallback onMarkDone,
  VoidCallback? onUndo,
}) {
  return showAppBottomSheet<void>(
    context,
    title: relatedSow?.tagId ?? task.title,
    child: _CaretakerTaskDetail(
      task: task,
      heatOpenUntil: heatOpenUntil,
      heat: heat,
      relatedSow: relatedSow,
      onMarkDone: onMarkDone,
      onUndo: onUndo,
    ),
  );
}

class _CaretakerTaskDetail extends StatelessWidget {
  const _CaretakerTaskDetail({
    required this.task,
    this.heatOpenUntil,
    this.heat,
    required this.relatedSow,
    required this.onMarkDone,
    this.onUndo,
  });

  final Task task;
  final String? heatOpenUntil;
  final HeatWindowEntry? heat;
  final Sow? relatedSow;
  final VoidCallback onMarkDone;
  final VoidCallback? onUndo;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final completionNotes = (task.completionNotes ?? '').trim();
    final description = task.description.trim();
    final ws = taskWhenAndStatus(context, task, heatOpenUntil, heat: heat);
    final sow = relatedSow;

    return CalDetail(
      icon: cfg.glyph,
      foreground: cfg.foreground,
      background: cfg.background,
      what: sow != null ? '${context.t(cfg.labelKey)} · ${task.title}' : context.t(cfg.labelKey),
      when: ws.when,
      status: ws.status,
      rows: [
        if (sow != null) CalRow.text(label: context.t('relatedSow'), value: '${sow.tagId} · ${sow.breed}'),
        ...heatTaskRows(context, task, heat),
        CalRow.text(label: context.t('assignedToHeading'), value: context.t('assignedToMe')),
        if (description.isNotEmpty)
          CalRow(label: context.t('descriptionLabel'), child: CalValue(description, bold: false)),
        // Only once completed — a task not done yet has nothing to report.
        if (task.completed && completionNotes.isNotEmpty)
          CalRow(label: context.t('completionNotesLabel'), child: CalValue(completionNotes, bold: false)),
      ],
      actions: [
        if (!task.completed)
          ElevatedButton.icon(
            onPressed: onMarkDone,
            icon: LucideIcon(
              task.isHealthAssessment
                  ? healthGlyph
                  : task.isHeatCheck
                      ? Lucide.clipboardCheck
                      : Lucide.circleCheck,
              size: 16,
            ),
            // A Health Assessment task is done by assessing; a Heat Check
            // task by recording the check.
            label: Text(context.t(task.isHealthAssessment
                ? 'doAssessmentButton'
                : task.isHeatCheck
                    ? 'recordHeatCheck'
                    : 'markDone')),
            style: calPrimaryStyle(),
          )
        else if (onUndo != null)
          ElevatedButton.icon(
            onPressed: onUndo,
            icon: const LucideIcon(Lucide.rotateCcw, size: 16),
            label: Text(context.t('reopenTaskButton')),
            style: calUndoStyle(),
          ),
      ],
    );
  }
}

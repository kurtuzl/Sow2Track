import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/assessment_history.dart';
import '../../models/health_assessment.dart';
import '../../models/task.dart';

/// Who is reading the Condition History — the Owner sees who a task was
/// assigned TO and when it was created; the Caretaker sees who assigned it
/// and when.
enum HistoryViewer { owner, caretaker }

String _when(DateTime? at) =>
    at == null ? '—' : DateFormat('MM/dd/yyyy · h:mm a').format(at.toLocal());

/// "Undone" chip next to an undone assessment's risk badge in History.
class HistoryUndoneChip extends StatelessWidget {
  const HistoryUndoneChip({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Text(
        context.t('historyUndoneBadge'),
        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.amber700),
      ),
    );
  }
}

/// Inside an expanded Condition History card (existing History UI, both
/// roles): whether the assessment was undone (it stays listed — history is
/// never erased), the Task it was performed for (task created vs. actually
/// completed — two separate timestamps), and its audit trail.
class AssessmentAuditInfo extends StatelessWidget {
  const AssessmentAuditInfo({super.key, required this.entry, required this.viewer});

  final AssessmentHistoryEntry entry;
  final HistoryViewer viewer;

  @override
  Widget build(BuildContext context) {
    final task = entry.task;
    final children = <Widget>[
      if (entry.undone)
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: AppColors.amber50,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: AppColors.amber200),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.replay_rounded, size: 16, color: AppColors.amber700),
              const SizedBox(width: 6),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('historyUndoneBy', {
                        'name': entry.undoneByName ?? '—',
                        'when': _when(entry.undoneAt),
                      }),
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.amber900),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      context.t('historyUndoneNote'),
                      style: const TextStyle(fontSize: 12, color: AppColors.amber700),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      if (task != null)
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: AppColors.emerald100),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Icon(Icons.assignment_turned_in_rounded, size: 16, color: AppColors.emerald700),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      '${context.t('historyTaskLabel')}: ${task.title}',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.emerald700),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              if (viewer == HistoryViewer.caretaker) ...[
                _Row(label: context.t('historyAssignedBy'), value: task.createdByName.isEmpty ? '—' : task.createdByName),
                _Row(label: context.t('historyAssigned'), value: _when(task.createdAt)),
              ] else ...[
                _Row(label: context.t('historyAssignedTo'), value: task.assignedToName.isEmpty ? '—' : task.assignedToName),
                _Row(label: context.t('historyTaskCreated'), value: _when(task.createdAt)),
              ],
              _Row(label: context.t('historyCompletedBy'), value: entry.completedByName.isEmpty ? '—' : entry.completedByName),
              _Row(label: context.t('historyCompleted'), value: _when(entry.completedAt)),
            ],
          ),
        ),
      if (entry.activities.isNotEmpty)
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              context.t('historyTrailTitle'),
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral700),
            ),
            const SizedBox(height: 4),
            for (final a in entry.activities)
              Padding(
                padding: const EdgeInsets.only(bottom: 3),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 6,
                      height: 6,
                      margin: const EdgeInsets.only(top: 5, right: 8),
                      decoration: BoxDecoration(
                        color: switch (a.action) {
                          'undone' => AppColors.amber500,
                          'updated' || 'action_updated' => AppColors.blue500,
                          _ => AppColors.emerald500,
                        },
                        shape: BoxShape.circle,
                      ),
                    ),
                    Expanded(
                      child: Text(
                        '${context.t(switch (a.action) {
                          'undone' => 'trailUndone',
                          'updated' => 'trailUpdated',
                          'action_updated' => 'trailActionUpdated',
                          _ => 'trailCompleted',
                        })} · ${a.actorName.isEmpty ? '—' : a.actorName} · ${_when(a.at)}',
                        style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
    ];
    if (children.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i != 0) const SizedBox(height: 8),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 2),
      child: Row(
        children: [
          Expanded(child: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.neutral600))),
          Text(value, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral800)),
        ],
      ),
    );
  }
}

/// Compact "this assessment belongs to a Task" strip — shown at the top of
/// the Health Assessment sheet (what the Owner asked for, still pending) and
/// of View Assessment (who completed it, when). Deliberately small: the
/// assessment itself stays the main content.
class AssessmentTaskContext extends StatelessWidget {
  /// The task being completed by the assessment the caretaker is filling in.
  const AssessmentTaskContext.pending({
    super.key,
    required Task this.task,
    this.assignedByName,
    this.previousAssessmentAt,
  })  : entry = null,
        viewer = HistoryViewer.caretaker;

  /// A submitted assessment's task, read from its History entry.
  const AssessmentTaskContext.completed({super.key, required AssessmentHistoryEntry this.entry, required this.viewer})
      : task = null,
        assignedByName = null,
        previousAssessmentAt = null;

  final Task? task;

  /// Who assigned [task] (the farm owner) — shown when known.
  final String? assignedByName;

  /// When the sow's latest current (not undone) assessment was submitted —
  /// shown as reference only, so it's clear this task asks for a NEW one.
  final DateTime? previousAssessmentAt;
  final AssessmentHistoryEntry? entry;
  final HistoryViewer viewer;

  @override
  Widget build(BuildContext context) {
    final String title;
    final List<(String, String)> rows;
    final pending = task;
    final done = entry;
    if (pending != null) {
      title = pending.title;
      rows = [
        (
          context.t('dueLabel'),
          [formatDate(pending.dueDate), if (pending.dueTime.isNotEmpty) formatTimeString12h(pending.dueTime)].join(' · '),
        ),
        if ((assignedByName ?? '').isNotEmpty) (context.t('historyAssignedBy'), assignedByName!),
        (context.t('taskContextStatus'), context.t(pending.completed ? 'taskStatusCompleted' : 'taskStatusPending')),
        if (previousAssessmentAt != null)
          (context.t('taskPreviousAssessment'), formatRecentDateTime(context, previousAssessmentAt!)),
      ];
    } else {
      final t = done!.task!;
      rows = [
        if (viewer == HistoryViewer.owner) ...[
          (context.t('historyAssignedTo'), t.assignedToName.isEmpty ? '—' : t.assignedToName),
          (context.t('historyTaskCreated'), _when(t.createdAt)),
        ] else
          (context.t('historyAssignedBy'), t.createdByName.isEmpty ? '—' : t.createdByName),
        (context.t('historyCompletedBy'), done.completedByName.isEmpty ? '—' : done.completedByName),
        (context.t('historyCompleted'), _when(done.completedAt)),
      ];
      title = t.title;
    }

    return Container(
      key: const Key('assessmentTaskContext'),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.emerald100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.assignment_turned_in_rounded, size: 16, color: AppColors.emerald700),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  '${context.t('historyTaskLabel')}: $title',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.emerald700),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          for (final (label, value) in rows) _Row(label: label, value: value),
          if (pending != null && !pending.completed) ...[
            const SizedBox(height: 6),
            Text(
              context.t('taskNewAssessmentRequired'),
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.emerald700),
            ),
          ],
        ],
      ),
    );
  }
}

/// "Today · 8:00 AM", or "10/07/2026 · 8:00 AM" for an earlier day.
String formatRecentDateTime(BuildContext context, DateTime at) {
  final local = at.toLocal();
  final now = DateTime.now();
  final sameDay = local.year == now.year && local.month == now.month && local.day == now.day;
  final time = DateFormat('h:mm a').format(local);
  return sameDay ? '${context.t('today')} · $time' : '${DateFormat('MM/dd/yyyy').format(local)} · $time';
}

/// View Assessment's task strip: loads the assessment's History entry (the
/// same endpoint Condition History uses — no new API) and shows
/// [AssessmentTaskContext] once it's there. Renders nothing for an
/// assessment that wasn't submitted for a task.
class AssessmentTaskContextLoader extends StatefulWidget {
  const AssessmentTaskContextLoader({
    super.key,
    required this.assessment,
    required this.viewer,
    required this.loadHistory,
  });

  final HealthAssessment assessment;
  final HistoryViewer viewer;
  final Future<List<AssessmentHistoryEntry>> Function(String breedingId) loadHistory;

  @override
  State<AssessmentTaskContextLoader> createState() => _AssessmentTaskContextLoaderState();
}

class _AssessmentTaskContextLoaderState extends State<AssessmentTaskContextLoader> {
  AssessmentHistoryEntry? _entry;

  @override
  void initState() {
    super.initState();
    if (widget.assessment.taskId != null) _load();
  }

  Future<void> _load() async {
    try {
      final history = await widget.loadHistory(widget.assessment.breedingId);
      final match = history.where((e) => e.assessment.id == widget.assessment.id && e.task != null);
      if (mounted && match.isNotEmpty) setState(() => _entry = match.first);
    } catch (_) {
      // The task strip is context only — the assessment itself still shows.
    }
  }

  @override
  Widget build(BuildContext context) {
    final entry = _entry;
    if (entry == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: AssessmentTaskContext.completed(entry: entry, viewer: widget.viewer),
    );
  }
}

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../calendar_event.dart';

/// Event detail — opened when a Calendar event card is tapped. Task events offer
/// "Mark as Done" + "Edit"; farrowing events show the gestation snapshot and
/// offer "Record Farrowing" + "Edit" + "Delete". All actions run against the
/// same backend the Tasks / Home screens use — the callbacks are wired by the
/// caller.
Future<void> openEventDetailSheet(
  BuildContext context, {
  required CalEvent event,
  Breeding? breeding,
  Task? task,
  Sow? relatedSow,
  int gestationDay = 0,
  int gestationTotal = 114,
  int gestationPercent = 0,
  VoidCallback? onMarkDone,
  VoidCallback? onEditTask,
  VoidCallback? onFarrow,
  VoidCallback? onEditBreeding,
  VoidCallback? onDeleteBreeding,
}) {
  return showAppBottomSheet<void>(
    context,
    title: event.title,
    child: _EventDetail(
      event: event,
      breeding: breeding,
      task: task,
      relatedSow: relatedSow,
      gestationDay: gestationDay,
      gestationTotal: gestationTotal,
      gestationPercent: gestationPercent,
      onMarkDone: onMarkDone,
      onEditTask: onEditTask,
      onFarrow: onFarrow,
      onEditBreeding: onEditBreeding,
      onDeleteBreeding: onDeleteBreeding,
    ),
  );
}

class _EventDetail extends StatelessWidget {
  const _EventDetail({
    required this.event,
    required this.breeding,
    required this.task,
    required this.relatedSow,
    required this.gestationDay,
    required this.gestationTotal,
    required this.gestationPercent,
    required this.onMarkDone,
    required this.onEditTask,
    required this.onFarrow,
    required this.onEditBreeding,
    required this.onDeleteBreeding,
  });

  final CalEvent event;
  final Breeding? breeding;
  final Task? task;
  final Sow? relatedSow;
  final int gestationDay;
  final int gestationTotal;
  final int gestationPercent;
  final VoidCallback? onMarkDone;
  final VoidCallback? onEditTask;
  final VoidCallback? onFarrow;
  final VoidCallback? onEditBreeding;
  final VoidCallback? onDeleteBreeding;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(event.category);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(
              width: 40,
              height: 40,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: cfg.background,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(cfg.icon, size: 20, color: cfg.foreground),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                cfg.label,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                  color: cfg.foreground,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (event.type == CalEventType.farrowing && breeding != null) ...[
          ..._farrowing(breeding!),
          ..._farrowingActions(),
        ] else if (event.type == CalEventType.task && task != null) ...[
          ..._task(task!),
          ..._taskActions(),
        ] else
          const Text(
            'Details are no longer available for this event.',
            style: TextStyle(color: AppColors.neutral500),
          ),
      ],
    );
  }

  List<Widget> _taskActions() {
    if (onMarkDone == null && onEditTask == null) return const [];
    return [
      const SizedBox(height: 20),
      if (onMarkDone != null)
        PrimaryButton(label: 'Mark as Done', onPressed: onMarkDone),
      if (onMarkDone != null && onEditTask != null) const SizedBox(height: 8),
      if (onEditTask != null)
        _OutlineAction(
          icon: Icons.edit_outlined,
          label: 'Edit',
          onPressed: onEditTask!,
        ),
    ];
  }

  List<Widget> _farrowingActions() {
    if (onFarrow == null && onEditBreeding == null && onDeleteBreeding == null) {
      return const [];
    }
    final hasSecondary = onEditBreeding != null || onDeleteBreeding != null;
    return [
      const SizedBox(height: 20),
      if (onFarrow != null)
        PrimaryButton(label: 'Record Farrowing', onPressed: onFarrow),
      if (onFarrow != null && hasSecondary) const SizedBox(height: 8),
      if (hasSecondary)
        Row(
          children: [
            if (onEditBreeding != null)
              Expanded(
                child: _OutlineAction(
                  icon: Icons.edit_outlined,
                  label: 'Edit',
                  onPressed: onEditBreeding!,
                ),
              ),
            if (onEditBreeding != null && onDeleteBreeding != null)
              const SizedBox(width: 12),
            if (onDeleteBreeding != null)
              Expanded(
                child: _OutlineAction(
                  icon: Icons.delete_outline,
                  label: 'Delete',
                  onPressed: onDeleteBreeding!,
                  danger: true,
                ),
              ),
          ],
        ),
    ];
  }

  List<Widget> _farrowing(Breeding b) => [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: AppColors.emerald100,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.savings_outlined,
                    color: AppColors.emerald600),
              ),
              const SizedBox(width: 12),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    b.sowNumber,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    b.breed.isEmpty ? '—' : b.breed,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral600,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _InfoTile(
                label: 'Expected Date',
                value: formatDate(b.expectedFarrowingDate),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _InfoTile(
                label: 'Gestation Day',
                value: 'Day $gestationDay of $gestationTotal',
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Gestation Progress',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ),
                  Text(
                    '$gestationPercent%',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.emerald600,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: (gestationPercent / 100).clamp(0, 1).toDouble(),
                  minHeight: 8,
                  backgroundColor: AppColors.neutral200,
                  valueColor: const AlwaysStoppedAnimation<Color>(
                    AppColors.emerald500,
                  ),
                ),
              ),
            ],
          ),
        ),
      ];

  List<Widget> _task(Task t) {
    final cfg = categoryConfig(t.category);
    return [
      Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: cfg.background,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              t.title,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: AppColors.neutral900,
              ),
            ),
            if (t.description.trim().isNotEmpty) ...[
              const SizedBox(height: 4),
              Text(
                t.description.trim(),
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.neutral600,
                ),
              ),
            ],
          ],
        ),
      ),
      const SizedBox(height: 12),
      Row(
        children: [
          Expanded(
            child: _InfoTile(label: 'Due Date', value: formatDate(t.dueDate)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: _InfoTile(label: 'Category', value: cfg.label),
          ),
        ],
      ),
      const SizedBox(height: 12),
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: _InfoTile(
              label: 'Time',
              value: t.dueTime.isEmpty ? '—' : t.dueTime,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: _InfoTile(
              label: 'Related Sow',
              value: relatedSow == null
                  ? '—'
                  : '${relatedSow!.tagId} · ${relatedSow!.breed.isEmpty ? '—' : relatedSow!.breed}',
            ),
          ),
        ],
      ),
    ];
  }
}

class _OutlineAction extends StatelessWidget {
  const _OutlineAction({
    required this.icon,
    required this.label,
    required this.onPressed,
    this.danger = false,
  });

  final IconData icon;
  final String label;
  final VoidCallback onPressed;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: onPressed,
      icon: Icon(icon, size: 18),
      label: Text(label),
      style: OutlinedButton.styleFrom(
        foregroundColor: danger ? AppColors.red600 : AppColors.neutral700,
        side: BorderSide(
          color: danger ? AppColors.red200 : AppColors.neutral300,
        ),
        minimumSize: const Size.fromHeight(48),
      ),
    );
  }
}

class _InfoTile extends StatelessWidget {
  const _InfoTile({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        ],
      ),
    );
  }
}

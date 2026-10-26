import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../models/health_assessment.dart';
import '../../../models/task.dart';
import '../../../state/my_sow_condition_controller.dart';
import '../../../sow_condition/widgets/health_card_parts.dart';
import '../../../shared/widgets/task_banner.dart';
import '../../../shared/widgets/lucide_icons.dart';

/// Caretaker's own sow card on the Sow Condition screen — visually matches
/// Owner's `ConditionSowCard` (`sow_condition/widgets/condition_sow_card.dart`)
/// exactly: sow info + gestation progress, an optional risk-indicators strip,
/// and the same View Assessment / History / Start Assessment · Reassess
/// actions (Figma's Caretaker branch shows the identical action set — no
/// Owner-only controls to remove here). Duplicated rather than importing
/// Owner's card so it can take a [MyConditionRow] instead of Owner's
/// `ConditionRow`, keeping the Caretaker's own separate state stack.
class CaretakerConditionSowCard extends StatelessWidget {
  const CaretakerConditionSowCard({
    super.key,
    required this.row,
    required this.gestationDay,
    required this.progressPercent,
    required this.onView,
    required this.onHistory,
    required this.onAssess,
    this.pendingTask,
    this.onOpenTask,
    this.forTask = false,
  });

  /// The caretaker's pending Health Assessment task for this sow — shown as a
  /// compact green indicator just above the assessment actions; tapping it
  /// ([onOpenTask]) opens the assessment that completes it.
  final Task? pendingTask;

  /// A Health check task brought them here — the main button says what to
  /// do ("Do health check") instead of "Reassess".
  final bool forTask;
  final VoidCallback? onOpenTask;

  final MyConditionRow row;
  final int gestationDay;
  final int progressPercent;
  final ValueChanged<HealthAssessment> onView;
  final VoidCallback onHistory;
  final VoidCallback onAssess;

  @override
  Widget build(BuildContext context) {
    final b = row.breeding;
    final latest = row.latest;
    final breed = row.sow?.breed ?? b?.breed ?? '';
    final lactation = row.lactation;
    final stage = lactation != null ? 'lactating' : row.assessStage;
    final needsRebreeding =
        b != null && !b.completed && b.pregnancyStatus == Breeding.statusUnsuccessful;

    // Same look as Web: name with breed · stage, one status badge, a coloured
    // box only when there's a problem, the progress bar when there is one,
    // a 3-column panel, then Reassess with View / History beside it.
    return HealthCardFrame(
      latest: latest,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            HealthCardHeader(
              sowId: row.sowId,
              sowNumber: row.sowNumber,
              breed: breed,
              stage: stage,
              day: gestationDay,
              needsRebreeding: needsRebreeding,
              latest: latest,
            ),
            if (latest != null && latest.riskLevel != HealthAssessment.riskLow) ...[
              const SizedBox(height: 12),
              HealthProblemBox(sowId: row.sowId, sowNumber: row.sowNumber, latest: latest),
            ],
            if (HealthCardProgress.shows(row.assessStage, b, lactation)) ...[
              const SizedBox(height: 14),
              HealthCardProgress(
                sowId: row.sowId,
                assessStage: row.assessStage,
                breeding: b,
                lactation: lactation,
                gestationDay: gestationDay,
                progressPercent: progressPercent,
              ),
            ],
            const SizedBox(height: 14),
            HealthStatsPanel(
              sowId: row.sowId,
              latest: latest,
              assessedToday: row.assessedToday,
              cycleChecks: row.cycleChecks,
            ),
            if (pendingTask != null) ...[
              const SizedBox(height: 12),
              _TaskIndicator(task: pendingTask!, onTap: onOpenTask),
            ],
            const SizedBox(height: 12),
            HealthCardFooter(
              icon: latest != null && !forTask ? Lucide.refreshCw : Lucide.clipboardCheck,
              label: forTask
                  ? context.t('doAssessmentButton')
                  : latest != null
                      ? context.t('reassess')
                      : context.t('startAssessment'),
              onAssess: onAssess,
              onView: latest == null ? null : () => onView(latest),
              onHistory: latest == null ? null : onHistory,
            ),
          ],
        ),
      ),
    );
  }
}

/// Compact "this sow has an assigned Health Assessment task" indicator on the
/// card: title, due date/time and a Pending chip, in the app's green task
/// style. Tapping opens the assessment that completes the task.
class _TaskIndicator extends StatelessWidget {
  const _TaskIndicator({required this.task, this.onTap});

  final Task task;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final when = [
      formatDate(task.dueDate),
      if (task.dueTime.isNotEmpty) formatTimeString12h(task.dueTime),
    ].join(' · ');
    return Material(
      color: AppColors.emerald50,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: const BorderSide(color: AppColors.emerald200),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('healthTaskIndicator-${task.id}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          child: Row(
            children: [
              const LucideIcon(Lucide.clipboardList, size: 18, color: AppColors.emerald700),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('healthAssessmentTaskIndicator'),
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.emerald700),
                    ),
                    Text(
                      context.t('taskDueValue', {'when': when}),
                      style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.emerald200),
                ),
                child: Text(
                  context.t('taskStatusPending'),
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.emerald700),
                ),
              ),
              if (onTap != null) ...[
                const SizedBox(width: 4),
                const LucideIcon(Lucide.chevronRight, size: 18, color: AppColors.emerald700),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class HealthTaskStrip extends StatelessWidget {
  const HealthTaskStrip({
    super.key,
    required this.task,
    this.onTap,
    this.onViewAll,
    this.viewAllKey,
  });

  final Task task;
  final VoidCallback? onTap;
  final VoidCallback? onViewAll;
  final Key? viewAllKey;

  @override
  Widget build(BuildContext context) {
    final when = [
      formatDate(task.dueDate),
      if (task.dueTime.isNotEmpty) formatTimeString12h(task.dueTime),
    ].join(' · ');
    // The same banner as a heat check task's.
    return KeyedSubtree(
      key: Key('healthTaskStrip-${task.id}'),
      child: TaskBanner(
        title: task.title,
        when: when,
        hint: context.t('healthTaskBannerHint'),
        onTap: onTap,
        onViewAll: onViewAll,
        viewAllKey: viewAllKey,
      ),
    );
  }
}

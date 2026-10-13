import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/assessment.dart';
import '../../../core/date_utils.dart';
import '../../../core/gestation.dart';
import '../../../sow_condition/assessment_display.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../models/health_assessment.dart';
import '../../../models/task.dart';
import '../../../state/my_sow_condition_controller.dart';
import '../../../sow_condition/widgets/health_stage_filter.dart';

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
  });

  /// The caretaker's pending Health Assessment task for this sow — shown as a
  /// compact green indicator just above the assessment actions; tapping it
  /// ([onOpenTask]) opens the assessment that completes it.
  final Task? pendingTask;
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
    final cfg = latest == null ? null : riskStyle(latest.riskLevel);
    final breed = row.sow?.breed ?? b?.breed ?? '';
    final lactation = row.lactation;

    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: cfg?.border ?? AppColors.neutral100),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            row.sowNumber,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${breed.isEmpty ? '—' : breed} · '
                            '${switch (lactation != null ? 'lactating' : row.assessStage) {
                              'lactating' => context.t('lactatingSectionTitle'),
                              'gestation' => context.t('gestationDayInline', {'day': gestationDay}),
                              'bred' => context.t('stageBredDay', {'day': gestationDay}),
                              _ when row.breeding != null &&
                                      !row.breeding!.completed &&
                                      row.breeding!.pregnancyStatus == Breeding.statusUnsuccessful =>
                                context.t('stageNeedsRebreeding'),
                              _ => context.t('stageOpen'),
                            }}',
                            key: Key('healthStageLine-${row.sowId}'),
                            style: const TextStyle(
                              fontSize: 14,
                              color: AppColors.neutral500,
                            ),
                          ),
                          if (lactation != null || (row.assessStage == 'gestation' && b != null)) ...[
                          const SizedBox(height: 2),
                          Text(
                            lactation != null
                                ? context.t('weaningOnLabel', {'date': formatDate(lactation.weaningDate)})
                                : context.t('expectedFarrowingInline',
                                    {'date': formatDate(b!.expectedFarrowingDate)}),
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.neutral400,
                            ),
                          ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    _StatusPill(cfg: cfg),
                  ],
                ),
                const SizedBox(height: 12),
                if (lactation != null && b != null)
                  LactationProgress(key: ValueKey('lactation-${b.id}'), lactation: lactation)
                else if (row.assessStage == 'gestation' && b != null) ...[
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        context.t('gestationProgress'),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ),
                    Text(
                      '$progressPercent%',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.emerald600,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: (progressPercent / 100).clamp(0, 1).toDouble(),
                    minHeight: 8,
                    backgroundColor: AppColors.neutral100,
                    valueColor: const AlwaysStoppedAnimation<Color>(
                        AppColors.emerald500),
                  ),
                ),
                const SizedBox(height: 4),
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    Text(
                      context.t('dayOfTotalDays',
                          {'day': cappedGestationDay(gestationDay, b.gestationDays), 'total': b.gestationDays}),
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral400,
                      ),
                    ),
                    Container(
                      padding:
                          const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppColors.emerald50,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        context.t('weekOfTotalWeeks', {
                          'week': gestationWeek(cappedGestationDay(gestationDay, b.gestationDays)),
                          'total': totalGestationWeeks(b.gestationDays),
                        }),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: AppColors.emerald700,
                        ),
                      ),
                    ),
                  ],
                ),
                ],
                if (latest != null) ...[
                  const SizedBox(height: 8),
                  Text.rich(
                    TextSpan(
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                      children: [
                        TextSpan(
                          text: context.t('lastAssessed', {
                            'date': formatDate(latest.assessmentDate),
                          }),
                        ),
                        if (row.assessedToday)
                          TextSpan(
                            text: '   ✓ ${context.t('doneToday')}',
                            style: const TextStyle(
                              fontWeight: FontWeight.w500,
                              color: AppColors.emerald600,
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
                // Monitor / Needs Attention with no follow-up yet.
                if (latest != null && latest.riskLevel != HealthAssessment.riskLow && latest.actionTaken.isEmpty) ...[
                  const SizedBox(height: 8),
                  Container(
                    key: Key('sowNoAction-${row.sowId}'),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppColors.amber50,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 6,
                          height: 6,
                          decoration: const BoxDecoration(color: Color(0xFFF59E0B), shape: BoxShape.circle),
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            context.t('noActionRecordedYet'),
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.amber900),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (latest != null && latest.riskIndicators.isNotEmpty && cfg != null)
            Container(
              width: double.infinity,
              decoration: BoxDecoration(
                color: cfg.bg,
                border: Border(top: BorderSide(color: cfg.border)),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(cfg.icon, size: 16, color: cfg.text),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      assessmentSigns(context, latest).map((sign) => signText(context, sign)).join(' · '),
                      style: TextStyle(
                        fontSize: 12,
                        height: 1.4,
                        color: cfg.text,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          Container(
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: AppColors.neutral100)),
            ),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (pendingTask != null) ...[
                  _TaskIndicator(task: pendingTask!, onTap: onOpenTask),
                  const SizedBox(height: 8),
                ],
                Row(
                  children: [
                    Expanded(
                      child: _SecondaryButton(
                        icon: Icons.visibility_rounded,
                        label: context.t('viewAssessment'),
                        enabled: latest != null,
                        onTap: latest == null ? null : () => onView(latest),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _SecondaryButton(
                        icon: Icons.history,
                        label: context.t('history'),
                        enabled: latest != null,
                        onTap: latest == null ? null : onHistory,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                _PrimaryButton(
                  icon: latest != null
                      ? Icons.refresh
                      : Icons.assignment_turned_in_rounded,
                  label: latest != null
                      ? context.t('reassess')
                      : context.t('startAssessment'),
                  onTap: onAssess,
                ),
              ],
            ),
          ),
        ],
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
              const Icon(Icons.assignment_rounded, size: 18, color: AppColors.emerald700),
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
                const Icon(Icons.chevron_right_rounded, size: 18, color: AppColors.emerald700),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.cfg});

  final RiskStyle? cfg;

  @override
  Widget build(BuildContext context) {
    final label =
        cfg != null ? context.t(cfg!.shortLabelKey) : context.t('notAssessed');
    final bg = cfg?.bg ?? AppColors.neutral100;
    final border = cfg?.border ?? AppColors.neutral200;
    final dot = cfg?.dot ?? AppColors.neutral400;
    final text = cfg?.text ?? AppColors.neutral500;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: text,
            ),
          ),
        ],
      ),
    );
  }
}

class _SecondaryButton extends StatelessWidget {
  const _SecondaryButton({
    required this.icon,
    required this.label,
    required this.onTap,
    this.enabled = true,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final color = enabled ? AppColors.neutral700 : AppColors.neutral300;
    return Material(
      color: enabled ? AppColors.neutral100 : AppColors.neutral50,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: enabled ? onTap : null,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 14, color: color),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PrimaryButton extends StatelessWidget {
  const _PrimaryButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.emerald600,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 16, color: AppColors.white),
              const SizedBox(width: 8),
              Text(
                label,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: AppColors.white,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Green Health Assessment task strip: title, due date/time and "Submitting
/// this assessment completes the task." — the banner above a Health page
/// opened from a task (Tasks / Notifications).
class HealthTaskStrip extends StatelessWidget {
  const HealthTaskStrip({super.key, required this.task, this.onTap});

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
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: AppColors.emerald100),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('healthTaskStrip-${task.id}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.assignment_turned_in_rounded, size: 18, color: AppColors.emerald700),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('healthTaskBannerTitle', {'title': task.title}),
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.emerald700),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      context.t('healthTaskBannerDue', {'when': when}),
                      style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      context.t('healthTaskBannerHint'),
                      style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
                    ),
                  ],
                ),
              ),
              if (onTap != null)
                const Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.emerald700),
            ],
          ),
        ),
      ),
    );
  }
}

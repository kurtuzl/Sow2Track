import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/date_utils.dart';
import '../../core/gestation.dart';
import '../assessment_display.dart';
import '../../i18n/t.dart';
import 'health_stage_filter.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../state/health_assessment_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

/// One sow card on the Sow Condition screen — Figma Make `SowCondition.tsx`.
/// Sow info + gestation progress, an optional risk-indicators strip, and the
/// action buttons (View Assessment / History / Start Assessment · Reassess).
class ConditionSowCard extends StatelessWidget {
  const ConditionSowCard({
    super.key,
    required this.row,
    required this.gestationDay,
    required this.progressPercent,
    required this.onView,
    required this.onHistory,
    required this.onAssess,
    this.nextCheck,
    this.onPlanCheck,
    this.forTask = false,
  });

  /// Her open Health Assessment task (mine or her caretaker's) as
  /// "Oct 23 · Kurtaker" — assessing here completes it. Null: not planned.
  final ({String text, bool late})? nextCheck;

  /// "Plan check" (none yet) / "Change" — when, and who checks her.
  final VoidCallback? onPlanCheck;

  /// A Health check task brought you here — the main button says what to do
  /// ("Do health check") instead of "Reassess". Same as the caretaker's.
  final bool forTask;

  final ConditionRow row;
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
                          const SizedBox(height: 2),
                          // Always this row (kept empty when nothing applies).
                          Text(
                            lactation != null
                                ? context.t('weaningOnLabel', {'date': formatDate(lactation.weaningDate)})
                                : row.assessStage == 'gestation' && b != null
                                ? context.t('dueOnShort', {'date': formatDate(b.expectedFarrowingDate)})
                                : row.assessStage == 'bred'
                                ? context.t('groupWaitingCheck')
                                : ' ',
                            key: Key('healthSubLine-${row.sowId}'),
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.neutral400,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    _StatusPill(cfg: cfg),
                  ],
                ),
                const SizedBox(height: 12),
                SizedBox(
                  height: 16,
                  child: lactation != null && b != null
                      ? LactationProgress(key: ValueKey('lactation-${b.id}'), lactation: lactation)
                      : row.assessStage == 'gestation' && b != null
                      ? Row(
                          children: [
                            Expanded(
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(999),
                                child: LinearProgressIndicator(
                                  value: (progressPercent / 100).clamp(0, 1).toDouble(),
                                  minHeight: 8,
                                  backgroundColor: AppColors.neutral100,
                                  valueColor: const AlwaysStoppedAnimation<Color>(AppColors.emerald500),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Text(
                              '$progressPercent% · ${context.t('weekOfTotalWeeks', {
                                'week': gestationWeek(cappedGestationDay(gestationDay, b.gestationDays)),
                                'total': totalGestationWeeks(b.gestationDays),
                              })}',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w500,
                                color: AppColors.emerald700,
                              ),
                            ),
                          ],
                        )
                      : null,
                ),
                ...[
                  const SizedBox(height: 12),
                  const Divider(height: 1, color: AppColors.neutral100),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                  Expanded(
                    child: Text.rich(
                    TextSpan(
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                      children: [
                        TextSpan(
                          text: context.t('lastAssessed', {
                            'date': latest != null ? formatDate(latest.assessmentDate) : '—',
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
                  ),
                  // Her checks this cycle, oldest → newest.
                  if (row.cycleChecks.length > 1)
                    Flexible(
                      child: HealthTimeline(
                        key: Key('healthTimeline-${row.sowId}'),
                        checks: row.cycleChecks,
                      ),
                    ),
                    ],
                  ),
                ],
                // Monitor / Needs Attention with no follow-up yet.
                const SizedBox(height: 8),
                // Where the follow-up stands — every card has this line.
                SizedBox(
                  height: 30,
                  child: latest == null || latest.riskLevel == HealthAssessment.riskLow || latest.actionTaken.isNotEmpty
                      ? CardFollowUpLine(sowId: row.sowId, latest: latest)
                      : Container(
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
                ),
              ],
            ),
          ),
          // Her signs on one line — "See all" lists every sign.
          if (latest != null && latest.riskIndicators.isNotEmpty && cfg != null)
            CardSignsLine(assessment: latest, sowNumber: row.sowNumber)
          else
            CardNoSignsLine(assessed: latest != null),
          // Actions
          Container(
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: AppColors.neutral100)),
            ),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // View Assessment / History always render (so every card has
                // the same layout/height) — both are disabled until there's
                // something to view, since a Not Assessed sow has no history
                // for this cycle.
                Row(
                  children: [
                    Expanded(
                      child: _SecondaryButton(
                        icon: Lucide.eye,
                        label: context.t('viewAssessment'),
                        enabled: latest != null,
                        onTap: latest == null ? null : () => onView(latest),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _SecondaryButton(
                        icon: Lucide.rotateCcwClock,
                        label: context.t('history'),
                        enabled: latest != null,
                        onTap: latest == null ? null : onHistory,
                      ),
                    ),
                  ],
                ),
                // Next check: "Oct 23 · Kurtaker [Change]" / "Not planned yet
                // [Plan check]".
                const SizedBox(height: 8),
                Container(
                  key: Key('sowNextCheck-${row.sowId}'),
                  padding: const EdgeInsets.fromLTRB(10, 6, 6, 6),
                  decoration: BoxDecoration(
                    color: AppColors.neutral50,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    children: [
                      const LucideIcon(Lucide.calendar, size: 14, color: AppColors.neutral400),
                      const SizedBox(width: 6),
                      Text(
                        '${context.t('nextCheckLabel')}: ',
                        style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                      ),
                      Expanded(
                        child: Text(
                          nextCheck?.text ?? context.t('nextCheckNotPlanned'),
                          key: Key('sowNextCheckValue-${row.sowId}'),
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: nextCheck == null ? FontWeight.w400 : FontWeight.w600,
                            color: nextCheck == null
                                ? AppColors.neutral500
                                : nextCheck!.late
                                    ? AppColors.red600
                                    : AppColors.neutral800,
                          ),
                        ),
                      ),
                      if (onPlanCheck != null)
                        OutlinedButton(
                          key: Key('planCheck-${row.sowId}'),
                          onPressed: onPlanCheck,
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.emerald700,
                            backgroundColor: AppColors.white,
                            side: const BorderSide(color: AppColors.emerald200),
                            visualDensity: VisualDensity.compact,
                            minimumSize: const Size(0, 32),
                            textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                          ),
                          child: Text(context.t(nextCheck == null ? 'planCheckButton' : 'changeLink')),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                _PrimaryButton(
                  icon: latest != null && !forTask
                      ? Lucide.refreshCw
                      : Lucide.clipboardCheck,
                  label: forTask
                      ? context.t('doAssessmentButton')
                      : latest != null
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

  final LucideGlyph icon;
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
              LucideIcon(icon, size: 14, color: color),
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

  final LucideGlyph icon;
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
              LucideIcon(icon, size: 16, color: AppColors.white),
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

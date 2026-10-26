import 'package:flutter/material.dart';

import '../../i18n/t.dart';
import 'health_card_parts.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../state/health_assessment_controller.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/who_box.dart';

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
  final ({String text, bool late, bool given, String who})? nextCheck;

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
            const SizedBox(height: 12),
            // Next check — the shared box: white = yours, green = given to a
            // caretaker; an outlined "Plan check", calm grey "Change".
            WhoBox(
              key: Key('sowNextCheck-${row.sowId}'),
              title: context.t('nextCheckLabel'),
              titleIcon: Lucide.calendar,
              given: nextCheck?.given ?? false,
              late: nextCheck?.late ?? false,
              muted: nextCheck == null,
              valueKey: Key('sowNextCheckValue-${row.sowId}'),
              value: nextCheck?.text ?? context.t('nextCheckNotPlanned'),
              note: nextCheck == null
                  ? null
                  : nextCheck!.given
                      ? context.t('heatGivenNote', {'name': nextCheck!.who})
                      : context.t('heatMineNote'),
              button: onPlanCheck == null
                  ? null
                  : WhoBoxButton(
                      buttonKey: Key('planCheck-${row.sowId}'),
                      give: nextCheck == null,
                      outline: true,
                      label: context.t(nextCheck == null ? 'planCheckButton' : 'changeLink'),
                      onPressed: onPlanCheck,
                    ),
            ),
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


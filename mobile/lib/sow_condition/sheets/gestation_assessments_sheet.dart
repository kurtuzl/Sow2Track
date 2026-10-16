import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/assessment_rules.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../state/health_assessment_controller.dart';
import '../action_taken.dart';
import '../assessment_display.dart';
import '../widgets/assessment_common.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Figma Make `SowDetails` → Reproductive History → "View Health Assessments":
/// a read-only list of every health assessment recorded against ONE gestation
/// cycle ([breeding]). Filtered strictly by `breedingId`, so a completed /
/// farrowed cycle still shows its own history and never another cycle's.
Future<void> openGestationAssessmentsSheet(
  BuildContext context, {
  required Breeding breeding,
  required int cycleNumber,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.6),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _GestationAssessmentsSheet(
      breeding: breeding,
      cycleNumber: cycleNumber,
    ),
  );
}

class _GestationAssessmentsSheet extends StatelessWidget {
  const _GestationAssessmentsSheet({
    required this.breeding,
    required this.cycleNumber,
  });

  final Breeding breeding;
  final int cycleNumber;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final rows = context
        .watch<HealthAssessmentController>()
        .assessmentsForBreeding(breeding.id);
    final layout = historyLayout(rows);

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.9),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.neutral200)),
            ),
            padding: const EdgeInsets.fromLTRB(20, 12, 8, 12),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.t('healthAssessmentsTitlePlural'),
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${breeding.sowNumber} · '
                        '${context.t('cycleNumber', {'n': cycleNumber})}',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  visualDensity: VisualDensity.compact,
                  icon: const LucideIcon(Lucide.x,
                      size: 20, color: AppColors.neutral600),
                ),
              ],
            ),
          ),
          Flexible(
            child: rows.isEmpty
                ? const _Empty()
                : ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: layout.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    // During gestation · After farrowing · After weaning (Open).
                    itemBuilder: (context, n) {
                      final i = layout[n].index;
                      return i == null
                          ? HistorySectionHeader(section: layout[n].section, count: layout[n].count)
                          : _CycleCard(assessment: rows[i]);
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class _Empty extends StatelessWidget {
  const _Empty();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 56, horizontal: 24),
      child: Column(
        children: [
          const LucideIcon(Lucide.heart,
              size: 48, color: AppColors.neutral300),
          const SizedBox(height: 12),
          Text(
            context.t('noHealthAssessmentsTitle'),
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.t('noHealthAssessmentsForCycle'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _CycleCard extends StatelessWidget {
  const _CycleCard({required this.assessment});

  final HealthAssessment assessment;

  @override
  Widget build(BuildContext context) {
    final a = assessment;
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral200),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header
          Container(
            decoration: const BoxDecoration(
              border:
                  Border(bottom: BorderSide(color: AppColors.neutral100)),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        formatDate(a.assessmentDate),
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        a.daysAfterFarrowing != null || a.stage == 'open' || a.stage == 'bred'
                            ? assessmentDayText(context, a)
                            : context.t('dayOfGestation', {'day': a.gestationDay}),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ),
                ),
                RiskBadge(riskLevel: a.riskLevel),
              ],
            ),
          ),
          // Body
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ObservationGrid(assessment: a),
                if (a.riskIndicators.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Text(
                    context.t('signsNoticedLabel'),
                    style:
                        TextStyle(fontSize: 12, color: AppColors.neutral500),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final ind in [for (final sign in assessmentSigns(context, a)) signText(context, sign)])
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: AppColors.red50,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: AppColors.red200),
                          ),
                          child: Text(
                            ind,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.red700,
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
                const SizedBox(height: 12),
                Text(
                  context.t('suggestedNextStepLabel'),
                  style: TextStyle(fontSize: 12, color: AppColors.neutral500),
                ),
                const SizedBox(height: 4),
                SuggestedNextStep(assessment: a, compact: true),
                if (a.notes.trim().isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    decoration: const BoxDecoration(
                      border: Border(
                        top: BorderSide(color: AppColors.neutral100),
                      ),
                    ),
                    padding: const EdgeInsets.only(top: 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('notes'),
                          style: const TextStyle(
                              fontSize: 12, color: AppColors.neutral500),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          a.notes.trim(),
                          style: const TextStyle(
                            fontSize: 14,
                            height: 1.5,
                            color: AppColors.neutral800,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                // Action Taken — read-only here.
                if (a.actionTaken.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    decoration: const BoxDecoration(
                      border: Border(
                        top: BorderSide(color: AppColors.neutral100),
                      ),
                    ),
                    padding: const EdgeInsets.only(top: 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('actionTaken'),
                          style: const TextStyle(
                              fontSize: 12, color: AppColors.neutral500),
                        ),
                        const SizedBox(height: 4),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.emerald50,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: AppColors.emerald200),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const LucideIcon(Lucide.clipboardCheck,
                                  size: 14, color: AppColors.emerald600),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      a.actionTaken,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        height: 1.4,
                                        color: AppColors.emerald700,
                                      ),
                                    ),
                                    if (a.actionTakenBy.isNotEmpty) ...[
                                      const SizedBox(height: 4),
                                      Text(
                                        actionRecordedByText(context, a),
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: AppColors.emerald600,
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                if (a.photosTotal > 0) ...[
                  const SizedBox(height: 12),
                  Container(
                    decoration: const BoxDecoration(
                      border: Border(
                        top: BorderSide(color: AppColors.neutral100),
                      ),
                    ),
                    padding: const EdgeInsets.only(top: 12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('photosCountParen', {'n': a.photosTotal}),
                          style: const TextStyle(
                              fontSize: 12, color: AppColors.neutral500),
                        ),
                        const SizedBox(height: 8),
                        LazyAssessmentPhotoGrid(assessment: a),
                      ],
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

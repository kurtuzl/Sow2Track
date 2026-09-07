import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/date_utils.dart';
import '../../models/health_assessment.dart';
import '../widgets/assessment_common.dart';

/// Figma Make `AssessmentViewModal`: a read-only hero view of a single
/// assessment — the coloured risk header, then risk indicators, recommendation,
/// photos and notes.
Future<void> openAssessmentViewSheet(
  BuildContext context,
  HealthAssessment assessment,
) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _AssessmentView(assessment: assessment),
  );
}

class _AssessmentView extends StatelessWidget {
  const _AssessmentView({required this.assessment});

  final HealthAssessment assessment;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final cfg = riskStyle(assessment.riskLevel);
    final a = assessment;

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.92),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(0, 12, 8, 4),
              child: IconButton(
                onPressed: () => Navigator.of(context).pop(),
                visualDensity: VisualDensity.compact,
                icon: const Icon(Icons.close,
                    size: 20, color: AppColors.neutral500),
              ),
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Hero result block
                  Container(
                    margin: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: cfg.headerBg,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 48,
                              height: 48,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: AppColors.white.withValues(alpha: 0.2),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(cfg.icon,
                                  size: 28, color: AppColors.white),
                            ),
                            const SizedBox(width: 12),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Health Assessment',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w500,
                                    color: AppColors.white
                                        .withValues(alpha: 0.75),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  cfg.label,
                                  style: const TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.white,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          a.sowNumber,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: AppColors.white.withValues(alpha: 0.8),
                          ),
                        ),
                        const SizedBox(height: 12),
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            _heroMeta(Icons.calendar_today_outlined,
                                formatDate(a.assessmentDate)),
                            _heroDot(),
                            _heroMeta(null, 'Gestation Day ${a.gestationDay}'),
                            if (a.submittedByName.isNotEmpty) ...[
                              _heroDot(),
                              _heroMeta(Icons.person_outline, a.submittedByName),
                            ],
                          ],
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: EdgeInsets.fromLTRB(
                        20, 0, 20, 32 + media.padding.bottom),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const AssessmentSectionLabel('Risk Indicators',
                            uppercase: true),
                        const SizedBox(height: 8),
                        RiskIndicators(
                          riskLevel: a.riskLevel,
                          indicators: a.riskIndicators,
                        ),
                        const SizedBox(height: 20),
                        const AssessmentSectionLabel('Recommendation',
                            uppercase: true),
                        const SizedBox(height: 8),
                        RecommendationCard(text: a.recommendation),
                        if (a.photos.isNotEmpty) ...[
                          const SizedBox(height: 20),
                          AssessmentSectionLabel(
                              'Photos (${a.photos.length})',
                              uppercase: true),
                          const SizedBox(height: 8),
                          AssessmentPhotoGrid(photos: a.photos),
                        ],
                        if (a.notes.trim().isNotEmpty) ...[
                          const SizedBox(height: 20),
                          const AssessmentSectionLabel('Notes',
                              uppercase: true),
                          const SizedBox(height: 8),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(16),
                            decoration: BoxDecoration(
                              color: AppColors.neutral50,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: AppColors.neutral200),
                            ),
                            child: Text(
                              a.notes.trim(),
                              style: const TextStyle(
                                fontSize: 14,
                                height: 1.5,
                                color: AppColors.neutral700,
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(height: 20),
                        ElevatedButton(
                          onPressed: () => Navigator.of(context).pop(),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.neutral900,
                            foregroundColor: AppColors.white,
                            elevation: 0,
                            minimumSize: const Size.fromHeight(50),
                            textStyle: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                            ),
                          ),
                          child: const Text('Close'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _heroMeta(IconData? icon, String text) {
    final color = AppColors.white.withValues(alpha: 0.75);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[
          Icon(icon, size: 12, color: color),
          const SizedBox(width: 4),
        ],
        Text(text, style: TextStyle(fontSize: 12, color: color)),
      ],
    );
  }

  Widget _heroDot() => Text(
        '·',
        style: TextStyle(
          fontSize: 12,
          color: AppColors.white.withValues(alpha: 0.6),
        ),
      );
}

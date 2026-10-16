import 'package:flutter/material.dart';

import '../../core/assessment.dart';
import '../../i18n/t.dart';
import 'assessment_common.dart';
import '../../shared/widgets/lucide_icons.dart';

/// The last part of a NEW Health Assessment (Owner and Caretaker sheets),
/// before Submit: once every question is answered, the live Risk Result +
/// Smart Recommendation (same calculation the backend runs on save).
class AssessmentRiskPreview extends StatelessWidget {
  const AssessmentRiskPreview({super.key, required this.form});

  final AssessmentForm form;

  @override
  Widget build(BuildContext context) {
    final risk = calculateAssessmentRisk(form);
    final cfg = riskStyle(risk.riskLevel);
    return Column(
      key: const Key('assessmentRiskPreview'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AssessmentSectionLabel(context.t('riskResultLabel')),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: BoxDecoration(
            color: cfg.bg,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: cfg.border),
          ),
          child: Row(
            children: [
              LucideIcon(cfg.icon, size: 22, color: cfg.text),
              const SizedBox(width: 10),
              Text(
                context.t(cfg.labelKey),
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: cfg.text),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        RiskIndicators(riskLevel: risk.riskLevel, indicators: risk.riskIndicators),
        const SizedBox(height: 16),
        AssessmentSectionLabel(context.t('smartRecommendation')),
        const SizedBox(height: 8),
        RecommendationCard(text: risk.recommendation),
      ],
    );
  }
}

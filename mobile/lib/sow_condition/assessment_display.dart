import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/assessment_rules.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/lucide_icons.dart';

/// The signs to show, translated, with whether each can be normal for her
/// stage. Falls back to the stored English labels (older records).
List<({String code, String label, bool soft})> assessmentSigns(BuildContext context, HealthAssessment a) {
  if (a.indicatorCodes.isEmpty) {
    return [for (final label in a.riskIndicators) (code: label, label: label, soft: false)];
  }
  return [
    for (final code in a.indicatorCodes)
      (
        code: code,
        label: signLabelKeys[code] != null ? context.t(signLabelKeys[code]!) : code,
        soft: a.advice.softCodes.contains(code),
      ),
  ];
}

/// A sign's label, with "can be normal now" when it can be for her stage.
String signText(BuildContext context, ({String code, String label, bool soft}) sign) =>
    sign.soft ? '${sign.label} · ${context.t('canBeNormalNow')}' : sign.label;

/// Whether the viewer is the farm owner (else a caretaker) — the Suggested
/// next step is written for who's reading it.
bool viewerIsOwner(BuildContext context) {
  final auth = context.read<AuthController?>();
  return auth == null ? true : !auth.isCaretaker;
}

/// The Suggested next step: the main line for her result written for the
/// viewer, the practical tips, and the "guide, not a diagnosis" note.
class SuggestedNextStep extends StatelessWidget {
  const SuggestedNextStep({super.key, required this.assessment, this.compact = false});

  final HealthAssessment assessment;

  /// Just the main line (lists, history cards).
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final main = context.t(suggestionKey(assessment.riskLevel, isOwner: viewerIsOwner(context)));
    final tips = [
      for (final tip in assessment.advice.tips)
        if (tipLabelKeys[tip] != null) context.t(tipLabelKeys[tip]!),
    ];
    return Container(
      key: const Key('assessmentRecommendation'),
      width: double.infinity,
      padding: EdgeInsets.all(compact ? 12 : 14),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              LucideIcon(Lucide.lightbulb, size: compact ? 16 : 18, color: AppColors.amber500),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  main,
                  style: TextStyle(fontSize: compact ? 13 : 14, height: 1.5, color: AppColors.neutral700),
                ),
              ),
            ],
          ),
          if (!compact && tips.isNotEmpty) ...[
            const SizedBox(height: 8),
            for (final tip in tips)
              Padding(
                key: const Key('assessmentTip'),
                padding: const EdgeInsets.only(left: 28, bottom: 4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('•  ', style: TextStyle(fontSize: 14, color: AppColors.neutral500)),
                    Expanded(
                      child: Text(tip, style: const TextStyle(fontSize: 14, height: 1.45, color: AppColors.neutral700)),
                    ),
                  ],
                ),
              ),
          ],
          if (!compact) ...[
            const SizedBox(height: 6),
            Padding(
              padding: const EdgeInsets.only(left: 28),
              child: Text(
                context.t('suggestDisclaimer'),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// A section header in a cycle's health history ("DURING GESTATION (2)").
class HistorySectionHeader extends StatelessWidget {
  const HistorySectionHeader({super.key, required this.section, required this.count});

  final String section;
  final int count;

  @override
  Widget build(BuildContext context) => Padding(
        key: Key('historySection-$section'),
        padding: const EdgeInsets.only(top: 4),
        child: Text(
          '${context.t(historySectionLabelKeys[section]!)} ($count)'.toUpperCase(),
          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: AppColors.neutral500),
        ),
      );
}

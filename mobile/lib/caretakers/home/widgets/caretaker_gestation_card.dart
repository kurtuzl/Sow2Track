import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../models/health_assessment.dart';
import '../../../shared/widgets/pill.dart';

/// A confirmed-gestation card for the Caretaker Home — Figma's shared
/// `SowGestationCard.tsx`, minus every Owner-only control (no Edit/Delete, no
/// "Assigned to" row, no Farrowed button — farrowing-permission enforcement
/// is a later, deferred phase). Includes the risk-status row Figma shows to
/// both roles; it is a static display, not a link, since the Caretaker Sow
/// Condition screen doesn't exist yet (also a later, deferred phase).
class CaretakerGestationCard extends StatelessWidget {
  const CaretakerGestationCard({
    super.key,
    required this.breeding,
    required this.daysRemaining,
    required this.gestationDay,
    required this.progressPercent,
    required this.latestAssessment,
  });

  final Breeding breeding;
  final int daysRemaining;
  final int gestationDay;
  final int progressPercent;
  final HealthAssessment? latestAssessment;

  ({Color fg, Color bg}) _daysPill(int daysRemaining) {
    if (daysRemaining <= 7) return (fg: AppColors.red600, bg: AppColors.red50);
    if (daysRemaining <= 14) {
      return (fg: AppColors.orange600, bg: AppColors.orange50);
    }
    return (fg: AppColors.emerald600, bg: AppColors.emerald50);
  }

  ({Color bg, Color border, Color text, String labelKey}) _riskStyle(String risk) {
    switch (risk) {
      case HealthAssessment.riskHigh:
        return (
          bg: AppColors.red50,
          border: AppColors.red200,
          text: AppColors.red700,
          labelKey: 'needsAttention',
        );
      case HealthAssessment.riskMedium:
        return (
          bg: AppColors.amber50,
          border: AppColors.amber200,
          text: AppColors.amber900,
          labelKey: 'needsMonitoringLabel',
        );
      default:
        return (
          bg: AppColors.emerald50,
          border: AppColors.emerald200,
          text: AppColors.emerald700,
          labelKey: 'normal',
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final pill = _daysPill(daysRemaining);
    final risk = latestAssessment != null ? _riskStyle(latestAssessment!.riskLevel) : null;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: latestAssessment?.riskLevel == HealthAssessment.riskHigh
              ? AppColors.red200
              : AppColors.neutral100,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      breeding.sowNumber,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    Text(
                      breeding.breed,
                      style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
                    ),
                  ],
                ),
              ),
              Pill(
                text: context.t('daysLeftShort', {'n': daysRemaining}),
                foreground: pill.fg,
                background: pill.bg,
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              const Icon(Icons.calendar_today_outlined, size: 16, color: AppColors.neutral600),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  context.t('expectedShort', {'date': formatDate(breeding.expectedFarrowingDate)}),
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              const Icon(Icons.trending_up, size: 16, color: AppColors.neutral600),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  context.t('dayOfGestation', {'day': gestationDay}),
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    context.t('gestationProgress'),
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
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
              const SizedBox(height: 6),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: progressPercent / 100,
                  minHeight: 8,
                  backgroundColor: AppColors.neutral200,
                  valueColor: const AlwaysStoppedAnimation<Color>(AppColors.emerald600),
                ),
              ),
              const SizedBox(height: 4),
              Text(
                context.t('dayOfTotalDays', {'day': gestationDay, 'total': breeding.gestationDays}),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ],
          ),
          if (breeding.notes.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.blue50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('notes'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.blue900,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    breeding.notes,
                    style: const TextStyle(fontSize: 14, color: AppColors.blue800),
                  ),
                ],
              ),
            ),
          ],
          if (risk != null && latestAssessment != null) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: risk.bg,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: risk.border),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    context.t('sowStatusLabel', {'status': context.t(risk.labelKey)}),
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: risk.text,
                    ),
                  ),
                  Text(
                    formatDate(latestAssessment!.assessmentDate),
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

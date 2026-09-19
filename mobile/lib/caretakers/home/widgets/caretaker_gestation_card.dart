import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../models/health_assessment.dart';
import '../../../shared/widgets/pill.dart';

/// A confirmed-gestation card for the Caretaker Home — visually matches the
/// Owner `GestationCard` (`home/widgets/gestation_card.dart`) exactly, minus
/// every Owner-only control (no Edit/Delete, no "Assigned to" row, no
/// Farrowed button — farrowing-permission enforcement is a later, deferred
/// phase). No risk-status row: Caretaker Sow Condition is a later, deferred
/// phase, and Owner's card has no such row either.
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

  @override
  Widget build(BuildContext context) {
    final pill = _daysPill(daysRemaining);

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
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
        ],
      ),
    );
  }
}

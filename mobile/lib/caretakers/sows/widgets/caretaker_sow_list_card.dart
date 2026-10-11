import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../models/sow.dart';
import '../../../core/care_summary.dart';
import '../../../sow/widgets/stage_care_card.dart';
import '../../../sow/widgets/sow_list_card.dart' show SowStatusPill;
import '../../../core/vaccination_timeline.dart';
import '../../../shared/widgets/sow_stage_chip.dart';

/// The Caretaker Sow Management list card — visually matches Owner's
/// `SowListCard` (same radius/shadow/border, same tagId/breed/status-pill
/// header row via the shared [SowStatusPill]) so the Caretaker side reads as
/// the same product, not a different app. Every sow this card renders is
/// already the caretaker's own assigned sow (Sow Management shows nothing
/// else), so there is no per-card assignment badge here — the "Assigned
/// Sows" section heading above the list already says that.
///
/// [gestationDay]/[expectedFarrowingDate] are optional because that data
/// only exists when there's an active breeding (via the existing
/// assignment-scoped breedings read) — shown only "when applicable" rather
/// than inventing it for an Open sow.
class CaretakerSowListCard extends StatelessWidget {
  const CaretakerSowListCard({
    super.key,
    required this.sow,
    required this.onTap,
    this.gestationDay,
    this.expectedFarrowingDate,
    this.stage,
    this.careItems = const [],
  });

  /// Her current stage's care — for the "Next" line.
  final List<CareItem> careItems;

  /// The sow's stage (same chip as the Owner's card); falls back to the
  /// stored status when not given.
  final SowStage? stage;

  final Sow sow;
  final VoidCallback onTap;
  final int? gestationDay;
  final String? expectedFarrowingDate;

  @override
  Widget build(BuildContext context) {
    final day = gestationDay;
    final farrowing = expectedFarrowingDate;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral100),
          boxShadow: const [
            BoxShadow(
              color: Color(0x0A000000),
              blurRadius: 3,
              offset: Offset(0, 1),
            ),
          ],
        ),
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
                        sow.tagId,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        sow.breed.isEmpty ? '—' : sow.breed,
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.neutral600,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                if (stage != null)
                  SowStageChip(stage: stage!)
                else
                  SowStatusPill(status: sow.status),
              ],
            ),
            if (day != null || farrowing != null) ...[
              const SizedBox(height: 12),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: _Field(
                      label: context.t('dayLabel'),
                      value: day != null ? '$day' : '—',
                    ),
                  ),
                  Expanded(
                    child: _Field(
                      label: context.t('expectedFarrowingLabel'),
                      value: farrowing != null ? context.fmtDate(farrowing) : '—',
                    ),
                  ),
                ],
              ),
            ],
            if (nextCareItem(careItems) != null) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              SowCardNextCare(items: careItems),
            ],
          ],
        ),
      ),
    );
  }
}

class _Field extends StatelessWidget {
  const _Field({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral900,
          ),
        ),
      ],
    );
  }
}

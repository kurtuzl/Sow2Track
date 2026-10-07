import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/vaccination_recommendations.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import 'vax_record_card.dart';

/// "View Recommended Schedule" — Mobile port of Web's
/// `RecommendedScheduleModal`: every pending suggestion, grouped by timeline
/// phase. Lives entirely outside the timeline; a row's own "Add" is the only
/// way a suggestion becomes a real record. [onAdd] is called after this
/// sheet has closed, so the Add sheet never stacks on top of it.
Future<void> openRecommendedScheduleSheet(
  BuildContext context, {
  required List<TimelineCol> cols,
  required List<RecommendedVaxItem> pending,
  required ValueChanged<RecommendedVaxItem> onAdd,
}) async {
  RecommendedVaxItem? chosen;
  await showAppBottomSheet<void>(
    context,
    title: context.tRead('vaxRecommendedScheduleTitle'),
    child: Builder(
      builder: (sheetContext) {
        final groups = groupPendingRecommendationsByPhase(cols, pending);
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var g = 0; g < groups.length; g++) ...[
              if (g != 0) const SizedBox(height: 20),
              Text(
                sheetContext
                    .t(phaseLabelKeys[groups[g].phase]!)
                    .toUpperCase(),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1,
                  color: AppColors.neutral400,
                ),
              ),
              const SizedBox(height: 8),
              for (final entry in groups[g].entries) ...[
                _RecommendedRow(
                  item: entry.item,
                  timingLabel: entry.timingLabel,
                  onAdd: () {
                    chosen = entry.item;
                    Navigator.of(sheetContext).pop();
                  },
                ),
                const SizedBox(height: 8),
              ],
            ],
          ],
        );
      },
    ),
  );
  final item = chosen;
  if (item != null) onAdd(item);
}

class _RecommendedRow extends StatelessWidget {
  const _RecommendedRow({
    required this.item,
    required this.timingLabel,
    required this.onAdd,
  });

  final RecommendedVaxItem item;
  final String timingLabel;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final cat = vaxCategoryStyle(item.category);
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Row(
        children: [
          Icon(cat.icon, size: 18, color: AppColors.neutral400),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.name,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral800,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '$timingLabel · ${context.t(cat.labelKey)}',
                  style: const TextStyle(
                      fontSize: 12, color: AppColors.neutral400),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          OutlinedButton.icon(
            onPressed: onAdd,
            icon: const Icon(Icons.add_rounded, size: 16),
            label: Text(context.t('vaxAddShort')),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.emerald700,
              side: const BorderSide(color: AppColors.neutral200),
              minimumSize: const Size(0, 36),
              padding: const EdgeInsets.symmetric(horizontal: 12),
            ),
          ),
        ],
      ),
    );
  }
}

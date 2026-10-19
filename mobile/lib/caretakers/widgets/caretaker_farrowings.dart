import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/lucide_icons.dart';

/// The farrowings you gave [caretakerId] (not yet farrowed), soonest first.
/// No sow assignment any more: this is what a caretaker is "holding".
List<Breeding> farrowingsOf(List<Breeding> breedings, String caretakerId) => [
  for (final b in breedings)
    if (!b.completed && b.farrowingCaretakerId == caretakerId) b,
]..sort((a, b) => a.expectedFarrowingDate.compareTo(b.expectedFarrowingDate));

/// "Farrowings" on a caretaker's card / details: each sow and her due date,
/// or — none given yet — where to give one. Same as Web.
class CaretakerFarrowingsList extends StatelessWidget {
  const CaretakerFarrowingsList({
    super.key,
    required this.farrowings,
    this.showHelp = false,
  });

  final List<Breeding> farrowings;

  /// Empty: also say where to give one.
  final bool showHelp;

  @override
  Widget build(BuildContext context) {
    if (farrowings.isEmpty) {
      return Column(
        key: const Key('farrowingsEmpty'),
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('ctNoFarrowings'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
          ),
          if (showHelp) ...[
            const SizedBox(height: 2),
            Text(
              context.t('ctFarrowingsHelp'),
              style: const TextStyle(fontSize: 11, color: AppColors.neutral400),
            ),
          ],
        ],
      );
    }
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        children: [
          for (var i = 0; i < farrowings.length; i++)
            Container(
              key: Key('farrowingRow-${farrowings[i].id}'),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                border: i == farrowings.length - 1
                    ? null
                    : const Border(
                        bottom: BorderSide(color: AppColors.neutral100),
                      ),
              ),
              child: Row(
                children: [
                  const LucideIcon(
                    Lucide.baby,
                    size: 16,
                    color: AppColors.pink500,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      farrowings[i].sowNumber,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                  ),
                  Text(
                    context.t('ctFarrowDue', {
                      'date': context.fmtDate(
                        farrowings[i].expectedFarrowingDate,
                      ),
                    }),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

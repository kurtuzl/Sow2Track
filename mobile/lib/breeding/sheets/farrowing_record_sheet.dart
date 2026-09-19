import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';

/// Read-only view of a completed breeding's farrowing result
/// ("View Farrowing Record" on the Farrowed card).
Future<void> openFarrowingRecordSheet(BuildContext context, Breeding breeding) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('farrowingRecordViewTitle'),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          '${breeding.sowNumber} · ${breeding.breed}',
          style: const TextStyle(
            fontWeight: FontWeight.w600,
            color: AppColors.neutral900,
          ),
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: _Cell(context.tRead('farrowingDate'),
                  breeding.farrowingDate == null
                      ? '—'
                      : formatDate(breeding.farrowingDate)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _Cell(
                  context.tRead('bornAlive'), '${breeding.bornAlive ?? '—'}',
                  highlight: true),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
                child: _Cell(context.tRead('totalBorn'),
                    '${breeding.totalBorn ?? '—'}')),
            const SizedBox(width: 12),
            Expanded(
                child: _Cell(
                    context.tRead('stillborn'), '${breeding.stillborn ?? 0}')),
          ],
        ),
        const SizedBox(height: 12),
        _Cell(context.tRead('mummified'), '${breeding.mummified ?? 0}'),
        if ((breeding.farrowingNotes ?? '').isNotEmpty) ...[
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.amber100),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(context.tRead('notes'),
                    style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: AppColors.amber700)),
                const SizedBox(height: 2),
                Text(breeding.farrowingNotes!,
                    style: const TextStyle(
                        fontSize: 14, color: AppColors.amber900)),
              ],
            ),
          ),
        ],
      ],
    ),
  );
}

class _Cell extends StatelessWidget {
  const _Cell(this.label, this.value, {this.highlight = false});

  final String label;
  final String value;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: highlight ? AppColors.emerald50 : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              color: highlight ? AppColors.emerald600 : AppColors.neutral500,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: highlight ? AppColors.emerald700 : AppColors.neutral900,
            ),
          ),
        ],
      ),
    );
  }
}

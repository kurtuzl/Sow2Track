import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/not_needed.dart';
import '../../i18n/t.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/lucide_icons.dart';
import 'vax_record_card.dart';

/// A section's plans that were never done and aren't needed any more —
/// folded in one row under its timeline ("3 plans not needed · Sow died");
/// tap to see each by name, with the day it was planned. View only. Same as
/// Web's `VaxNotNeededFold`.
class VaxNotNeededFold extends StatefulWidget {
  const VaxNotNeededFold({
    super.key,
    required this.records,
    required this.sectionKey,
  });

  final List<VaccinationRecord> records;
  final String sectionKey;

  @override
  State<VaxNotNeededFold> createState() => _VaxNotNeededFoldState();
}

class _VaxNotNeededFoldState extends State<VaxNotNeededFold> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final records = widget.records;
    if (records.isEmpty) return const SizedBox.shrink();
    final reasons = {
      for (final r in records)
        if (r.notNeededReason != null) r.notNeededReason!,
    };
    final sorted = [
      ...records,
    ]..sort((a, b) => (a.scheduledDate ?? '').compareTo(b.scheduledDate ?? ''));
    return Container(
      key: Key('vaxNotNeeded-${widget.sectionKey}'),
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Material(
            color: AppColors.neutral50,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: const BorderSide(color: AppColors.neutral300),
            ),
            child: InkWell(
              key: Key('vaxNotNeededToggle-${widget.sectionKey}'),
              borderRadius: BorderRadius.circular(12),
              onTap: () => setState(() => _open = !_open),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                child: Row(
                  children: [
                    AnimatedRotation(
                      turns: _open ? 0.25 : 0,
                      duration: const Duration(milliseconds: 150),
                      child: const LucideIcon(
                        Lucide.chevronRight,
                        size: 14,
                        color: AppColors.neutral400,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        records.length == 1
                            ? context.t('vaxNotNeededFoldOne')
                            : context.t('vaxNotNeededFold', {
                                'n': records.length,
                              }),
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral600,
                        ),
                      ),
                    ),
                    for (final reason in reasons)
                      Padding(
                        padding: const EdgeInsets.only(left: 6),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.red50,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            context.t(notNeededTagKey(reason)),
                            style: const TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w600,
                              color: AppColors.red700,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
          if (_open)
            for (final r in sorted)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: VaxRecordCard(
                  record: r,
                  readOnly: true,
                  busy: false,
                  onComplete: () {},
                  onUndo: () {},
                  onEdit: () {},
                  onDelete: () {},
                ),
              ),
        ],
      ),
    );
  }
}

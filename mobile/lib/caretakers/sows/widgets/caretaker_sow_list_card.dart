import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../i18n/t.dart';
import '../../../models/sow.dart';
import '../../../shared/widgets/pill.dart';

/// Phase 4 (Caretaker Access redesign) — a sow card shared by both tabs of
/// the new Sows screen (All Sows / My Assigned Sows) and usable anywhere
/// else a compact farm-visible sow needs to render. Shows only what is
/// actually available: [gestationDay]/[expectedFarrowingDate] are optional
/// because the Caretaker only has that data for their OWN assigned sows (via
/// the existing assignment-scoped breedings read) — for an unassigned or
/// another caretaker's sow, this card falls back to [sow.status] alone
/// rather than inventing gestation data the backend never sent.
///
/// [assignmentStatus]/[assignedToName] are taken as explicit params rather
/// than read off [sow] directly: `GET /api/sows/mine` never sends
/// `assignmentStatus` at all (every sow there is "mine" by construction, not
/// worth the backend sending it) — only the farm-visible endpoints do. The
/// "My Assigned Sows" tab passes [Sow.assignmentMine] explicitly for this
/// exact reason; the "All Sows" tab and the Sow Detail screen pass whatever
/// the farm-visible response actually said.
class CaretakerSowListCard extends StatelessWidget {
  const CaretakerSowListCard({
    super.key,
    required this.sow,
    required this.onTap,
    required this.assignmentStatus,
    this.assignedToName,
    this.gestationDay,
    this.expectedFarrowingDate,
  });

  final Sow sow;
  final VoidCallback onTap;
  final String? assignmentStatus;
  final String? assignedToName;
  final int? gestationDay;
  final String? expectedFarrowingDate;

  ({String text, Color fg, Color bg}) _assignmentChip(BuildContext context) {
    switch (assignmentStatus) {
      case Sow.assignmentMine:
        return (
          text: context.t('assignedToYouChip'),
          fg: AppColors.emerald700,
          bg: AppColors.emerald50,
        );
      case Sow.assignmentOther:
        return (
          text: context.t('assignedToOtherChip', {'name': assignedToName ?? ''}),
          fg: AppColors.blue700,
          bg: AppColors.blue50,
        );
      default:
        return (
          text: context.t('notAssignedChip'),
          fg: AppColors.neutral600,
          bg: AppColors.neutral100,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final chip = _assignmentChip(context);
    final day = gestationDay;
    final statusLine = day != null
        ? '${sow.status} · ${context.t('gestationDayShort', {'day': day})}'
        : sow.status;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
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
                  child: Text(
                    sow.tagId,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                ),
                const Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.neutral400),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              statusLine,
              style: TextStyle(
                fontSize: 13,
                color: sow.isInGestation ? AppColors.emerald700 : AppColors.blue700,
                fontWeight: FontWeight.w500,
              ),
            ),
            if (expectedFarrowingDate != null) ...[
              const SizedBox(height: 10),
              Text(
                context.t('expectedFarrowingLabel'),
                style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
              ),
              const SizedBox(height: 2),
              Text(
                formatDate(expectedFarrowingDate!),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
            ],
            const SizedBox(height: 10),
            Pill(text: chip.text, foreground: chip.fg, background: chip.bg),
          ],
        ),
      ),
    );
  }
}

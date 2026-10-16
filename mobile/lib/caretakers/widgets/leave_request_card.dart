import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Figma `Caretaker.tsx`'s Leave Requests card — avatar initial, "Pending"
/// chip, a red-tinted stat pair when the caretaker still has assignments,
/// and a "View Request" button opening the review sheet.
class LeaveRequestCard extends StatelessWidget {
  const LeaveRequestCard({
    super.key,
    required this.caretaker,
    required this.assignedSowCount,
    required this.activeTaskCount,
    required this.onView,
  });

  final Caretaker caretaker;
  final int assignedSowCount;
  final int activeTaskCount;
  final VoidCallback onView;

  @override
  Widget build(BuildContext context) {
    final hasRisk = assignedSowCount > 0 || activeTaskCount > 0;
    final requestedAt = caretaker.leaveRequest?.requestedAt;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red100),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: const BoxDecoration(color: AppColors.red100, shape: BoxShape.circle),
                alignment: Alignment.center,
                child: Text(
                  caretaker.name.isNotEmpty ? caretaker.name[0].toUpperCase() : '?',
                  style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.red700),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            caretaker.name,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const _PendingBadge(),
                        if (hasRisk) ...[
                          const SizedBox(width: 6),
                          const LucideIcon(Lucide.circleAlert, size: 14, color: AppColors.red500),
                        ],
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      caretaker.email,
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _MiniStat(
                  value: '$assignedSowCount',
                  label: context.t('assignedSowsLabel'),
                  emphasize: assignedSowCount > 0,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _MiniStat(
                  value: '$activeTaskCount',
                  label: context.t('activeTasksLabel'),
                  emphasize: activeTaskCount > 0,
                ),
              ),
              if (requestedAt != null) ...[
                const SizedBox(width: 8),
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    decoration: BoxDecoration(
                      color: AppColors.neutral100,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Column(
                      children: [
                        Text(
                          context.t('leaveRequestedLabel'),
                          style: const TextStyle(fontSize: 9, color: AppColors.neutral500),
                        ),
                        Text(
                          DateFormat('MM/dd/yyyy').format(requestedAt.toLocal()),
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: onView,
              child: Text(context.t('viewRequestButton')),
            ),
          ),
        ],
      ),
    );
  }
}

class _PendingBadge extends StatelessWidget {
  const _PendingBadge();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Text(
        context.t('pendingChip'),
        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: AppColors.amber700),
      ),
    );
  }
}

class _MiniStat extends StatelessWidget {
  const _MiniStat({required this.value, required this.label, required this.emphasize});

  final String value;
  final String label;
  final bool emphasize;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: emphasize ? AppColors.red600 : AppColors.neutral900,
            ),
          ),
          Text(
            label,
            style: const TextStyle(fontSize: 9, color: AppColors.neutral500),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}

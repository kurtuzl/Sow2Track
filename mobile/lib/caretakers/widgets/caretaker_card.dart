import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';

String _formatDateTime(DateTime? value) {
  if (value == null) return '';
  return DateFormat('MM/dd/yyyy').format(value.toLocal());
}

/// One card in the "Pending Invitations" section — an amber Mail-icon
/// avatar (no name to show an initial for yet — the invited person hasn't
/// linked an account), the email, a "Pending" chip, the farm they were
/// invited to, the invited date, and Resend / Cancel actions only. Issue 11
/// — Create Task/Assign Task were removed: a pending invitation is not an
/// active caretaker and must not be assignable
/// (`assertCaretakerInFarm`/`isCaretakerAssignable` on the backend now reject
/// it too — this is UI parity with that rule, not the only enforcement of
/// it).
class PendingCaretakerCard extends StatelessWidget {
  const PendingCaretakerCard({
    super.key,
    required this.caretaker,
    required this.busy,
    required this.farmName,
    required this.onResend,
    required this.onCancel,
  });

  final Caretaker caretaker;
  final bool busy;

  /// The currently-selected farm's actual name (from `FarmController`), not
  /// this caretaker's own data — an invitation carries no farm name of its
  /// own. Empty until the farm context has loaded; the line is hidden rather
  /// than showing a hardcoded placeholder.
  final String farmName;

  final VoidCallback onResend;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    return _CardShell(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: const BoxDecoration(color: AppColors.amber100, shape: BoxShape.circle),
                alignment: Alignment.center,
                child: const Icon(Icons.mail_rounded, size: 20, color: AppColors.amber700),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      caretaker.email,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Container(
                          width: 6,
                          height: 6,
                          decoration: const BoxDecoration(
                            color: AppColors.amber500,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          context.t('pendingChip'),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.amber700,
                          ),
                        ),
                      ],
                    ),
                    if (farmName.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        context.t('invitedToFarmLabel', {'farmName': farmName}),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                    if (caretaker.invitedAt != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        context.t('invitedOnLabel',
                            {'date': _formatDateTime(caretaker.invitedAt)}),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onResend,
                  child: Text(context.t('resendInvitation')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.red600,
                    side: const BorderSide(color: AppColors.red200),
                  ),
                  onPressed: busy ? null : onCancel,
                  child: Text(context.t('cancelInvitation')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// The Owner's Team Members card — adapted from the current Web Caretaker
/// Team Member card (`web/src/components/caretakers/TeamMemberCard.tsx`),
/// which is this widget's visual source of truth: gradient avatar + inline
/// Active badge, a single divider, one unified 4-stat row (Assigned Sows /
/// Active Tasks / Overdue Tasks / Completed — icons above each figure,
/// hairline dividers instead of four separate colored boxes), an ASSIGNED
/// SOWS section with a small "Assign Sow" pill button and compact sow cards
/// (tag/breed/status-dot, matching `CaretakerSowListCard`'s language — no
/// pink-dominant chips), compact neutral/emerald Assign Task + New Task
/// buttons (no purple), then View Full Details and a subtle destructive
/// Remove. The old inline Approve/Decline leave banner is gone — the banner
/// now just links to the review sheet ([onReviewLeaveRequest]), matching the
/// separate Leave Requests section above Team Members. Farrowing is an
/// Owner-granted permission (Phase 3 of the Caretaker Access redesign — see
/// CaretakerDetailScreen's own Permissions section, where it lives,
/// independent of sow assignment), kept off this compact card to avoid a
/// duplicate toggle in two places.
class ActiveCaretakerCard extends StatelessWidget {
  const ActiveCaretakerCard({
    super.key,
    required this.caretaker,
    required this.busy,
    required this.assignedSows,
    required this.activeTaskCount,
    required this.overdueTaskCount,
    required this.completedTaskCount,
    required this.onRemove,
    required this.onCreateTask,
    required this.onAssignTask,
    required this.onAssignSows,
    required this.onViewDetails,
    this.onReviewLeaveRequest,
    this.onTap,
  });

  final Caretaker caretaker;
  final bool busy;

  /// Non-archived sows currently assigned to this caretaker.
  final List<Sow> assignedSows;
  final int activeTaskCount;
  final int overdueTaskCount;
  final int completedTaskCount;

  final VoidCallback onRemove;
  final VoidCallback onCreateTask;
  final VoidCallback onAssignTask;
  final VoidCallback onAssignSows;
  final VoidCallback onViewDetails;

  /// Only called when [caretaker] has a pending leave request (the amber
  /// banner's "Review" link).
  final VoidCallback? onReviewLeaveRequest;

  /// Optional — tapping the card body itself also opens the detail screen,
  /// matching Figma's whole-card tap target (the explicit "View Full
  /// Details" button at the bottom remains the primary, always-visible way
  /// in for users who don't know the card is tappable).
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final hasPendingLeave = caretaker.leaveRequest?.isPending ?? false;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: _CardShell(
        borderColor: hasPendingLeave ? AppColors.amber200 : AppColors.neutral100,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (hasPendingLeave) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.amber50,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.amber200),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.error_rounded, size: 16, color: AppColors.amber700),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        context.t('leaveRequestPendingOwnerLabel'),
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.amber700,
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: onReviewLeaveRequest,
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.amber700,
                        padding: EdgeInsets.zero,
                        minimumSize: const Size(0, 0),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: Text(
                        context.t('reviewButton'),
                        style: const TextStyle(fontWeight: FontWeight.w700, decoration: TextDecoration.underline),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
            ],

            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [AppColors.emerald500, AppColors.emerald600],
                    ),
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    caretaker.name.isNotEmpty ? caretaker.name[0].toUpperCase() : '?',
                    style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AppColors.white),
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
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                            ),
                          ),
                          const SizedBox(width: 8),
                          const _ActiveBadge(),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        caretaker.email,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                      ),
                    ],
                  ),
                ),
              ],
            ),

            const SizedBox(height: 14),
            const Divider(height: 1, color: AppColors.neutral100),
            const SizedBox(height: 12),

            // One unified stat row (icon + value + label per cell, hairline
            // dividers) — matches Web's `CaretakerMetricsRow`, not four
            // separate colored boxes.
            Container(
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: _StatCell(
                      icon: Icons.savings_rounded,
                      value: '${assignedSows.length}',
                      label: context.t('assignedSowsLabel'),
                    ),
                  ),
                  const _StatDivider(),
                  Expanded(
                    child: _StatCell(
                      icon: Icons.assignment_rounded,
                      value: '$activeTaskCount',
                      label: context.t('activeTasksLabel'),
                    ),
                  ),
                  const _StatDivider(),
                  Expanded(
                    child: _StatCell(
                      icon: Icons.error_rounded,
                      value: '$overdueTaskCount',
                      label: context.t('overdueTasksLabel'),
                      iconColor: overdueTaskCount > 0 ? AppColors.red500 : AppColors.neutral300,
                      valueColor: overdueTaskCount > 0 ? AppColors.red600 : AppColors.neutral900,
                      labelColor: overdueTaskCount > 0 ? AppColors.red500 : AppColors.neutral500,
                    ),
                  ),
                  const _StatDivider(),
                  Expanded(
                    child: _StatCell(
                      icon: Icons.check_circle_rounded,
                      value: '$completedTaskCount',
                      label: context.t('completedLabel'),
                      iconColor: AppColors.emerald500,
                      valueColor: AppColors.emerald700,
                      labelColor: AppColors.emerald600,
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 16),

            // Assigned Sows — small "Assign Sow(s)" pill beside the section
            // label (a real button, not a giant full-width one), then
            // compact sow cards matching the Caretaker Sow Management
            // card language (tag / breed / status dot) instead of pink
            // chips.
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    const Icon(Icons.savings_rounded, size: 14, color: AppColors.neutral400),
                    const SizedBox(width: 6),
                    Text(
                      context.t('assignedSowsLabel').toUpperCase(),
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.4,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ],
                ),
                TextButton.icon(
                  onPressed: busy ? null : onAssignSows,
                  style: TextButton.styleFrom(
                    backgroundColor: AppColors.emerald50,
                    foregroundColor: AppColors.emerald700,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                      side: const BorderSide(color: AppColors.emerald200),
                    ),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  icon: const Icon(Icons.person_add_alt_1_rounded, size: 15),
                  label: Text(
                    context.t('assignSows'),
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (assignedSows.isEmpty)
              Text(
                context.t('noSowsAssignedTitle'),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
              )
            else
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final sow in assignedSows) _SowMiniCard(sow: sow),
                ],
              ),

            const SizedBox(height: 14),
            const Divider(height: 1, color: AppColors.neutral100),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: FilledButton.tonalIcon(
                    onPressed: busy ? null : onAssignTask,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.neutral100,
                      foregroundColor: AppColors.neutral600,
                    ),
                    icon: const Icon(Icons.assignment_rounded, size: 16),
                    label: Text(
                      context.t('assignTaskButton'),
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton.tonalIcon(
                    onPressed: busy ? null : onCreateTask,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.emerald50,
                      foregroundColor: AppColors.emerald700,
                    ),
                    icon: const Icon(Icons.add, size: 16),
                    label: Text(
                      context.t('newTaskButton'),
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                  ),
                ),
              ],
            ),

            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: onViewDetails,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(context.t('viewFullDetails')),
                    const SizedBox(width: 4),
                    const Icon(Icons.chevron_right, size: 16),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 4),
            SizedBox(
              width: double.infinity,
              child: TextButton.icon(
                onPressed: busy ? null : onRemove,
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.red600,
                ),
                icon: const Icon(Icons.person_remove_rounded, size: 16),
                label: Text(context.t('removeCaretaker')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ActiveBadge extends StatelessWidget {
  const _ActiveBadge();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        context.t('activeChip'),
        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.emerald700),
      ),
    );
  }
}

/// One cell of the unified stat row — icon above a bold value above a small
/// label, all centered. Matches Web's `CaretakerMetricsRow` cells (icon +
/// value + label, status color only on Overdue>0/Completed).
class _StatCell extends StatelessWidget {
  const _StatCell({
    required this.icon,
    required this.value,
    required this.label,
    this.iconColor = AppColors.neutral400,
    this.valueColor = AppColors.neutral900,
    this.labelColor = AppColors.neutral500,
  });

  final IconData icon;
  final String value;
  final String label;
  final Color iconColor;
  final Color valueColor;
  final Color labelColor;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
      child: Column(
        children: [
          Icon(icon, size: 16, color: iconColor),
          const SizedBox(height: 4),
          Text(value, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: valueColor)),
          const SizedBox(height: 2),
          Text(
            label,
            textAlign: TextAlign.center,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 10, color: labelColor),
          ),
        ],
      ),
    );
  }
}

/// Hairline vertical separator between stat cells — the same "divide-x"
/// treatment Web uses instead of four separate colored boxes.
class _StatDivider extends StatelessWidget {
  const _StatDivider();

  @override
  Widget build(BuildContext context) {
    return const SizedBox(
      height: 44,
      child: VerticalDivider(width: 1, thickness: 1, color: AppColors.neutral200),
    );
  }
}

/// Compact assigned-sow card — tag / breed / status dot, matching
/// `CaretakerSowListCard`'s visual language (not a pink-dominant chip).
class _SowMiniCard extends StatelessWidget {
  const _SowMiniCard({required this.sow});

  final Sow sow;

  @override
  Widget build(BuildContext context) {
    final inGestation = sow.isInGestation;
    final statusColor = inGestation ? AppColors.emerald500 : AppColors.blue500;
    final statusTextColor = inGestation ? AppColors.emerald600 : AppColors.blue600;
    return Container(
      width: 150,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            sow.tagId,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.neutral900),
          ),
          Text(
            sow.breed.isEmpty ? '—' : sow.breed,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
          ),
          const SizedBox(height: 4),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 6,
                height: 6,
                decoration: BoxDecoration(color: statusColor, shape: BoxShape.circle),
              ),
              const SizedBox(width: 5),
              Text(
                context.t(inGestation ? 'inGestation' : 'openStatus'),
                style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: statusTextColor),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CardShell extends StatelessWidget {
  const _CardShell({required this.child, this.borderColor = AppColors.neutral100});

  final Widget child;
  final Color borderColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      child: child,
    );
  }
}

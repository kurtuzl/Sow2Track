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
                child: const Icon(Icons.mail_outline, size: 20, color: AppColors.amber700),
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

/// Figma `Caretaker.tsx`'s Team Members card — avatar initial, a 3-stat
/// grid (Assigned Sows / Active Tasks / Completed), a bordered Farrowing
/// Access row, colored "Assign Task"/"New Task" pills, assigned-sow tags,
/// and a "View Full Details" footer that pushes the detail screen. The old
/// inline Approve/Decline leave banner is gone — the banner now just links
/// to the review sheet ([onReviewLeaveRequest]), matching the separate
/// Leave Requests section this redesign adds above Team Members.
class ActiveCaretakerCard extends StatelessWidget {
  const ActiveCaretakerCard({
    super.key,
    required this.caretaker,
    required this.busy,
    required this.assignedSows,
    required this.activeTaskCount,
    required this.completedTaskCount,
    required this.onToggleFarrowingAccess,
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
  final int completedTaskCount;

  final ValueChanged<bool> onToggleFarrowingAccess;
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
                    const Icon(Icons.error_outline, size: 16, color: AppColors.amber700),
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
                  decoration: const BoxDecoration(color: AppColors.emerald100, shape: BoxShape.circle),
                  alignment: Alignment.center,
                  child: Text(
                    caretaker.name.isNotEmpty ? caretaker.name[0].toUpperCase() : '?',
                    style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AppColors.emerald700),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        caretaker.name,
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        caretaker.email,
                        style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                      ),
                      const SizedBox(height: 4),
                      const _ActiveBadge(),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: busy ? null : onRemove,
                  icon: const Icon(Icons.person_remove_outlined, color: AppColors.red600),
                  tooltip: context.t('removeCaretaker'),
                ),
              ],
            ),

            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _StatBlock(
                    value: '${assignedSows.length}',
                    label: context.t('assignedSowsLabel'),
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _StatBlock(
                    value: '$activeTaskCount',
                    label: context.t('activeTasksLabel'),
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _StatBlock(
                    value: '$completedTaskCount',
                    label: context.t('completedLabel'),
                    color: AppColors.emerald600,
                  ),
                ),
              ],
            ),

            const SizedBox(height: 16),
            const Divider(height: 1, color: AppColors.neutral100),
            const SizedBox(height: 12),
            Row(
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: caretaker.farrowingAccess ? AppColors.blue50 : AppColors.neutral100,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: Icon(
                    Icons.child_friendly_outlined,
                    size: 18,
                    color: caretaker.farrowingAccess ? AppColors.blue600 : AppColors.neutral400,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.t('farrowingAccessLabel'),
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                      ),
                      Text(
                        caretaker.farrowingAccess
                            ? context.t('canRecordFarrowing')
                            : context.t('cannotRecordFarrowing'),
                        style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                      ),
                    ],
                  ),
                ),
                Switch(
                  value: caretaker.farrowingAccess,
                  onChanged: busy ? null : onToggleFarrowingAccess,
                  activeThumbColor: AppColors.emerald600,
                ),
              ],
            ),

            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: FilledButton.tonalIcon(
                    onPressed: busy ? null : onAssignTask,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.purple50,
                      foregroundColor: AppColors.purple700,
                    ),
                    icon: const Icon(Icons.assignment_outlined, size: 16),
                    label: Text(context.t('assignTaskButton')),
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
                    label: Text(context.t('newTaskButton')),
                  ),
                ),
              ],
            ),

            if (assignedSows.isNotEmpty) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              Text(
                context.t('assignedSowsLabel'),
                style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final sow in assignedSows)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: AppColors.pink50,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: AppColors.pink100),
                      ),
                      child: Text(
                        sow.tagId,
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.pink700),
                      ),
                    ),
                ],
              ),
            ],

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

class _StatBlock extends StatelessWidget {
  const _StatBlock({required this.value, required this.label, required this.color});

  final String value;
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(value, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: color)),
          Text(label, style: const TextStyle(fontSize: 11, color: AppColors.neutral500)),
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

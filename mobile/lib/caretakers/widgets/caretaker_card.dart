import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';

String _formatDateTime(DateTime? value) {
  if (value == null) return '';
  return DateFormat('MM/dd/yyyy').format(value.toLocal());
}

/// One row in the "Pending Invitations" section — email, a "Pending" chip,
/// the invited date, and Resend / Cancel actions.
class PendingCaretakerCard extends StatelessWidget {
  const PendingCaretakerCard({
    super.key,
    required this.caretaker,
    required this.busy,
    required this.onResend,
    required this.onCancel,
    required this.onCreateTask,
    required this.onAssignTask,
  });

  final Caretaker caretaker;
  final bool busy;
  final VoidCallback onResend;
  final VoidCallback onCancel;
  final VoidCallback onCreateTask;
  final VoidCallback onAssignTask;

  @override
  Widget build(BuildContext context) {
    return _CardShell(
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
                      caretaker.email,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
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
              const _StatusChip(
                label: 'pendingChip',
                foreground: AppColors.amber700,
                background: AppColors.amber50,
                border: AppColors.amber200,
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onCreateTask,
                  child: Text(context.t('createTaskForCaretaker')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onAssignTask,
                  child: Text(context.t('assignTaskButton')),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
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

/// One row in the "Team Members" section — email, an "Active" chip, a
/// farrowing-access switch, and Remove / Create Task / Assign Task actions.
/// Realistically always empty this phase (no caretaker can reach "active"
/// yet), but built correctly regardless.
class ActiveCaretakerCard extends StatelessWidget {
  const ActiveCaretakerCard({
    super.key,
    required this.caretaker,
    required this.busy,
    required this.assignedSowCount,
    required this.onToggleFarrowingAccess,
    required this.onRemove,
    required this.onCreateTask,
    required this.onAssignTask,
    required this.onAssignSows,
    this.onApproveLeave,
    this.onDeclineLeave,
  });

  final Caretaker caretaker;
  final bool busy;

  /// Non-archived sows currently assigned to this caretaker. Only shown on
  /// the active card — sow assignment is not offered to pending caretakers.
  final int assignedSowCount;

  final ValueChanged<bool> onToggleFarrowingAccess;
  final VoidCallback onRemove;
  final VoidCallback onCreateTask;
  final VoidCallback onAssignTask;
  final VoidCallback onAssignSows;

  /// Phase 9 — only called when [caretaker] has a pending leave request.
  /// Approving reuses the existing removal action ([onRemove]'s controller
  /// method); this callback is a distinct, differently-labelled trigger for
  /// the same outcome so the card can show "Approve" instead of "Remove"
  /// while a request is pending.
  final VoidCallback? onApproveLeave;
  final VoidCallback? onDeclineLeave;

  @override
  Widget build(BuildContext context) {
    return _CardShell(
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
                      caretaker.email,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    if (caretaker.joinedAt != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        context.t('joinedOnLabel',
                            {'date': _formatDateTime(caretaker.joinedAt)}),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const _StatusChip(
                label: 'activeChip',
                foreground: AppColors.emerald700,
                background: AppColors.emerald50,
                border: AppColors.emerald200,
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Text(
                  context.t('farrowingAccessLabel'),
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: AppColors.neutral700,
                  ),
                ),
              ),
              Switch(
                value: caretaker.farrowingAccess,
                onChanged: busy ? null : onToggleFarrowingAccess,
                activeThumbColor: AppColors.emerald600,
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            context.t('assignedSowsCount', {'n': assignedSowCount}),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          if (caretaker.leaveRequest?.isPending ?? false) ...[
            const SizedBox(height: 12),
            _PendingLeaveBanner(
              busy: busy,
              onApprove: onApproveLeave,
              onDecline: onDeclineLeave,
            ),
          ],
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onCreateTask,
                  child: Text(context.t('createTaskForCaretaker')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onAssignTask,
                  child: Text(context.t('assignTaskButton')),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: busy ? null : onAssignSows,
              child: Text(context.t('assignSows')),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.red600,
                side: const BorderSide(color: AppColors.red200),
              ),
              onPressed: busy ? null : onRemove,
              child: Text(context.t('removeCaretaker')),
            ),
          ),
        ],
      ),
    );
  }
}

/// Phase 9 — the amber "wants to leave the farm" banner + Approve/Decline
/// row shown on an active caretaker's card while their leave request is
/// pending.
class _PendingLeaveBanner extends StatelessWidget {
  const _PendingLeaveBanner({
    required this.busy,
    required this.onApprove,
    required this.onDecline,
  });

  final bool busy;
  final VoidCallback? onApprove;
  final VoidCallback? onDecline;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.info_outline, size: 16, color: AppColors.amber700),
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
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.neutral700,
                    side: const BorderSide(color: AppColors.neutral300),
                  ),
                  onPressed: busy ? null : onDecline,
                  child: Text(context.t('declineButton')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.emerald700,
                    side: const BorderSide(color: AppColors.emerald600),
                  ),
                  onPressed: busy ? null : onApprove,
                  child: Text(context.t('approveButton')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CardShell extends StatelessWidget {
  const _CardShell({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      child: child,
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({
    required this.label,
    required this.foreground,
    required this.background,
    required this.border,
  });

  final String label;
  final Color foreground;
  final Color background;
  final Color border;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        context.t(label),
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: foreground,
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../shared/widgets/lucide_icons.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../models/caretaker.dart';
import '../../../shared/widgets/farm_icon.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../farm_invitation_screen.dart';

/// Caretaker-only "Farm Membership" section on Settings — Figma Make
/// `Settings.tsx`'s caretaker branch: current farm + role, then either a red
/// "Request to Leave Farm" button, or (while a request is pending) an amber
/// "Leave Request Pending / Waiting for farm owner approval" banner with a
/// "Cancel Request" button. Nothing to reuse from Owner's Settings screen —
/// this section doesn't exist there at all.
class FarmMembershipCard extends StatelessWidget {
  const FarmMembershipCard({
    super.key,
    required this.farmName,
    required this.leaveRequest,
    required this.busy,
    required this.onRequestLeave,
    required this.onCancelRequest,
  });

  final String? farmName;
  final LeaveRequest? leaveRequest;
  final bool busy;
  final VoidCallback onRequestLeave;
  final VoidCallback onCancelRequest;

  @override
  Widget build(BuildContext context) {
    final pending = leaveRequest?.isPending ?? false;

    return Container(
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
            children: [
              const LucideIcon(farmGlyph, size: 20, color: AppColors.emerald600),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  (farmName == null || farmName!.isEmpty)
                      ? context.t('currentFarmLabel')
                      : farmName!,
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral900,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Padding(
            padding: const EdgeInsets.only(left: 30),
            child: Text(
              context.t('caretakerRoleLabel'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ),
          const SizedBox(height: 16),
          if (pending)
            Container(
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
                      const LucideIcon(Lucide.clock, size: 16, color: AppColors.amber700),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              context.t('leaveRequestPendingTitle'),
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.amber700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              context.t('waitingForOwnerApprovalLabel'),
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.amber700,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.red600,
                        side: const BorderSide(color: AppColors.red200),
                      ),
                      onPressed: busy ? null : onCancelRequest,
                      child: Text(context.t('cancelRequestButton')),
                    ),
                  ),
                ],
              ),
            )
          else
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.red600,
                  side: const BorderSide(color: AppColors.red200),
                ),
                onPressed: busy ? null : onRequestLeave,
                child: Text(context.t('requestToLeaveFarmButton')),
              ),
            ),
        ],
      ),
    );
  }
}

/// Farm Membership before joining a farm: "No farm yet · Role: Caretaker"
/// and "Waiting for an invite — your owner must invite {email}". No Request
/// to Leave (nothing to leave yet); a pending invitation shows View
/// Invitation instead.
class NoFarmMembershipCard extends StatelessWidget {
  const NoFarmMembershipCard({super.key});

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    final email = context.watch<AuthController?>()?.user?.email ?? '';
    final invited = record != null && record.status == CaretakerStatus.pending;
    return Container(
      key: const Key('noFarmMembershipCard'),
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
            children: [
              const LucideIcon(farmGlyph, size: 20, color: AppColors.emerald600),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  context.t('njNoFarmYet'),
                  style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Padding(
            padding: const EdgeInsets.only(left: 30),
            child: Text(
              context.t('caretakerRoleLabel'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ),
          const SizedBox(height: 16),
          if (invited)
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: () => showFarmInvitationSheet(context, caretakerId: record.id),
                child: Text(context.t('viewInvitationButton')),
              ),
            )
          else
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.amber50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.amber200),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const LucideIcon(Lucide.mail, size: 16, color: AppColors.amber700),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('njWaitingInvite'),
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.amber700),
                        ),
                        if (email.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(
                            context.t('njOwnerMustInvite', {'email': email}),
                            style: const TextStyle(fontSize: 12, color: AppColors.amber700),
                          ),
                        ],
                      ],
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

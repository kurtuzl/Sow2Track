import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/snack.dart';
import '../../state/caretaker_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Figma `Caretaker.tsx`'s Leave Request review sheet — replaces the old
/// inline Approve/Decline banner on the caretaker's own card. Shows the
/// caretaker's assigned-sow/active-task counts (red-tinted when nonzero) and
/// a warning, then Decline/Approve. Approve keeps this app's existing
/// confirm-dialog step (same as the old inline banner); Decline acts
/// directly, matching the existing `declineLeaveRequest` behavior — no new
/// backend call, both reuse `CaretakerController`.
Future<void> openLeaveRequestReviewSheet(
  BuildContext context, {
  required Caretaker caretaker,
  required int assignedSowCount,
  required int activeTaskCount,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('leaveRequestReviewTitle'),
    child: _LeaveRequestReviewBody(
      caretaker: caretaker,
      assignedSowCount: assignedSowCount,
      activeTaskCount: activeTaskCount,
    ),
  );
}

class _LeaveRequestReviewBody extends StatefulWidget {
  const _LeaveRequestReviewBody({
    required this.caretaker,
    required this.assignedSowCount,
    required this.activeTaskCount,
  });

  final Caretaker caretaker;
  final int assignedSowCount;
  final int activeTaskCount;

  @override
  State<_LeaveRequestReviewBody> createState() => _LeaveRequestReviewBodyState();
}

class _LeaveRequestReviewBodyState extends State<_LeaveRequestReviewBody> {
  bool _submitting = false;

  Future<void> _approve() async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.userMinus,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('approveLeaveRequestTitle'),
      message: context.tRead('approveLeaveRequestWarning', {'email': widget.caretaker.email}),
      confirmLabel: context.tRead('approveButton'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _submitting = true);
    try {
      // Approving IS the existing removal action — it already unassigns
      // every task/sow and deletes the relationship, a superset of what
      // "leaving" requires. Matches the pre-redesign inline banner exactly.
      await context.read<CaretakerController>().remove(widget.caretaker.id);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('leaveRequestApprovedMessage'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _submitting = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _decline() async {
    setState(() => _submitting = true);
    try {
      await context.read<CaretakerController>().declineLeaveRequest(widget.caretaker.id);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('leaveRequestDeclinedMessage'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _submitting = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final caretaker = widget.caretaker;
    final hasRisk = widget.assignedSowCount > 0 || widget.activeTaskCount > 0;
    final requestedAt = caretaker.leaveRequest?.requestedAt;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: const BoxDecoration(color: AppColors.emerald100, shape: BoxShape.circle),
              alignment: Alignment.center,
              child: Text(
                caretaker.name.isNotEmpty ? caretaker.name[0].toUpperCase() : '?',
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                  color: AppColors.emerald700,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    caretaker.name,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    context.t('leaveRequestRoleLabel'),
                    style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 20),
        Row(
          children: [
            Expanded(
              child: _StatBox(
                value: '${widget.assignedSowCount}',
                label: context.t('assignedSowsLabel'),
                emphasize: widget.assignedSowCount > 0,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _StatBox(
                value: '${widget.activeTaskCount}',
                label: context.t('activeTasksLabel'),
                emphasize: widget.activeTaskCount > 0,
              ),
            ),
          ],
        ),
        if (requestedAt != null) ...[
          const SizedBox(height: 12),
          Text(
            context.t('requestedOnLabel', {'date': DateFormat('MM/dd/yyyy').format(requestedAt.toLocal())}),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ],
        if (hasRisk) ...[
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.red50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.red200),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const LucideIcon(Lucide.circleAlert, size: 16, color: AppColors.red600),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    context.t('leaveRequestWarningText', {
                      'name': caretaker.name,
                      'sows': widget.assignedSowCount,
                      'tasks': widget.activeTaskCount,
                    }),
                    style: const TextStyle(fontSize: 12, color: AppColors.red700, height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.amber50,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.amber200),
          ),
          child: Text(
            context.t('leaveRequestApproveNoticeText', {'name': caretaker.name}),
            style: const TextStyle(fontSize: 12, color: AppColors.amber700, height: 1.4),
          ),
        ),
        const SizedBox(height: 20),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _submitting ? null : _decline,
                child: Text(context.t('declineButton')),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: FilledButton(
                style: FilledButton.styleFrom(backgroundColor: AppColors.emerald600),
                onPressed: _submitting ? null : _approve,
                child: Text(context.t('approveButton')),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _StatBox extends StatelessWidget {
  const _StatBox({required this.value, required this.label, required this.emphasize});

  final String value;
  final String label;
  final bool emphasize;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: emphasize ? AppColors.red50 : AppColors.neutral100,
        borderRadius: BorderRadius.circular(16),
        border: emphasize ? Border.all(color: AppColors.red200) : null,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w700,
              color: emphasize ? AppColors.red700 : AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: emphasize ? FontWeight.w600 : FontWeight.normal,
              color: emphasize ? AppColors.red600 : AppColors.neutral600,
            ),
          ),
        ],
      ),
    );
  }
}

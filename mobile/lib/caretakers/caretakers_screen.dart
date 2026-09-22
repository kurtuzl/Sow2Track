import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/caretaker.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/caretaker_controller.dart';
import '../state/sow_controller.dart';
import 'sheets/assign_existing_task_sheet.dart';
import 'sheets/assign_sows_sheet.dart';
import 'sheets/create_task_for_caretaker_sheet.dart';
import 'sheets/invite_caretaker_sheet.dart';
import 'widgets/caretaker_card.dart';

/// Owner-side Caretaker management — invite, view pending invitations, resend,
/// cancel, view team members (active caretakers), toggle farrowing access,
/// remove, and create/assign tasks for a caretaker. Real data via
/// `/api/caretakers` (Owner-only backend). No caretaker will realistically
/// ever reach "active" this phase (no Caretaker-side accept flow yet — a
/// later, deferred phase), so the Team Members section will usually be empty;
/// that's expected, not a bug.
class CaretakersScreen extends StatefulWidget {
  const CaretakersScreen({super.key});

  @override
  State<CaretakersScreen> createState() => _CaretakersScreenState();
}

class _CaretakersScreenState extends State<CaretakersScreen> {
  final Set<String> _busy = {};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
      final sows = context.read<SowController>();
      if (!sows.initialised) sows.load();
    });
  }

  Future<void> _resend(CaretakerController c, Caretaker caretaker) async {
    setState(() => _busy.add(caretaker.id));
    try {
      await c.resend(caretaker.id);
      if (mounted) {
        showSnack(
          context,
          context.tRead('invitationResentMessage', {'email': caretaker.email}),
        );
      }
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(caretaker.id));
    }
  }

  Future<void> _cancel(CaretakerController c, Caretaker caretaker) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Icons.close,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('cancelInvitationTitle'),
      message: context.tRead('cancelInvitationWarning', {'email': caretaker.email}),
      confirmLabel: context.tRead('cancelInvitation'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _busy.add(caretaker.id));
    try {
      await c.remove(caretaker.id);
      if (mounted) showSnack(context, context.tRead('invitationCancelledMessage'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(caretaker.id));
    }
  }

  Future<void> _remove(CaretakerController c, Caretaker caretaker) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Icons.person_remove_outlined,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('removeCaretakerTitle'),
      message: context.tRead('removeCaretakerWarning', {'email': caretaker.email}),
      confirmLabel: context.tRead('removeCaretaker'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _busy.add(caretaker.id));
    try {
      await c.remove(caretaker.id);
      if (mounted) showSnack(context, context.tRead('caretakerRemovedMessage'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(caretaker.id));
    }
  }

  Future<void> _approveLeave(CaretakerController c, Caretaker caretaker) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Icons.person_remove_outlined,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('approveLeaveRequestTitle'),
      message: context.tRead('approveLeaveRequestWarning', {'email': caretaker.email}),
      confirmLabel: context.tRead('approveButton'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _busy.add(caretaker.id));
    try {
      // Approving IS the existing removal action — it already unassigns
      // every task/sow and deletes the relationship, a superset of what
      // "leaving" requires.
      await c.remove(caretaker.id);
      if (mounted) showSnack(context, context.tRead('leaveRequestApprovedMessage'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(caretaker.id));
    }
  }

  Future<void> _declineLeave(CaretakerController c, Caretaker caretaker) async {
    setState(() => _busy.add(caretaker.id));
    try {
      await c.declineLeaveRequest(caretaker.id);
      if (mounted) showSnack(context, context.tRead('leaveRequestDeclinedMessage'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(caretaker.id));
    }
  }

  Future<void> _toggleFarrowingAccess(
    CaretakerController c,
    Caretaker caretaker,
    bool value,
  ) async {
    setState(() => _busy.add(caretaker.id));
    try {
      await c.setFarrowingAccess(caretaker.id, value);
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(caretaker.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<CaretakerController>();
    final sows = context.watch<SowController>();

    return AppScaffold(
      currentRoute: '/caretaker',
      body: RefreshIndicator(
        onRefresh: () => c.load(silent: true),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Header(controller: c),
            _body(c, sows),
          ],
        ),
      ),
    );
  }

  int _assignedSowCount(SowController sows, Caretaker caretaker) => sows.sows
      .where((s) => !s.archived && s.assignedTo == caretaker.id)
      .length;

  Widget _body(CaretakerController c, SowController sows) {
    if (!c.initialised && c.status == CaretakerLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == CaretakerLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? context.t('couldNotLoadCaretakers'),
          onRetry: c.load,
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _SectionTitle(context.t('pendingInvitationsTitle')),
          const SizedBox(height: 12),
          if (c.pending.isEmpty)
            _EmptyState(
              title: context.t('noPendingInvitationsTitle'),
              subtitle: context.t('noPendingInvitationsDesc'),
            )
          else
            for (final caretaker in c.pending) ...[
              PendingCaretakerCard(
                caretaker: caretaker,
                busy: _busy.contains(caretaker.id),
                onResend: () => _resend(c, caretaker),
                onCancel: () => _cancel(c, caretaker),
                onCreateTask: () =>
                    openCreateTaskForCaretakerSheet(context, caretaker),
                onAssignTask: () =>
                    openAssignExistingTaskSheet(context, caretaker),
              ),
              const SizedBox(height: 12),
            ],
          const SizedBox(height: 20),
          _SectionTitle(context.t('teamMembersTitle')),
          const SizedBox(height: 12),
          if (c.active.isEmpty)
            _EmptyState(
              title: context.t('noTeamMembersTitle'),
              subtitle: context.t('noTeamMembersDesc'),
            )
          else
            for (final caretaker in c.active) ...[
              ActiveCaretakerCard(
                caretaker: caretaker,
                busy: _busy.contains(caretaker.id),
                assignedSowCount: _assignedSowCount(sows, caretaker),
                onToggleFarrowingAccess: (v) =>
                    _toggleFarrowingAccess(c, caretaker, v),
                onRemove: () => _remove(c, caretaker),
                onCreateTask: () =>
                    openCreateTaskForCaretakerSheet(context, caretaker),
                onAssignTask: () =>
                    openAssignExistingTaskSheet(context, caretaker),
                onAssignSows: () => openAssignSowsSheet(context, caretaker),
                onApproveLeave: () => _approveLeave(c, caretaker),
                onDeclineLeave: () => _declineLeave(c, caretaker),
              ),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.controller});

  final CaretakerController controller;

  @override
  Widget build(BuildContext context) {
    final c = controller;
    final subtitle = c.initialised
        ? context.t('caretakerSubtitle', {
            'pending': c.pending.length,
            'active': c.active.length,
          })
        : ' ';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 20),
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t('navCaretaker'),
                  style: const TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              minimumSize: Size.zero,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
            ),
            onPressed: () => openInviteCaretakerSheet(context),
            icon: const Icon(Icons.person_add_alt_1, size: 16),
            label: Text(context.t('inviteCaretaker')),
          ),
        ],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(
          fontSize: 16,
          fontWeight: FontWeight.w700,
          color: AppColors.neutral900,
        ),
      );
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        children: [
          const Icon(Icons.group_outlined, size: 40, color: AppColors.neutral300),
          const SizedBox(height: 12),
          Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.red700),
          ),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
        ],
      ),
    );
  }
}

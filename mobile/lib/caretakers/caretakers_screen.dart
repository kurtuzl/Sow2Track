import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/caretaker.dart';
import '../models/notification.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/auth_controller.dart';
import '../state/caretaker_controller.dart';
import '../state/farm_controller.dart';
import '../state/health_assessment_controller.dart';
import '../state/notification_controller.dart';
import '../state/sow_controller.dart';
import '../state/task_controller.dart';
import 'caretaker_detail_screen.dart';
import 'sheets/assign_existing_task_sheet.dart';
import 'sheets/assign_sows_sheet.dart';
import 'sheets/create_task_for_caretaker_sheet.dart';
import 'sheets/invite_caretaker_sheet.dart';
import 'sheets/leave_request_review_sheet.dart';
import 'widgets/caretaker_card.dart';
import 'widgets/leave_request_card.dart';
import 'widgets/recent_activity_card.dart';
import '../shared/widgets/lucide_icons.dart';

/// Owner-side Caretaker management — Figma `Caretaker.tsx`'s structure:
/// Header -> Recent Activity -> Pending Invitations (hidden when empty) ->
/// Leave Requests (hidden when empty) -> Team Members. Real data via
/// `/api/caretakers` (Owner-only backend); Recent Activity and Leave
/// Requests are read entirely from data this app already loads elsewhere
/// (notifications, health assessments, sows, tasks) — see
/// `RecentActivityCard` for exactly which fields and why no new backend
/// endpoint was needed.
class CaretakersScreen extends StatefulWidget {
  const CaretakersScreen({super.key, this.launch});

  /// Set when opened from a notification about one caretaker (see
  /// [CaretakerNotificationLaunch]) — opens their details, focused on a task
  /// when given, or their pending leave request review.
  final CaretakerNotificationLaunch? launch;

  @override
  State<CaretakersScreen> createState() => _CaretakersScreenState();
}

class _CaretakersScreenState extends State<CaretakersScreen> {
  final Set<String> _busy = {};
  bool _launchApplied = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
      final sows = context.read<SowController>();
      if (!sows.initialised) sows.load();
      final tasks = context.read<TaskController>();
      if (!tasks.initialised) tasks.load();
      if (!tasks.caretakerManagementInitialised) {
        tasks.loadCaretakerManagement();
      }
      final notifications = context.read<NotificationController>();
      if (!notifications.initialised) notifications.load();
      final assessments = context.read<HealthAssessmentController>();
      if (!assessments.initialised) assessments.load();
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
      icon: Lucide.x,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('cancelInvitationTitle'),
      message: context.tRead('cancelInvitationWarning', {
        'email': caretaker.email,
      }),
      confirmLabel: context.tRead('cancelInvitation'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _busy.add(caretaker.id));
    try {
      await c.remove(caretaker.id);
      if (mounted) {
        showSnack(context, context.tRead('invitationCancelledMessage'));
      }
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(caretaker.id));
    }
  }

  Future<void> _remove(CaretakerController c, Caretaker caretaker) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.userMinus,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('removeCaretakerTitle'),
      message: context.tRead('removeCaretakerWarning', {
        'email': caretaker.email,
      }),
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

  void _openDetail(Caretaker caretaker, {String? focusTaskId}) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => CaretakerDetailScreen(
          caretakerId: caretaker.id,
          focusTaskId: focusTaskId,
        ),
      ),
    );
  }

  /// Applies [CaretakersScreen.launch] once everything it needs has loaded.
  void _maybeApplyLaunch(
    CaretakerController c,
    SowController sows,
    TaskController tasks,
  ) {
    final launch = widget.launch;
    if (launch == null || _launchApplied) return;
    if (!c.initialised ||
        !sows.initialised ||
        !tasks.caretakerManagementInitialised) {
      return;
    }
    _launchApplied = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      Caretaker? target;
      for (final caretaker in c.active) {
        if (caretaker.id == launch.caretakerId) target = caretaker;
      }
      if (target == null) {
        showSnack(
          context,
          context.tRead('caretakerNoLongerAvailable'),
          isError: true,
        );
      } else if (launch.reviewLeave &&
          (target.leaveRequest?.isPending ?? false)) {
        openLeaveRequestReviewSheet(
          context,
          caretaker: target,
          assignedSowCount: _assignedSowCount(sows, target),
          activeTaskCount: _activeTaskCount(tasks, target),
        );
      } else {
        if (launch.reviewLeave) {
          showSnack(context, context.tRead('leaveRequestNoLongerPending'));
        }
        _openDetail(target, focusTaskId: launch.taskId);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<CaretakerController>();
    final sows = context.watch<SowController>();
    final tasks = context.watch<TaskController>();
    final notifications = context.watch<NotificationController>();
    _maybeApplyLaunch(c, sows, tasks);
    final assessments = context.watch<HealthAssessmentController>();
    final ownerUid = context.watch<AuthController>().user?.uid;

    return AppScaffold(
      currentRoute: '/caretaker',
      body: RefreshIndicator(
        onRefresh: () => Future.wait([
          c.load(silent: true),
          tasks.loadCaretakerManagement(silent: true),
        ]),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Header(controller: c),
            _body(c, sows, tasks, notifications, assessments, ownerUid),
          ],
        ),
      ),
    );
  }

  int _assignedSowCount(SowController sows, Caretaker caretaker) => sows.sows
      .where((s) => !s.archived && s.assignedTo == caretaker.id)
      .length;

  int _activeTaskCount(TaskController tasks, Caretaker caretaker) => tasks
      .caretakerManagementTasks
      .where((t) => t.assignedTo == caretaker.id && !t.completed)
      .length;

  int _completedTaskCount(TaskController tasks, Caretaker caretaker) => tasks
      .caretakerManagementTasks
      .where((t) => t.assignedTo == caretaker.id && t.completed)
      .length;

  /// Same overdue definition used inline by `_ActiveTaskTile` on the detail
  /// screen (active task whose due date is before today, date-only
  /// comparison) — duplicated here as an aggregate count for the card's
  /// stat row.
  int _overdueTaskCount(TaskController tasks, Caretaker caretaker) {
    final today = DateTime.now();
    final todayDateOnly = DateTime(today.year, today.month, today.day);
    return tasks.caretakerManagementTasks.where((t) {
      if (t.assignedTo != caretaker.id || t.completed) return false;
      final due = DateTime.tryParse(t.dueDate);
      if (due == null) return false;
      return DateTime(due.year, due.month, due.day).isBefore(todayDateOnly);
    }).length;
  }

  Widget _body(
    CaretakerController c,
    SowController sows,
    TaskController tasks,
    NotificationController notifications,
    HealthAssessmentController assessments,
    String? ownerUid,
  ) {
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

    final leaveRequests = c.active
        .where((cr) => cr.leaveRequest?.isPending ?? false)
        .toList();

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          RecentActivityCard(
            notifications: notifications.notifications,
            healthAssessments: assessments.assessments,
            ownerUid: ownerUid,
          ),
          if (c.pending.isNotEmpty) ...[
            const SizedBox(height: 20),
            _SectionTitle(context.t('pendingInvitationsTitle')),
            const SizedBox(height: 12),
            for (final caretaker in c.pending) ...[
              PendingCaretakerCard(
                caretaker: caretaker,
                busy: _busy.contains(caretaker.id),
                farmName:
                    context.watch<FarmController>().currentFarm?.name ?? '',
                onResend: () => _resend(c, caretaker),
                onCancel: () => _cancel(c, caretaker),
              ),
              const SizedBox(height: 12),
            ],
          ],
          if (leaveRequests.isNotEmpty) ...[
            const SizedBox(height: 20),
            _SectionTitle(context.t('leaveRequestsTitle')),
            const SizedBox(height: 12),
            for (final caretaker in leaveRequests) ...[
              LeaveRequestCard(
                caretaker: caretaker,
                assignedSowCount: _assignedSowCount(sows, caretaker),
                activeTaskCount: _activeTaskCount(tasks, caretaker),
                onView: () => openLeaveRequestReviewSheet(
                  context,
                  caretaker: caretaker,
                  assignedSowCount: _assignedSowCount(sows, caretaker),
                  activeTaskCount: _activeTaskCount(tasks, caretaker),
                ),
              ),
              const SizedBox(height: 12),
            ],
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
                assignedSows: sows.sows
                    .where((s) => !s.archived && s.assignedTo == caretaker.id)
                    .toList(),
                activeTaskCount: _activeTaskCount(tasks, caretaker),
                overdueTaskCount: _overdueTaskCount(tasks, caretaker),
                completedTaskCount: _completedTaskCount(tasks, caretaker),
                onRemove: () => _remove(c, caretaker),
                onCreateTask: () =>
                    openCreateTaskForCaretakerSheet(context, caretaker),
                onAssignTask: () =>
                    openAssignExistingTaskSheet(context, caretaker),
                onAssignSows: () => openAssignSowsSheet(context, caretaker),
                onViewDetails: () => _openDetail(caretaker),
                onReviewLeaveRequest:
                    (caretaker.leaveRequest?.isPending ?? false)
                    ? () => openLeaveRequestReviewSheet(
                        context,
                        caretaker: caretaker,
                        assignedSowCount: _assignedSowCount(sows, caretaker),
                        activeTaskCount: _activeTaskCount(tasks, caretaker),
                      )
                    : null,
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
                  style: const TextStyle(
                    fontSize: 14,
                    color: AppColors.neutral600,
                  ),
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
              textStyle: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w500,
              ),
            ),
            onPressed: () => openInviteCaretakerSheet(context),
            icon: const LucideIcon(Lucide.userPlus, size: 16),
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
          const LucideIcon(
            Lucide.users,
            size: 40,
            color: AppColors.neutral300,
          ),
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
          OutlinedButton(
            onPressed: onRetry,
            child: Text(context.t('tryAgain')),
          ),
        ],
      ),
    );
  }
}

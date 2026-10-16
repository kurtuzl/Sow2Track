import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../models/notification.dart';
import '../state/notification_controller.dart';

/// Phase 4 — in-app Notification Center. Opens as a bottom sheet from the
/// app bar's bell (see `shared/widgets/app_scaffold.dart`). Mirrors the Web
/// Notification Center (`web/src/components/notifications/`): same four
/// types, same lazy/on-demand refresh (no push, no background scheduler).
Future<void> openNotificationCenterSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.6),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _NotificationCenterSheet(),
  );
}

class _NotificationCenterSheet extends StatefulWidget {
  const _NotificationCenterSheet();

  @override
  State<_NotificationCenterSheet> createState() =>
      _NotificationCenterSheetState();
}

class _NotificationCenterSheetState extends State<_NotificationCenterSheet> {
  @override
  void initState() {
    super.initState();
    // Every open re-fetches — this IS the "on-demand" generation trigger
    // (Phase 4 has no scheduler), matching the Web panel's onClick refresh.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<NotificationController>().load(silent: true);
    });
  }

  static const _careRoute = '/sow-condition#vaccination';

  String? _routeFor(AppNotification notification) {
    switch (notification.type) {
      // A caretaker changed care: that sow's Vaccination tab.
      case AppNotificationType.careUpdatedByCaretaker:
        return _careRoute;
      // Caretaker-facing only — unreachable here.
      case AppNotificationType.carePlanningChanged:
        return null;
      // Heat checks: Home's Awaiting Confirmation, where they're recorded.
      case AppNotificationType.heatCheckDue:
      case AppNotificationType.secondHeatCheckDue:
      case AppNotificationType.heatCheckRecorded:
        return '/';
      case AppNotificationType.heatCheckLastDay:
      case AppNotificationType.pregnancyDecisionDue:
        return '/';
      case AppNotificationType.pregnancyConfirmedByCaretaker:
      case AppNotificationType.breedingUnsuccessfulByCaretaker:
        return notification.sowId != null ? '/sow/${notification.sowId}' : '/';
      // Caretaker-facing only — unreachable here.
      case AppNotificationType.pregnancyDecisionChanged:
        return null;
      // My own plan: my Tasks screen, that plan highlighted.
      case AppNotificationType.careDue:
      case AppNotificationType.careOverdue:
        return '/tasks';
      case AppNotificationType.farrowingReminder:
      case AppNotificationType.farrowingRecorded:
        return notification.sowId != null ? '/sow/${notification.sowId}' : '/';
      case AppNotificationType.sowAttention:
        return '/sow-condition';
      case AppNotificationType.taskReminder:
      case AppNotificationType.taskOverdue:
      case AppNotificationType.taskCompleted:
      case AppNotificationType.taskReopened:
      case AppNotificationType.taskCreated:
      case AppNotificationType.taskEdited:
      case AppNotificationType.taskDeleted:
        return '/tasks';
      case AppNotificationType.healthAssessmentCreated:
      // Batch 3 — the Caretaker made a meaningful edit to a health
      // assessment. Same destination as healthAssessmentCreated above.
      case AppNotificationType.healthAssessmentUpdated:
        return '/sow-condition';
      case AppNotificationType.caretakerJoined:
      case AppNotificationType.invitationDeclined:
      case AppNotificationType.caretakerLeaveRequested:
        return '/caretaker';
      // taskAssigned/farmInvitation/taskCompletedByOwner/taskEditedByOwner/
      // taskDeletedByOwner/sowAssigned/taskReopenedByOwner/taskUnassigned/
      // sowUnassigned/farrowingRecordedByOwner/
      // healthAssessmentCreatedByOwner/leaveRequestDeclined only ever appear
      // in a Caretaker's own notification list (GET /api/notifications/mine),
      // never an Owner's — unreachable here in practice, but the switch must
      // stay exhaustive.
      case AppNotificationType.taskAssigned:
      case AppNotificationType.taskCompletedByOwner:
      case AppNotificationType.taskEditedByOwner:
      case AppNotificationType.taskDeletedByOwner:
      case AppNotificationType.sowAssigned:
      case AppNotificationType.farmInvitation:
      case AppNotificationType.taskReopenedByOwner:
      case AppNotificationType.taskUnassigned:
      case AppNotificationType.sowUnassigned:
      case AppNotificationType.farrowingHandedOver:
      case AppNotificationType.farrowingTakenBack:
      case AppNotificationType.farrowingRecordedByOwner:
      case AppNotificationType.healthAssessmentCreatedByOwner:
      case AppNotificationType.leaveRequestDeclined:
      case AppNotificationType.removedFromFarm:
      case AppNotificationType.breedingRecordedByOwner:
      case AppNotificationType.pregnancyConfirmedByOwner:
      case AppNotificationType.gestationReopenedByOwner:
      case AppNotificationType.breedingRemovedByOwner:
      case AppNotificationType.healthAssessmentUpdatedByOwner:
      case AppNotificationType.healthAssessmentDeletedByOwner:
      case AppNotificationType.breedingUpdatedByOwner:
      case AppNotificationType.breedingUnsuccessfulByOwner:
      case AppNotificationType.rebreedingRecordedByOwner:
      case null:
        return null;
    }
  }

  bool _isTaskNotification(AppNotification notification) {
    switch (notification.type) {
      case AppNotificationType.taskReminder:
      case AppNotificationType.taskOverdue:
      case AppNotificationType.taskCompleted:
      case AppNotificationType.taskReopened:
      case AppNotificationType.taskCreated:
      case AppNotificationType.taskEdited:
      case AppNotificationType.taskDeleted:
        return true;
      default:
        return false;
    }
  }

  /// Mark read (existing optimistic mechanism), close the sheet, then open
  /// the notification's own record:
  /// - tasks → Tasks with [TaskNotificationLaunch] (a caretaker's task is
  ///   forwarded from there to that caretaker's details);
  /// - health → Health focused on the sow, opening the assessment;
  /// - caretakerJoined / caretakerLeaveRequested → that caretaker (or the
  ///   pending leave review);
  /// - farrowing → that sow's details.
  void _onSelect(AppNotification notification) {
    context.read<NotificationController>().markRead(notification.id);
    final route = _routeFor(notification);
    Navigator.of(context).pop();
    if (route == null) return;
    final sowId = notification.sowId;
    final caretakerId = notification.subjectCaretakerId;
    if (route == _careRoute) {
      // A caretaker changed care: that sow's Vaccination tab.
      context.go(
        '/care',
        extra: sowId == null ? null : HealthVaccinationLaunch(sowId: sowId),
      );
    } else if (route.startsWith('/sow/')) {
      context.push(route);
    } else if (route == '/sow-condition' && sowId != null) {
      context.go(
        route,
        extra: HealthNotificationLaunch(
          sowId: sowId,
          assessmentId: notification.healthAssessmentId,
        ),
      );
    } else if (route == '/caretaker' &&
        caretakerId != null &&
        notification.type != AppNotificationType.invitationDeclined) {
      context.go(
        route,
        extra: CaretakerNotificationLaunch(
          caretakerId: caretakerId,
          reviewLeave:
              notification.type == AppNotificationType.caretakerLeaveRequested,
        ),
      );
    } else if (route == '/tasks' &&
        (notification.type == AppNotificationType.careDue ||
            notification.type == AppNotificationType.careOverdue)) {
      context.go(route, extra: CareNotificationLaunch(notification.planId));
    } else if (route == '/tasks' && _isTaskNotification(notification)) {
      // Carries a TaskNotificationLaunch even when taskId is null (the two
      // "deleted" types never have one) — TasksScreen re-resolves the task's
      // CURRENT completed/overdue state from its own already-loaded list and
      // picks the matching filter tab itself, rather than trusting whatever
      // status the notification implied when it was created, and shows a
      // clear message if the task can't be found at all.
      context.go(route, extra: TaskNotificationLaunch(notification.taskId));
    } else if (route == '/' && _opensAwaiting(notification)) {
      // Heat checks / decide her pregnancy: Home on Awaiting Check.
      context.go(route, extra: AwaitingNotificationLaunch());
    } else {
      context.go(route);
    }
  }

  bool _opensAwaiting(AppNotification n) => switch (n.type) {
    AppNotificationType.heatCheckDue ||
    AppNotificationType.secondHeatCheckDue ||
    AppNotificationType.heatCheckRecorded ||
    AppNotificationType.heatCheckLastDay ||
    AppNotificationType.pregnancyDecisionDue => true,
    _ => false,
  };

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final c = context.watch<NotificationController>();

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.85),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _header(context, c),
          Flexible(child: _body(context, c)),
        ],
      ),
    );
  }

  Widget _header(BuildContext context, NotificationController c) {
    return Container(
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: const EdgeInsets.fromLTRB(20, 16, 8, 12),
      child: Row(
        children: [
          Expanded(
            child: Text(
              context.t('notificationsTitle'),
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
          ),
          if (c.unreadCount > 0)
            TextButton(
              onPressed: () => c.markAllRead(),
              child: Text(context.t('markAllRead')),
            ),
          IconButton(
            onPressed: () => Navigator.of(context).pop(),
            icon: const Icon(
              Icons.close,
              size: 20,
              color: AppColors.neutral600,
            ),
          ),
        ],
      ),
    );
  }

  Widget _body(BuildContext context, NotificationController c) {
    if (c.status == NotificationLoadStatus.loading && !c.initialised) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (c.status == NotificationLoadStatus.error && !c.initialised) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: Text(
          c.error ?? context.t('couldNotLoadNotifications'),
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.red600),
        ),
      );
    }
    if (c.notifications.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 56, horizontal: 24),
        child: Column(
          children: [
            const Icon(
              Icons.notifications_rounded,
              size: 48,
              color: AppColors.neutral300,
            ),
            const SizedBox(height: 12),
            Text(
              context.t('noNotificationsTitle'),
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral700,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              context.t('noNotificationsMessage'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ],
        ),
      );
    }

    return ListView.separated(
      shrinkWrap: true,
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).padding.bottom),
      itemCount: c.notifications.length,
      separatorBuilder: (_, _) =>
          const Divider(height: 1, color: AppColors.neutral100),
      itemBuilder: (context, i) =>
          _NotificationRow(notification: c.notifications[i], onTap: _onSelect),
    );
  }
}

class _NotificationRow extends StatelessWidget {
  const _NotificationRow({required this.notification, required this.onTap});

  final AppNotification notification;
  final ValueChanged<AppNotification> onTap;

  ({IconData icon, Color background, Color foreground}) _style() {
    switch (notification.type) {
      case AppNotificationType.careUpdatedByCaretaker:
        return (
          icon: Icons.vaccines_rounded,
          background: AppColors.teal50,
          foreground: AppColors.teal700,
        );
      case AppNotificationType.carePlanningChanged:
        return (
          icon: Icons.vaccines_rounded,
          background: AppColors.teal50,
          foreground: AppColors.teal700,
        );
      case AppNotificationType.heatCheckDue:
      case AppNotificationType.secondHeatCheckDue:
        return (
          icon: Icons.assignment_turned_in_outlined,
          background: AppColors.blue50,
          foreground: AppColors.blue600,
        );
      case AppNotificationType.heatCheckRecorded:
        return (
          icon: Icons.assignment_turned_in_outlined,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.heatCheckLastDay:
        return (
          icon: Icons.assignment_turned_in_outlined,
          background: AppColors.amber50,
          foreground: AppColors.amber600,
        );
      case AppNotificationType.pregnancyDecisionDue:
        return (
          icon: Icons.assignment_turned_in_outlined,
          background: AppColors.amber50,
          foreground: AppColors.amber600,
        );
      case AppNotificationType.careDue:
        return (
          icon: Icons.vaccines_rounded,
          background: AppColors.pink50,
          foreground: AppColors.pink600,
        );
      case AppNotificationType.careOverdue:
        return (
          icon: Icons.vaccines_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      case AppNotificationType.pregnancyConfirmedByCaretaker:
      case AppNotificationType.breedingUnsuccessfulByCaretaker:
      case AppNotificationType.pregnancyDecisionChanged:
        return (
          icon: Icons.pregnant_woman_rounded,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.farrowingReminder:
        return (
          icon: Icons.savings_rounded,
          background: AppColors.emerald50,
          foreground: AppColors.emerald600,
        );
      case AppNotificationType.taskReminder:
        // Teal, not blue — Task Reminder and Task Completed used to share
        // the exact same blue, distinguishable only by icon shape at a
        // glance. taskEdited keeps blue; this and Completed (below) now each
        // have their own color too.
        return (
          icon: Icons.event_rounded,
          background: AppColors.teal50,
          foreground: AppColors.teal600,
        );
      case AppNotificationType.taskOverdue:
        return (
          icon: Icons.event_busy_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      case AppNotificationType.sowAttention:
        return notification.riskLevel == 'medium'
            ? (
                icon: Icons.monitor_heart_rounded,
                background: AppColors.amber50,
                foreground: AppColors.amber600,
              )
            : (
                icon: Icons.monitor_heart_rounded,
                background: AppColors.red50,
                foreground: AppColors.red600,
              );
      // Phase 11 — Owner-notify-on-Caretaker-action, icons/colors matching
      // the Figma spec exactly (Users/MailX/LogOut/ClipboardList/PiggyBank).
      case AppNotificationType.caretakerJoined:
        return (
          icon: Icons.people_rounded,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.invitationDeclined:
        return (
          // Matches Web's MailX (lucide-react) — a declined/rejected
          // envelope, not a "marked as read" one.
          icon: Icons.unsubscribe_rounded,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.caretakerLeaveRequested:
        return (
          icon: Icons.logout,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.taskCompleted:
        // Emerald (success/done), not blue — see Task Reminder above.
        // Icon matches Web's CheckCircle2 (and this app's own
        // recent_activity_card.dart for the same event).
        return (
          icon: Icons.check_circle_rounded,
          background: AppColors.emerald50,
          foreground: AppColors.emerald600,
        );
      case AppNotificationType.farrowingRecorded:
        return (
          icon: Icons.savings_rounded,
          background: AppColors.pink50,
          foreground: AppColors.pink700,
        );
      // Requirement 17 — the rest of the Caretaker actions that notify the
      // Owner.
      case AppNotificationType.taskReopened:
        return (
          icon: Icons.replay_rounded,
          background: AppColors.amber50,
          foreground: AppColors.amber600,
        );
      case AppNotificationType.taskCreated:
        return (
          icon: Icons.assignment_rounded,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.taskEdited:
        return (
          icon: Icons.edit_rounded,
          background: AppColors.blue50,
          foreground: AppColors.blue600,
        );
      case AppNotificationType.taskDeleted:
        return (
          icon: Icons.delete_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      case AppNotificationType.healthAssessmentCreated:
      case AppNotificationType.healthAssessmentUpdated:
        return (
          icon: Icons.health_and_safety_rounded,
          background: AppColors.emerald50,
          foreground: AppColors.emerald600,
        );
      // taskAssigned/farmInvitation/taskCompletedByOwner/taskEditedByOwner/
      // taskDeletedByOwner/sowAssigned/taskReopenedByOwner/taskUnassigned/
      // sowUnassigned/farrowingRecordedByOwner/
      // healthAssessmentCreatedByOwner/leaveRequestDeclined only ever appear
      // in a Caretaker's own list; unreachable here, but the switch must stay
      // exhaustive.
      case AppNotificationType.taskAssigned:
      case AppNotificationType.taskCompletedByOwner:
      case AppNotificationType.taskEditedByOwner:
      case AppNotificationType.taskDeletedByOwner:
      case AppNotificationType.sowAssigned:
      case AppNotificationType.farmInvitation:
      case AppNotificationType.taskReopenedByOwner:
      case AppNotificationType.taskUnassigned:
      case AppNotificationType.sowUnassigned:
      case AppNotificationType.farrowingHandedOver:
      case AppNotificationType.farrowingTakenBack:
      case AppNotificationType.farrowingRecordedByOwner:
      case AppNotificationType.healthAssessmentCreatedByOwner:
      case AppNotificationType.leaveRequestDeclined:
      case AppNotificationType.removedFromFarm:
      case AppNotificationType.breedingRecordedByOwner:
      case AppNotificationType.pregnancyConfirmedByOwner:
      case AppNotificationType.gestationReopenedByOwner:
      case AppNotificationType.breedingRemovedByOwner:
      case AppNotificationType.healthAssessmentUpdatedByOwner:
      case AppNotificationType.healthAssessmentDeletedByOwner:
      case AppNotificationType.breedingUpdatedByOwner:
      case AppNotificationType.breedingUnsuccessfulByOwner:
      case AppNotificationType.rebreedingRecordedByOwner:
      case null:
        return (
          icon: Icons.notifications_rounded,
          background: AppColors.amber50,
          foreground: AppColors.amber600,
        );
    }
  }

  String _title(BuildContext context) {
    switch (notification.type) {
      case AppNotificationType.careUpdatedByCaretaker:
        return context.t('careUpdatedByCaretakerLabel');
      case AppNotificationType.carePlanningChanged:
        return context.t('carePlanningChangedLabel');
      case AppNotificationType.heatCheckDue:
        return context.t('heatCheckDueLabel');
      case AppNotificationType.secondHeatCheckDue:
        return context.t('secondHeatCheckDueLabel');
      case AppNotificationType.heatCheckRecorded:
        return context.t('heatCheckRecordedLabel');
      case AppNotificationType.heatCheckLastDay:
        return context.t('heatCheckLastDayLabel');
      case AppNotificationType.pregnancyConfirmedByCaretaker:
        return context.t('pregnancyConfirmedByCaretakerLabel');
      case AppNotificationType.breedingUnsuccessfulByCaretaker:
        return context.t('breedingUnsuccessfulByCaretakerLabel');
      case AppNotificationType.pregnancyDecisionChanged:
        return context.t('pregnancyDecisionChangedLabel');
      case AppNotificationType.pregnancyDecisionDue:
        return context.t('pregnancyDecisionDueLabel');
      case AppNotificationType.careDue:
        return context.t('careDueLabel');
      case AppNotificationType.careOverdue:
        return context.t('careOverdueLabel');
      case AppNotificationType.farrowingReminder:
        return context.t('farrowingReminderLabel');
      case AppNotificationType.taskReminder:
        return context.t('taskReminderLabel');
      case AppNotificationType.taskOverdue:
        return context.t('taskOverdueLabel');
      case AppNotificationType.sowAttention:
        return context.t('sowAttentionLabel');
      case AppNotificationType.caretakerJoined:
        return context.t('caretakerJoinedLabel');
      case AppNotificationType.invitationDeclined:
        return context.t('invitationDeclinedLabel');
      case AppNotificationType.caretakerLeaveRequested:
        return context.t('caretakerLeaveRequestedLabel');
      case AppNotificationType.taskCompleted:
        return context.t('taskCompletedLabel');
      case AppNotificationType.farrowingRecorded:
        return context.t('farrowingRecordedLabel');
      case AppNotificationType.taskReopened:
        return context.t('taskReopenedLabel');
      case AppNotificationType.taskCreated:
        return context.t('taskCreatedLabel');
      case AppNotificationType.taskEdited:
        return context.t('taskEditedLabel');
      case AppNotificationType.taskDeleted:
        return context.t('taskDeletedLabel');
      case AppNotificationType.healthAssessmentCreated:
        return context.t('healthAssessmentCreatedLabel');
      case AppNotificationType.healthAssessmentUpdated:
        return context.t('healthAssessmentUpdatedLabel');
      // taskAssigned/farmInvitation/taskCompletedByOwner/taskEditedByOwner/
      // taskDeletedByOwner/sowAssigned/taskReopenedByOwner/taskUnassigned/
      // sowUnassigned/farrowingRecordedByOwner/
      // healthAssessmentCreatedByOwner/leaveRequestDeclined only ever appear
      // in a Caretaker's own list; unreachable here, but the switch must stay
      // exhaustive.
      case AppNotificationType.taskAssigned:
      case AppNotificationType.taskCompletedByOwner:
      case AppNotificationType.taskEditedByOwner:
      case AppNotificationType.taskDeletedByOwner:
      case AppNotificationType.sowAssigned:
      case AppNotificationType.farmInvitation:
      case AppNotificationType.taskReopenedByOwner:
      case AppNotificationType.taskUnassigned:
      case AppNotificationType.sowUnassigned:
      case AppNotificationType.farrowingHandedOver:
      case AppNotificationType.farrowingTakenBack:
      case AppNotificationType.farrowingRecordedByOwner:
      case AppNotificationType.healthAssessmentCreatedByOwner:
      case AppNotificationType.leaveRequestDeclined:
      case AppNotificationType.removedFromFarm:
      case AppNotificationType.breedingRecordedByOwner:
      case AppNotificationType.pregnancyConfirmedByOwner:
      case AppNotificationType.gestationReopenedByOwner:
      case AppNotificationType.healthAssessmentUpdatedByOwner:
      case AppNotificationType.healthAssessmentDeletedByOwner:
      case AppNotificationType.breedingUpdatedByOwner:
      case AppNotificationType.breedingUnsuccessfulByOwner:
      case AppNotificationType.rebreedingRecordedByOwner:
      case AppNotificationType.breedingRemovedByOwner:
      case null:
        return context.t('sowAttentionLabel');
    }
  }

  String _body(BuildContext context) {
    final days = notification.days;
    switch (notification.type) {
      case AppNotificationType.careUpdatedByCaretaker:
        final values = <String, Object>{
          'name': notification.caretakerName ?? '',
          'care': notification.careName ?? '',
          'sow': notification.sowNumber ?? '',
          'n': notification.careCount,
        };
        return context.t(switch (notification.careAction) {
          'cleaned' => 'notifPenCleanedBody',
          'moved' => 'notifPenMovedBody',
          'recorded' => 'notifCareRecordedBody',
          'changed' => 'notifCareChangedBody',
          'deleted' => 'notifCareDeletedBody',
          _ =>
            notification.careCount > 1
                ? 'notifCarePlannedManyBody'
                : 'notifCarePlannedBody',
        }, values);
      case AppNotificationType.carePlanningChanged:
        return '';
      case AppNotificationType.heatCheckDue:
      case AppNotificationType.secondHeatCheckDue:
        return context.t(
          notification.type == AppNotificationType.heatCheckDue
              ? 'notifHeatCheckDueBody'
              : 'notifSecondHeatCheckDueBody',
          {
            'sow': notification.sowNumber ?? '',
            'from': _formatDueDate(notification.windowFrom),
            'to': _formatDueDate(notification.windowTo),
          },
        );
      case AppNotificationType.heatCheckRecorded:
        return context.t(
          switch (notification.checkResult) {
            'heat' => 'notifHeatCheckRecordedHeat',
            'pregnant' => 'notifScanRecordedPregnant',
            'not-pregnant' => 'notifScanRecordedNotPregnant',
            _ => 'notifHeatCheckRecordedNoHeat',
          },
          {
            'name': notification.caretakerName ?? '',
            'sow': notification.sowNumber ?? '',
            'day': notification.checkDay,
          },
        );
      case AppNotificationType.heatCheckLastDay:
        return context.t(
          notification.checkRound == 2
              ? 'notifHeatCheckLastDaySecondBody'
              : 'notifHeatCheckLastDayBody',
          {'sow': notification.sowNumber ?? ''},
        );
      case AppNotificationType.pregnancyConfirmedByCaretaker:
      case AppNotificationType.breedingUnsuccessfulByCaretaker:
        return context.t(
          notification.type == AppNotificationType.pregnancyConfirmedByCaretaker
              ? 'notifPregnancyConfirmedByCaretakerBody'
              : 'notifBreedingUnsuccessfulByCaretakerBody',
          {
            'name': notification.caretakerName ?? '',
            'sow': notification.sowNumber ?? '',
          },
        );
      case AppNotificationType.pregnancyDecisionDue:
        return context.t('notifPregnancyDecisionDueBody', {
          'sow': notification.sowNumber ?? '',
          'day': notification.checkDay,
        });
      case AppNotificationType.careDue:
      case AppNotificationType.careOverdue:
        return context.t(
          notification.type == AppNotificationType.careDue
              ? 'notifCareDueBody'
              : 'notifCareOverdueBody',
          {
            'care': notification.careName ?? '',
            'sow': notification.sowNumber ?? '',
            'date': context.fmtDate(notification.dueDate),
          },
        );
      case AppNotificationType.pregnancyDecisionChanged:
        return context.t(
          notification.carePlanningAllowed
              ? 'notifPregnancyDecisionOnBody'
              : 'notifPregnancyDecisionOffBody',
        );
      case AppNotificationType.farrowingReminder:
        final sow = notification.sowNumber ?? '';
        if (days < 0) {
          return context.t('notifFarrowingBodyLate', {
            'sow': sow,
            'days': -days,
          });
        }
        if (days == 0) {
          return context.t('notifFarrowingBodyToday', {'sow': sow});
        }
        if (days == 1) return context.t('notifFarrowingBodyOne', {'sow': sow});
        return context.t('notifFarrowingBodyMany', {'sow': sow, 'days': days});
      case AppNotificationType.taskReminder:
        final task = notification.taskTitle ?? '';
        if (days <= 0) {
          return context.t('notifTaskReminderBodyToday', {'task': task});
        }
        if (days == 1) {
          return context.t('notifTaskReminderBodyOne', {'task': task});
        }
        return context.t('notifTaskReminderBodyMany', {
          'task': task,
          'days': days,
        });
      case AppNotificationType.taskOverdue:
        return context.t('notifTaskOverdueBody', {
          'task': notification.taskTitle ?? '',
          'date': _formatDueDate(notification.dueDate),
        });
      case AppNotificationType.sowAttention:
        // Phase 11 — riskLevel is absent on any notification generated before
        // this change; treat that as "high" (the only band that existed then).
        return notification.riskLevel == 'medium'
            ? context.t('notifSowAttentionBodyMedium', {
                'sow': notification.sowNumber ?? '',
              })
            : context.t('notifSowAttentionBody', {
                'sow': notification.sowNumber ?? '',
              });
      // Phase 11 — Owner-notify-on-Caretaker-action bodies.
      case AppNotificationType.caretakerJoined:
        return context.t('notifCaretakerJoinedBody', {
          'name': notification.caretakerName ?? '',
        });
      case AppNotificationType.invitationDeclined:
        return context.t('notifInvitationDeclinedBody', {
          'name': notification.caretakerName ?? '',
        });
      case AppNotificationType.caretakerLeaveRequested:
        return context.t('notifCaretakerLeaveRequestedBody', {
          'name': notification.caretakerName ?? '',
          'sows': notification.assignedSowCount,
          'tasks': notification.activeTaskCount,
        });
      case AppNotificationType.taskCompleted:
        return context.t('notifTaskCompletedBody', {
          'name': notification.caretakerName ?? '',
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.farrowingRecorded:
        return context.t('notifFarrowingRecordedBody', {
          'name': notification.caretakerName ?? '',
          'sow': notification.sowNumber ?? '',
          'bornAlive': notification.bornAlive,
          'totalBorn': notification.totalBorn,
        });
      case AppNotificationType.taskReopened:
        return context.t('notifTaskReopenedBody', {
          'name': notification.caretakerName ?? '',
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.taskCreated:
        return context.t('notifTaskCreatedBody', {
          'name': notification.caretakerName ?? '',
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.taskEdited:
        return context.t('notifTaskEditedBody', {
          'name': notification.caretakerName ?? '',
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.taskDeleted:
        return context.t('notifTaskDeletedBody', {
          'name': notification.caretakerName ?? '',
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.healthAssessmentCreated:
        return context.t('notifHealthAssessmentCreatedBody', {
          'name': notification.caretakerName ?? '',
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.healthAssessmentUpdated:
        return context.t('notifHealthAssessmentUpdatedBody', {
          'name': notification.caretakerName ?? '',
          'sow': notification.sowNumber ?? '',
        });
      // taskAssigned/farmInvitation/taskCompletedByOwner/taskEditedByOwner/
      // taskDeletedByOwner/sowAssigned/taskReopenedByOwner/taskUnassigned/
      // sowUnassigned/farrowingRecordedByOwner/
      // healthAssessmentCreatedByOwner/leaveRequestDeclined only ever appear
      // in a Caretaker's own list; unreachable here, but the switch must stay
      // exhaustive.
      case AppNotificationType.taskAssigned:
      case AppNotificationType.taskCompletedByOwner:
      case AppNotificationType.taskEditedByOwner:
      case AppNotificationType.taskDeletedByOwner:
      case AppNotificationType.sowAssigned:
      case AppNotificationType.farmInvitation:
      case AppNotificationType.taskReopenedByOwner:
      case AppNotificationType.taskUnassigned:
      case AppNotificationType.sowUnassigned:
      case AppNotificationType.farrowingHandedOver:
      case AppNotificationType.farrowingTakenBack:
      case AppNotificationType.farrowingRecordedByOwner:
      case AppNotificationType.healthAssessmentCreatedByOwner:
      case AppNotificationType.leaveRequestDeclined:
      case AppNotificationType.removedFromFarm:
      case AppNotificationType.breedingRecordedByOwner:
      case AppNotificationType.pregnancyConfirmedByOwner:
      case AppNotificationType.gestationReopenedByOwner:
      case AppNotificationType.breedingRemovedByOwner:
      case AppNotificationType.healthAssessmentUpdatedByOwner:
      case AppNotificationType.healthAssessmentDeletedByOwner:
      case AppNotificationType.breedingUpdatedByOwner:
      case AppNotificationType.breedingUnsuccessfulByOwner:
      case AppNotificationType.rebreedingRecordedByOwner:
      case null:
        return context.t('notifSowAttentionBody', {
          'sow': notification.sowNumber ?? '',
        });
    }
  }

  String _formatDueDate(String? value) {
    if (value == null) return '';
    final parsed = DateTime.tryParse(value);
    if (parsed == null) return value;
    return DateFormat('MM/dd/yyyy').format(parsed);
  }

  String _formatCreatedAt(DateTime? value) {
    if (value == null) return '';
    // The server's time is UTC — show it in the phone's own (Philippine) time.
    return DateFormat('MM/dd/yyyy · h:mm a').format(value.toLocal());
  }

  @override
  Widget build(BuildContext context) {
    final style = _style();
    return InkWell(
      onTap: () => onTap(notification),
      child: Container(
        color: notification.read
            ? null
            : AppColors.emerald50.withValues(alpha: 0.4),
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 36,
              height: 36,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: style.background,
                shape: BoxShape.circle,
              ),
              child: Icon(style.icon, size: 18, color: style.foreground),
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
                          _title(context),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral900,
                          ),
                        ),
                      ),
                      if (!notification.read)
                        Container(
                          width: 8,
                          height: 8,
                          margin: const EdgeInsets.only(left: 8, top: 4),
                          decoration: const BoxDecoration(
                            color: AppColors.emerald600,
                            shape: BoxShape.circle,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    _body(context),
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral600,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    _formatCreatedAt(notification.createdAt),
                    style: const TextStyle(
                      fontSize: 11,
                      color: AppColors.neutral400,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

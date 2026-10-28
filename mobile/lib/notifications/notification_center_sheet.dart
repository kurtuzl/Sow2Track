import 'package:flutter/material.dart';
import '../core/motion.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../models/notification.dart';
import '../state/notification_controller.dart';
import 'notification_look.dart';

/// Phase 4 — in-app Notification Center. Opens as a bottom sheet from the
/// app bar's bell (see `shared/widgets/app_scaffold.dart`). Mirrors the Web
/// Notification Center (`web/src/components/notifications/`): same four
/// types, same lazy/on-demand refresh (no push, no background scheduler).
/// Opens the place a notification is about — the same as tapping it in the
/// bell (Recent Activity uses it too). Same as Web's notificationDestination.
void openNotificationTarget(BuildContext context, AppNotification notification) =>
    _NotificationCenterSheetState()._go(context, notification);

/// A notification's title and words, as the bell shows them (Recent
/// Activity uses them too, so the two always match). Same as Web.
({String title, String body}) notificationTexts(BuildContext context, AppNotification notification) {
  final row = _NotificationRow(notification: notification, onTap: (_) {});
  return (title: notificationKindTitle(context, notification) ?? row._title(context), body: row._body(context));
}

Future<void> openNotificationCenterSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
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
      case AppNotificationType.litterEndRecorded:
      case AppNotificationType.farrowingRecorded:
        return notification.sowId != null ? '/sow/${notification.sowId}' : '/';
      case AppNotificationType.sowAttention:
        return '/sow-condition';
      case AppNotificationType.taskReminder:
      case AppNotificationType.taskOverdue:
      case AppNotificationType.taskCompleted:
      case AppNotificationType.taskNoteAdded:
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
      case AppNotificationType.caretakerAccountDeleted:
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
      case AppNotificationType.taskNoteAdded:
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
    Navigator.of(context).pop();
    _go(context, notification);
  }

  /// Opens [notification]'s place (no marking read, no sheet to close).
  void _go(BuildContext context, AppNotification notification) {
    final route = _routeFor(notification);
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

    // One fixed height on every tab, so it doesn't jump.
    return SizedBox(
      height: media.size.height * 0.85,
      child: Column(
        children: [
          _header(context, c),
          Expanded(child: _body(context, c)),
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
          Expanded(child: NotificationHeaderTitle(unreadCount: c.unreadCount)),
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

    return NotificationListView(
      ownerSide: true,
      notifications: c.notifications,
      rowBuilder: (n, withDate) => _NotificationRow(
        notification: n,
        onTap: _onSelect,
        withDate: withDate,
      ),
    );
  }
}

class _NotificationRow extends StatelessWidget {
  const _NotificationRow({
    required this.notification,
    required this.onTap,
    this.withDate = true,
  });

  final AppNotification notification;
  final ValueChanged<AppNotification> onTap;
  final bool withDate;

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
      case AppNotificationType.caretakerAccountDeleted:
        return context.t('caretakerAccountDeletedLabel');
      case AppNotificationType.caretakerLeaveRequested:
        return context.t('caretakerLeaveRequestedLabel');
      case AppNotificationType.taskCompleted:
        return context.t('taskCompletedLabel');
      case AppNotificationType.taskNoteAdded:
        return context.t('taskNoteAddedLabel');
      case AppNotificationType.litterEndRecorded:
        return context.t('litterEndRecordedLabel');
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
    // As of today — "in 2 days" sent two days ago is "today" now.
    final days = notifDaysNow(notification);
    switch (notification.type) {
      case AppNotificationType.careUpdatedByCaretaker:
        return notifCareText(context, notification);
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
            'from': notifShortDay(notification.windowFrom),
            'to': notifShortDay(notification.windowTo),
          },
        );
      case AppNotificationType.heatCheckRecorded:
        return notifHeatCheckText(context, notification);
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
            'date': notifRelDay(context, notification.dueDate),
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
        if (days < 0) {
          return context.t('notifTaskOverdueBody', {
            'task': task,
            'date': notifRelDay(context, notifDueDate(notification)),
          });
        }
        // Its time today has passed: "was due today".
        if (days == 0 && notifPastDueTime(notification)) {
          return context.t('notifTaskOverdueBody', {
            'task': task,
            'date': notifRelDay(context, notification.dueDate),
          });
        }
        if (days == 0) {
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
          'date': notifRelDay(context, notification.dueDate),
        });
      case AppNotificationType.sowAttention:
        return notifSowAttentionText(context, notification);
      // Phase 11 — Owner-notify-on-Caretaker-action bodies.
      case AppNotificationType.caretakerJoined:
        return context.t('notifCaretakerJoinedBody', {
          'name': notification.caretakerName ?? '',
        });
      case AppNotificationType.invitationDeclined:
        return context.t('notifInvitationDeclinedBody', {
          'name': notification.caretakerName ?? '',
        });
      case AppNotificationType.caretakerAccountDeleted:
        return context.t('notifCaretakerAccountDeletedBody', {
          'name': notification.caretakerName ?? '',
        });
      case AppNotificationType.caretakerLeaveRequested:
        // "Still theirs: 2 farrowings, 7 tasks." — plain counts.
        final farrowings = notification.farrowingCount;
        final tasks = notification.activeTaskCount;
        final what = [
          if (farrowings > 0)
            farrowings == 1
                ? context.t('notifCountFarrowingOne')
                : context.t('notifCountFarrowings', {'n': farrowings}),
          if (tasks > 0)
            tasks == 1
                ? context.t('notifCountTaskOne')
                : context.t('notifCountTasks', {'n': tasks}),
        ];
        final asked = context.t('notifCaretakerLeaveRequestedBody', {
          'name': notification.caretakerName ?? '',
        });
        return what.isEmpty
            ? asked
            : '$asked ${context.t('notifLeaveStillAssigned', {'what': what.join(', ')})}';
      case AppNotificationType.taskCompleted:
        return context.t('notifTaskCompletedBody', {
          'name': notification.caretakerName ?? '',
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.taskNoteAdded:
        return context.t('notifTaskNoteAddedBody', {
          'name': notification.caretakerName ?? '',
          'task': notification.taskTitle ?? '',
          'note': notification.note ?? '',
        });
      case AppNotificationType.litterEndRecorded:
        return context.t(
          notification.data['sowDied'] == true
              ? 'notifLitterEndSowDiedBody'
              : notification.data['reason'] == 'died'
              ? 'notifLitterEndDiedBody'
              : notification.data['reason'] == 'fostered'
              ? 'notifLitterEndTakenBody'
              : notification.data['reason'] == 'gone'
              ? 'notifLitterEndGoneBody'
              : 'notifLitterEndWeanedBody',
          {
            'name': notification.caretakerName ?? '',
            'sow': notification.sowNumber ?? '',
          },
        );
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
        // What the caretaker wrote was done, when that's all that changed.
        final action = notification.data['actionTaken'] as String? ?? '';
        if (action.isNotEmpty) {
          return context.t('notifActionWrittenBody', {
            'name': notification.caretakerName ?? '',
            'sow': notification.sowNumber ?? '',
            'action': action,
          });
        }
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

  @override
  Widget build(BuildContext context) => NotificationRowView(
    notification: notification,
    title: notificationKindTitle(context, notification) ?? _title(context),
    body: _body(context),
    onTap: () => onTap(notification),
    withDate: withDate,
  );
}

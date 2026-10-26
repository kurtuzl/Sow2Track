import 'package:flutter/material.dart';
import '../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/notification.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_notification_controller.dart';
import '../farm_invitation_screen.dart';
import '../home/caretaker_home_screen.dart';
import '../settings/caretaker_settings_screen.dart';
import '../sow_condition/caretaker_health_screen.dart';
import '../sows/caretaker_sow_detail_screen.dart';
import '../tasks/caretaker_tasks_screen.dart';
import '../../sow/widgets/archive_sow_dialog.dart';
import '../../notifications/notification_look.dart';

/// Phase 10 — Caretaker's own in-app Notification Center. Opens as a bottom
/// sheet from `CaretakerAppBar`'s bell. Visually and behaviorally matches
/// Owner's `_NotificationCenterSheet`
/// (`notifications/notification_center_sheet.dart`) exactly — same four
/// types, same lazy/on-demand refresh, same layout/unread treatment/mark-read
/// mechanics. Duplicated rather than reused because Owner's sheet navigates
/// via GoRouter (`context.push`/`context.go` to `/tasks`, `/sow-condition`,
/// `/sow/:id`), none of which exist in the Caretaker's plain-`Navigator`
/// shell — this version pushes `CaretakerTasksScreen`/
/// `CaretakerHealthScreen`/`CaretakerSowDetailScreen` directly instead,
/// matching `caretaker_drawer.dart`'s own navigation pattern.
///
/// Phase 4 (Caretaker Access redesign) closed the long-standing "no per-sow
/// detail screen" gap: every sow-related notification that carries a
/// `sowId` now navigates to that specific sow's
/// `CaretakerSowDetailScreen` (VIEW-gated by farm membership alone, so this
/// works even for an unassigned sow or one reassigned to someone else since
/// the notification fired) instead of the generic Sow Condition list. A
/// notification whose `sowId` is somehow absent still falls back to the
/// general Sow Condition screen, same as before.
Future<void> openCaretakerNotificationCenterSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.6),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _CaretakerNotificationCenterSheet(),
  );
}

class _CaretakerNotificationCenterSheet extends StatefulWidget {
  const _CaretakerNotificationCenterSheet();

  @override
  State<_CaretakerNotificationCenterSheet> createState() =>
      _CaretakerNotificationCenterSheetState();
}

class _CaretakerNotificationCenterSheetState
    extends State<_CaretakerNotificationCenterSheet> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<MyNotificationController>().load(silent: true);
    });
  }

  /// Phase 4 — the specific sow's detail screen when the notification
  /// carries a `sowId`, falling back to the general Sow Condition list when
  /// it doesn't (defensive — every sow-related notification type is
  /// expected to carry one). `CaretakerSowDetailScreen` itself handles a
  /// sow that has since become inaccessible (deleted/archived/wrong farm)
  /// with its own "not available" state — it never leaks another farm's
  /// sow, the same 404-handling the backend already enforces.
  Widget _sowScreenFor(AppNotification notification) {
    final sowId = notification.sowId;
    if (sowId == null) return const CaretakerHealthScreen();
    return CaretakerSowDetailScreen(sowId: sowId);
  }

  Widget? _screenFor(AppNotification notification) {
    // Archived: she's no longer on their list — nothing to open.
    if (notification.type == AppNotificationType.sowUnassigned &&
        notification.sowArchived) {
      return null;
    }
    switch (notification.type) {
      // The Owner let them record (or took back) a farrowing: that sow's page.
      case AppNotificationType.farrowingHandedOver:
      case AppNotificationType.farrowingTakenBack:
        return _sowScreenFor(notification);
      // The Owner turned Care Planning on/off: their Vaccination & Care.
      case AppNotificationType.carePlanningChanged:
        return const CaretakerHealthScreen(care: true);
      // The Owner changed care on their sow: her care.
      case AppNotificationType.careUpdatedByCaretaker:
        return const CaretakerHealthScreen(care: true);
      // A heat check is due on their sow: her page, where it's recorded.
      case AppNotificationType.heatCheckDue:
      case AppNotificationType.secondHeatCheckDue:
        return _sowScreenFor(notification);
      // The Owner checked their sow for heat: her page.
      case AppNotificationType.heatCheckRecorded:
        return _sowScreenFor(notification);
      case AppNotificationType.heatCheckLastDay:
        return _sowScreenFor(notification);
      // Owner-facing only — unreachable here.
      case AppNotificationType.pregnancyConfirmedByCaretaker:
      case AppNotificationType.breedingUnsuccessfulByCaretaker:
        return null;
      // The Owner changed Decide Pregnancy: no specific screen.
      case AppNotificationType.pregnancyDecisionChanged:
        return null;
      // Their pen cleaning / pen move (a sow they farrow): her page.
      case AppNotificationType.careDue:
      case AppNotificationType.careOverdue:
        return _sowScreenFor(notification);
      // Owner-facing only — unreachable here.
      case AppNotificationType.pregnancyDecisionDue:
        return null;
      case AppNotificationType.farrowingReminder:
        return _sowScreenFor(notification);
      // Health events open the caretaker's Health page focused on the sow,
      // with the assessment itself open when it still exists.
      case AppNotificationType.sowAttention:
      case AppNotificationType.healthAssessmentCreatedByOwner:
      case AppNotificationType.healthAssessmentUpdatedByOwner:
        return CaretakerHealthScreen(
          focusSowId: notification.sowId,
          viewAssessmentId: notification.healthAssessmentId,
        );
      // The assessment is gone — the sow's current Health state.
      case AppNotificationType.healthAssessmentDeletedByOwner:
        return CaretakerHealthScreen(focusSowId: notification.sowId);
      case AppNotificationType.taskReminder:
      case AppNotificationType.taskOverdue:
      case AppNotificationType.taskAssigned:
      case AppNotificationType.taskCompletedByOwner:
      case AppNotificationType.taskEditedByOwner:
      case AppNotificationType.taskDeletedByOwner:
      // The Owner undid (reopened) a task assigned to this Caretaker — same
      // destination/behavior as every other task notification above.
      case AppNotificationType.taskReopenedByOwner:
      // The task is no longer assigned to this Caretaker (reassigned away or
      // unassigned) — carries no taskId, same as taskDeletedByOwner, so this
      // resolves to the same "no longer available" message.
      case AppNotificationType.taskUnassigned:
        // Carries the taskId (null for `taskDeletedByOwner`/`taskUnassigned`,
        // whose task is no longer visible to them) plus
        // `openedFromNotification: true` so the screen can distinguish
        // "arrived from a notification whose task is gone" from "opened
        // normally" — CaretakerTasksScreen re-resolves the task's CURRENT
        // completed/overdue state from its own already-loaded list and picks
        // the matching filter tab itself, rather than trusting whatever
        // status the notification implied when it was created, then scrolls
        // to and briefly highlights it (or shows a "no longer available"
        // message when it can't be found).
        return CaretakerTasksScreen(
          initialOpenTaskId: notification.taskId,
          openedFromNotification: true,
        );
      // Phase 4 — now that a VIEW-gated (not assignment-gated) sow detail
      // screen exists, both directions of assignment can navigate straight
      // to the specific sow: it remains visible either way (farm-wide
      // visibility, independent of assignment).
      case AppNotificationType.sowAssigned:
      case AppNotificationType.sowUnassigned:
      // The Owner recorded a farrowing / created a health assessment for a
      // sow assigned to this Caretaker.
      case AppNotificationType.farrowingRecordedByOwner:
      // Batch 2 — breeding/gestation lifecycle events.
      case AppNotificationType.breedingRecordedByOwner:
      case AppNotificationType.pregnancyConfirmedByOwner:
      case AppNotificationType.gestationReopenedByOwner:
      case AppNotificationType.breedingRemovedByOwner:
      // Batch 3 — the remaining breeding/farrowing correction events.
      case AppNotificationType.breedingUpdatedByOwner:
      case AppNotificationType.breedingUnsuccessfulByOwner:
      case AppNotificationType.rebreedingRecordedByOwner:
        return _sowScreenFor(notification);
      // The Owner declined this Caretaker's pending request to leave the
      // farm — Settings is where the leave-request action/status lives.
      case AppNotificationType.leaveRequestDeclined:
        return const CaretakerSettingsScreen();
      // Farm access removed — the SAME reused destination as sowAssigned/
      // sowUnassigned above. Not a bespoke "you were removed" screen: Home's
      // own MyHomeController already surfaces its existing "no active
      // caretaker relationship" error/empty state once the farm is gone (the
      // exact mechanism CaretakerRootScreen itself relies on for this same
      // case — see its own comment), so pushing it here is reusing existing,
      // already-correct behavior, not inventing a new screen.
      case AppNotificationType.removedFromFarm:
        return const CaretakerHomeScreen();
      // Issue 10 — farmInvitation opens as a modal bottom sheet
      // (showFarmInvitationSheet), never a pushed page, so it is handled
      // directly in _onSelect below rather than through this "which screen
      // to push" helper.
      case AppNotificationType.farmInvitation:
      // Requirement 17 — the Owner-facing types only ever appear in an
      // Owner's own notification list (GET /api/notifications), never a
      // Caretaker's (GET /api/notifications/mine) — unreachable here in
      // practice, but the switch must stay exhaustive.
      case AppNotificationType.caretakerJoined:
      case AppNotificationType.invitationDeclined:
      case AppNotificationType.caretakerAccountDeleted:
      case AppNotificationType.caretakerLeaveRequested:
      case AppNotificationType.taskCompleted:
      case AppNotificationType.taskNoteAdded:
      case AppNotificationType.litterEndRecorded:
      case AppNotificationType.farrowingRecorded:
      case AppNotificationType.taskReopened:
      case AppNotificationType.taskCreated:
      case AppNotificationType.taskEdited:
      case AppNotificationType.taskDeleted:
      case AppNotificationType.healthAssessmentCreated:
      case AppNotificationType.healthAssessmentUpdated:
      case null:
        return null;
    }
  }

  void _onSelect(AppNotification notification) {
    context.read<MyNotificationController>().markRead(notification.id);

    // Issue 10 — the invitation opens as a modal over whatever's underneath
    // (the Caretaker's normal shell), not a pushed page — carries the exact
    // caretakerId from the notification, so the correct invitation opens
    // even when more than one is pending at once.
    if (notification.type == AppNotificationType.farmInvitation) {
      Navigator.of(context).pop(); // close the notification center sheet
      showFarmInvitationSheet(context, caretakerId: notification.caretakerId!);
      return;
    }

    final screen = _screenFor(notification);
    Navigator.of(context).pop();
    if (screen == null) return;
    Navigator.of(context).popUntil((route) => route.isFirst);
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final c = context.watch<MyNotificationController>();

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

  Widget _header(BuildContext context, MyNotificationController c) {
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

  Widget _body(BuildContext context, MyNotificationController c) {
    if (c.status == MyNotificationLoadStatus.loading && !c.initialised) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (c.status == MyNotificationLoadStatus.error && !c.initialised) {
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
      ownerSide: false,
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
      case AppNotificationType.carePlanningChanged:
        return context.t('carePlanningChangedLabel');
      case AppNotificationType.careUpdatedByCaretaker:
        return context.t('careUpdatedByCaretakerLabel');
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
      case AppNotificationType.taskAssigned:
        return context.t('taskAssignedLabel');
      case AppNotificationType.taskCompletedByOwner:
        return context.t('taskCompletedByOwnerLabel');
      case AppNotificationType.farmInvitation:
        return context.t('farmInvitationLabel');
      case AppNotificationType.taskEditedByOwner:
        return context.t('taskEditedByOwnerLabel');
      case AppNotificationType.taskDeletedByOwner:
        return context.t('taskDeletedByOwnerLabel');
      case AppNotificationType.sowAssigned:
        return context.t('sowAssignedLabel');
      case AppNotificationType.taskReopenedByOwner:
        return context.t('taskReopenedByOwnerLabel');
      case AppNotificationType.taskUnassigned:
        return context.t('taskUnassignedLabel');
      case AppNotificationType.sowUnassigned:
        return context.t('sowUnassignedLabel');
      case AppNotificationType.farrowingHandedOver:
        return context.t('farrowingHandedOverLabel');
      case AppNotificationType.farrowingTakenBack:
        return context.t('farrowingTakenBackLabel');
      case AppNotificationType.farrowingRecordedByOwner:
        return context.t('farrowingRecordedByOwnerLabel');
      case AppNotificationType.healthAssessmentCreatedByOwner:
        return context.t('healthAssessmentCreatedByOwnerLabel');
      case AppNotificationType.breedingRecordedByOwner:
        return context.t('breedingRecordedByOwnerLabel');
      case AppNotificationType.pregnancyConfirmedByOwner:
        return context.t('pregnancyConfirmedByOwnerLabel');
      case AppNotificationType.gestationReopenedByOwner:
        return context.t('gestationReopenedByOwnerLabel');
      case AppNotificationType.breedingRemovedByOwner:
        return context.t('breedingRemovedByOwnerLabel');
      case AppNotificationType.healthAssessmentUpdatedByOwner:
        return context.t('healthAssessmentUpdatedByOwnerLabel');
      case AppNotificationType.healthAssessmentDeletedByOwner:
        return context.t('healthAssessmentDeletedByOwnerLabel');
      case AppNotificationType.breedingUpdatedByOwner:
        return context.t('breedingUpdatedByOwnerLabel');
      case AppNotificationType.breedingUnsuccessfulByOwner:
        return context.t('breedingUnsuccessfulByOwnerLabel');
      case AppNotificationType.rebreedingRecordedByOwner:
        return context.t('rebreedingRecordedByOwnerLabel');
      case AppNotificationType.leaveRequestDeclined:
        return context.t('leaveRequestDeclinedLabel');
      case AppNotificationType.removedFromFarm:
        return context.t('removedFromFarmLabel');
      case AppNotificationType.sowAttention:
      // Requirement 17 — the Owner-facing types are unreachable here; see
      // above.
      case AppNotificationType.caretakerJoined:
      case AppNotificationType.invitationDeclined:
      case AppNotificationType.caretakerAccountDeleted:
      case AppNotificationType.caretakerLeaveRequested:
      case AppNotificationType.taskCompleted:
      case AppNotificationType.taskNoteAdded:
      case AppNotificationType.litterEndRecorded:
      case AppNotificationType.farrowingRecorded:
      case AppNotificationType.taskReopened:
      case AppNotificationType.taskCreated:
      case AppNotificationType.taskEdited:
      case AppNotificationType.taskDeleted:
      case AppNotificationType.healthAssessmentCreated:
      case AppNotificationType.healthAssessmentUpdated:
      case null:
        return context.t('sowAttentionLabel');
    }
  }

  String _body(BuildContext context) {
    // As of today — "in 2 days" sent two days ago is "today" now.
    final days = notifDaysNow(notification);
    switch (notification.type) {
      case AppNotificationType.carePlanningChanged:
        return context.t(
          notification.carePlanningAllowed
              ? 'notifCarePlanningOnBody'
              : 'notifCarePlanningOffBody',
        );
      case AppNotificationType.careUpdatedByCaretaker:
        return notifCareText(context, notification);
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
      case AppNotificationType.taskAssigned:
        return context.t('notifTaskAssignedBody', {
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.taskCompletedByOwner:
        // A Health Assessment task: the Owner actually checked the sow.
        return notification.viaAssessment
            ? context.t('notifTaskAssessedByOwnerBody', {
                'sow': notification.sowNumber ?? '',
                'task': notification.taskTitle ?? '',
              })
            : context.t('notifTaskCompletedByOwnerBody', {
                'task': notification.taskTitle ?? '',
              });
      case AppNotificationType.farmInvitation:
        return context.t('notifFarmInvitationBody', {
          'owner': notification.invitationOwnerName ?? '',
          'farm': notification.farmName ?? '',
        });
      case AppNotificationType.sowAttention:
        return notifSowAttentionText(context, notification);
      case AppNotificationType.taskEditedByOwner:
        return context.t('notifTaskEditedByOwnerBody', {
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.taskDeletedByOwner:
        return context.t('notifTaskDeletedByOwnerBody', {
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.sowAssigned:
        return context.t('notifSowAssignedBody', {
          'tagId': notification.tagId ?? '',
        });
      case AppNotificationType.taskReopenedByOwner:
        return context.t('notifTaskReopenedByOwnerBody', {
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.taskUnassigned:
        return context.t('notifTaskUnassignedBody', {
          'task': notification.taskTitle ?? '',
        });
      case AppNotificationType.sowUnassigned:
        // Archived: she left the farm — off their list.
        if (notification.sowArchived) {
          final reason = notification.archiveReason;
          return reason == null
              ? context.t('notifSowArchivedBody', {
                  'tagId': notification.tagId ?? '',
                })
              : context.t('notifSowArchivedReasonBody', {
                  'tagId': notification.tagId ?? '',
                  'reason': context.t(archiveReasonKey(reason)),
                });
        }
        // Her open tasks went with her — say so, so they aren't missed.
        return notification.movedTasks > 0
            ? context.t('notifSowUnassignedTasksBody', {
                'tagId': notification.tagId ?? '',
                'n': notification.movedTasks,
              })
            : context.t('notifSowUnassignedBody', {
                'tagId': notification.tagId ?? '',
              });
      case AppNotificationType.farrowingHandedOver:
        return context.t('notifFarrowingHandedOverBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.farrowingTakenBack:
        return context.t('notifFarrowingTakenBackBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.farrowingRecordedByOwner:
        return context.t('notifFarrowingRecordedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
          'bornAlive': notification.bornAlive,
          'totalBorn': notification.totalBorn,
        });
      case AppNotificationType.healthAssessmentCreatedByOwner:
        return context.t('notifHealthAssessmentCreatedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.breedingRecordedByOwner:
        return context.t('notifBreedingRecordedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.pregnancyConfirmedByOwner:
        return context.t('notifPregnancyConfirmedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.gestationReopenedByOwner:
        return context.t('notifGestationReopenedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.breedingRemovedByOwner:
        return context.t('notifBreedingRemovedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.healthAssessmentUpdatedByOwner:
        return context.t('notifHealthAssessmentUpdatedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.healthAssessmentDeletedByOwner:
        return context.t('notifHealthAssessmentDeletedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.breedingUpdatedByOwner:
        final movedDays =
            (notification.data['movedDays'] as num?)?.toInt() ?? 0;
        return movedDays != 0
            ? context.t('notifBreedingUpdatedMovedBody', {
                'sow': notification.sowNumber ?? '',
                'move': context.t(
                  movedDays < 0
                      ? (movedDays == -1 ? 'oneDayEarlier' : 'nDaysEarlier')
                      : (movedDays == 1 ? 'oneDayLater' : 'nDaysLater'),
                  {'n': movedDays.abs()},
                ),
              })
            : context.t('notifBreedingUpdatedByOwnerBody', {
                'sow': notification.sowNumber ?? '',
              });
      case AppNotificationType.breedingUnsuccessfulByOwner:
        return context.t('notifBreedingUnsuccessfulByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.rebreedingRecordedByOwner:
        return context.t('notifRebreedingRecordedByOwnerBody', {
          'sow': notification.sowNumber ?? '',
        });
      case AppNotificationType.leaveRequestDeclined:
        return context.t('notifLeaveRequestDeclinedBody');
      case AppNotificationType.removedFromFarm:
        return notification.removalReason == 'leaveApproved'
            ? context.t('notifRemovedFromFarmBodyLeaveApproved', {
                'farmName': notification.farmName ?? '',
              })
            : context.t('notifRemovedFromFarmBodyRemoved', {
                'farmName': notification.farmName ?? '',
              });
      // Requirement 17 — the Owner-facing types are unreachable here; see
      // above.
      case AppNotificationType.caretakerJoined:
      case AppNotificationType.invitationDeclined:
      case AppNotificationType.caretakerAccountDeleted:
      case AppNotificationType.caretakerLeaveRequested:
      case AppNotificationType.taskCompleted:
      case AppNotificationType.taskNoteAdded:
      case AppNotificationType.litterEndRecorded:
      case AppNotificationType.farrowingRecorded:
      case AppNotificationType.taskReopened:
      case AppNotificationType.taskCreated:
      case AppNotificationType.taskEdited:
      case AppNotificationType.taskDeleted:
      case AppNotificationType.healthAssessmentCreated:
      case AppNotificationType.healthAssessmentUpdated:
      case null:
        return context.t('notifSowAttentionBody', {
          'sow': notification.sowNumber ?? '',
        });
    }
  }

  /// The farm Owner's name, when known.
  String? _ownerName(BuildContext context) {
    try {
      return context.watch<MyCaretakerController>().record?.ownerName;
    } on ProviderNotFoundException {
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final owner = _ownerName(context);
    return NotificationRowView(
      notification: notification,
      title: notificationKindTitle(context, notification) ?? _title(context),
      // "The Owner deleted …" → "Juan deleted …".
      body: withOwnerName(_body(context), owner),
      owner: owner,
      onTap: () => onTap(notification),
      withDate: withDate,
    );
  }
}

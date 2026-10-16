import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/notification.dart';
import '../../state/my_notification_controller.dart';
import '../farm_invitation_screen.dart';
import '../home/caretaker_home_screen.dart';
import '../settings/caretaker_settings_screen.dart';
import '../sow_condition/caretaker_health_screen.dart';
import '../sows/caretaker_sow_detail_screen.dart';
import '../tasks/caretaker_tasks_screen.dart';
import '../../sow/widgets/archive_sow_dialog.dart';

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
      // Owner-facing only — unreachable here.
      case AppNotificationType.careUpdatedByCaretaker:
        return null;
      // A heat check is due on their sow: her page, where it's recorded.
      case AppNotificationType.heatCheckDue:
      case AppNotificationType.secondHeatCheckDue:
        return _sowScreenFor(notification);
      // Owner-facing only — unreachable here.
      case AppNotificationType.heatCheckRecorded:
        return null;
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
      case AppNotificationType.caretakerLeaveRequested:
      case AppNotificationType.taskCompleted:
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

  Widget _header(BuildContext context, MyNotificationController c) {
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
      case AppNotificationType.carePlanningChanged:
      case AppNotificationType.careUpdatedByCaretaker:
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
        // glance. taskEditedByOwner keeps blue; Completed (below) now has
        // its own color too.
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
      case AppNotificationType.taskAssigned:
        // Purple ("a new task appeared"), matching taskCreated's color on the
        // Owner side — freed up from emerald, which now belongs solely to
        // taskCompletedByOwner (below) to stay consistent with Task
        // Completed's color on the Owner side.
        return (
          icon: Icons.assignment_ind_rounded,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.taskCompletedByOwner:
        // Emerald (success/done), not blue — see Task Reminder above.
        return (
          icon: Icons.check_circle_rounded,
          background: AppColors.emerald50,
          foreground: AppColors.emerald600,
        );
      case AppNotificationType.farmInvitation:
        return (
          icon: Icons.mail_rounded,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      case AppNotificationType.taskEditedByOwner:
        return (
          icon: Icons.edit_rounded,
          background: AppColors.blue50,
          foreground: AppColors.blue600,
        );
      case AppNotificationType.taskDeletedByOwner:
        return (
          icon: Icons.delete_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      case AppNotificationType.sowAssigned:
        return (
          icon: Icons.savings_rounded,
          background: AppColors.pink50,
          foreground: AppColors.pink700,
        );
      // The Owner undid (reopened) a task — matches Owner-side taskReopened's
      // own icon/color exactly (see notification_center_sheet.dart).
      case AppNotificationType.taskReopenedByOwner:
        return (
          icon: Icons.replay_rounded,
          background: AppColors.amber50,
          foreground: AppColors.amber600,
        );
      // The task/sow is no longer assigned to this Caretaker — same red
      // family as taskDeletedByOwner above (something was taken away).
      case AppNotificationType.taskUnassigned:
        return (
          icon: Icons.assignment_return_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      case AppNotificationType.sowUnassigned:
        return (
          icon: Icons.remove_circle_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      // Matches Owner-side farrowingRecorded's own icon/color.
      case AppNotificationType.farrowingHandedOver:
        return (
          icon: Icons.child_friendly_outlined,
          background: AppColors.emerald50,
          foreground: AppColors.emerald700,
        );
      case AppNotificationType.farrowingTakenBack:
        return (
          icon: Icons.child_friendly_outlined,
          background: AppColors.neutral100,
          foreground: AppColors.neutral600,
        );
      case AppNotificationType.farrowingRecordedByOwner:
        return (
          icon: Icons.savings_rounded,
          background: AppColors.pink50,
          foreground: AppColors.pink700,
        );
      // Matches Owner-side healthAssessmentCreated's own icon/color.
      case AppNotificationType.healthAssessmentCreatedByOwner:
        return (
          icon: Icons.health_and_safety_rounded,
          background: AppColors.emerald50,
          foreground: AppColors.emerald600,
        );
      // Batch 2 — breeding/gestation lifecycle events.
      case AppNotificationType.breedingRecordedByOwner:
        return (
          icon: Icons.favorite_rounded,
          background: AppColors.blue50,
          foreground: AppColors.blue600,
        );
      case AppNotificationType.pregnancyConfirmedByOwner:
        return (
          icon: Icons.task_alt_rounded,
          background: AppColors.teal50,
          foreground: AppColors.teal600,
        );
      // Matches taskReopenedByOwner's own "something was reopened" icon.
      case AppNotificationType.gestationReopenedByOwner:
        return (
          icon: Icons.replay_rounded,
          background: AppColors.amber50,
          foreground: AppColors.amber600,
        );
      // Matches taskDeletedByOwner's own "something was removed" icon.
      case AppNotificationType.breedingRemovedByOwner:
        return (
          icon: Icons.delete_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      // Batch 3 — health-assessment edit/delete and the remaining breeding/
      // farrowing correction events.
      // Same emerald family as healthAssessmentCreatedByOwner — same topic,
      // distinguished by icon shape ("edited" vs "new").
      case AppNotificationType.healthAssessmentUpdatedByOwner:
        return (
          icon: Icons.edit_note_rounded,
          background: AppColors.emerald50,
          foreground: AppColors.emerald600,
        );
      case AppNotificationType.healthAssessmentDeletedByOwner:
        return (
          icon: Icons.delete_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      // Same blue family as breedingRecordedByOwner/rebreedingRecordedByOwner
      // — all breeding-attempt-related — distinguished by icon shape.
      case AppNotificationType.breedingUpdatedByOwner:
        return (
          icon: Icons.edit_rounded,
          background: AppColors.blue50,
          foreground: AppColors.blue600,
        );
      case AppNotificationType.breedingUnsuccessfulByOwner:
        return (
          icon: Icons.cancel_rounded,
          background: AppColors.orange50,
          foreground: AppColors.orange600,
        );
      case AppNotificationType.rebreedingRecordedByOwner:
        return (
          icon: Icons.restart_alt_rounded,
          background: AppColors.blue50,
          foreground: AppColors.blue600,
        );
      // Purple, matching the other caretaker/farm-relationship events
      // (caretakerJoined/invitationDeclined/caretakerLeaveRequested) on the
      // Owner side.
      case AppNotificationType.leaveRequestDeclined:
        return (
          icon: Icons.person_off_rounded,
          background: AppColors.purple50,
          foreground: AppColors.purple600,
        );
      // Red — the most severe of the caretaker/farm-relationship events
      // (access is actually gone, not just a declined request).
      case AppNotificationType.removedFromFarm:
        return (
          icon: Icons.logout_rounded,
          background: AppColors.red50,
          foreground: AppColors.red600,
        );
      case AppNotificationType.sowAttention:
      // Requirement 17 — the Owner-facing types are unreachable in a
      // Caretaker's own list (see _screenFor's comment); fall back to the
      // generic style.
      case AppNotificationType.caretakerJoined:
      case AppNotificationType.invitationDeclined:
      case AppNotificationType.caretakerLeaveRequested:
      case AppNotificationType.taskCompleted:
      case AppNotificationType.farrowingRecorded:
      case AppNotificationType.taskReopened:
      case AppNotificationType.taskCreated:
      case AppNotificationType.taskEdited:
      case AppNotificationType.taskDeleted:
      case AppNotificationType.healthAssessmentCreated:
      case AppNotificationType.healthAssessmentUpdated:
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
      case AppNotificationType.caretakerLeaveRequested:
      case AppNotificationType.taskCompleted:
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
    final days = notification.days;
    switch (notification.type) {
      case AppNotificationType.carePlanningChanged:
        return context.t(
          notification.carePlanningAllowed
              ? 'notifCarePlanningOnBody'
              : 'notifCarePlanningOffBody',
        );
      case AppNotificationType.careUpdatedByCaretaker:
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
        return notification.riskLevel == 'medium'
            ? context.t('notifSowAttentionBodyMedium', {
                'sow': notification.sowNumber ?? '',
              })
            : context.t('notifSowAttentionBody', {
                'sow': notification.sowNumber ?? '',
              });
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
      case AppNotificationType.caretakerLeaveRequested:
      case AppNotificationType.taskCompleted:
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

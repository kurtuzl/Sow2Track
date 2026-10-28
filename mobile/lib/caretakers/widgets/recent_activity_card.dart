import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/health_assessment.dart';
import '../../models/notification.dart';
import '../../notifications/notification_center_sheet.dart'
    show notificationTexts, openNotificationTarget;
import '../../notifications/notification_look.dart';
import '../../shared/widgets/health_icon.dart';
import '../../shared/widgets/lucide_icons.dart';

/// What a caretaker did that the Owner should see — each shown with the
/// bell's own words and icon, so the two always match. Not reminders ("Heat
/// check due", "Care overdue": not something a caretaker did), and not
/// decisions only the Owner makes. A health check comes from the assessments
/// themselves (every risk level, with its dot). Same as Web.
const Set<AppNotificationType> _caretakerActivity = {
  // Sow work
  AppNotificationType.farrowingRecorded,
  AppNotificationType.litterEndRecorded,
  AppNotificationType.heatCheckRecorded,
  AppNotificationType.healthAssessmentUpdated,
  AppNotificationType.careUpdatedByCaretaker,
  // Tasks
  AppNotificationType.taskCompleted,
  AppNotificationType.taskNoteAdded,
  AppNotificationType.taskCreated,
  AppNotificationType.taskEdited,
  AppNotificationType.taskReopened,
  AppNotificationType.taskDeleted,
  // People
  AppNotificationType.caretakerJoined,
  AppNotificationType.invitationDeclined,
  AppNotificationType.caretakerLeaveRequested,
  AppNotificationType.caretakerAccountDeleted,
};

/// How many rows the card keeps (newest first; it scrolls inside).
const int _maxRows = 30;

/// One row: a caretaker's notice, or a caretaker's health check.
typedef _ActivityItem = ({
  String id,
  DateTime? time,
  AppNotification? notice,
  HealthAssessment? assessment,
});

/// "Recent Activity" — everything the farm's caretakers did: sow work
/// (health checks, heat checks, farrowing, weaning, care, pen cleaning /
/// move), tasks, and joining / leaving. Built from data this screen already
/// loads (the Owner's notifications + the farm's health assessments). A
/// caretaker's Undo removes its notice, so it leaves this list too. Tap a
/// row: the same place the bell opens. Same as Web.
class RecentActivityCard extends StatelessWidget {
  const RecentActivityCard({
    super.key,
    required this.notifications,
    required this.healthAssessments,
    required this.ownerUid,
  });

  final List<AppNotification> notifications;
  final List<HealthAssessment> healthAssessments;
  final String? ownerUid;

  List<_ActivityItem> _buildActivity() {
    final items = <_ActivityItem>[
      for (final n in notifications)
        if (_caretakerActivity.contains(n.type))
          (id: 'n-${n.id}', time: n.createdAt, notice: n, assessment: null),
      if (ownerUid != null)
        for (final a in healthAssessments)
          if (a.submittedBy.isNotEmpty && a.submittedBy != ownerUid)
            (
              id: 'assessment-${a.id}',
              // The actual submission time (assessmentDate can be backdated).
              time:
                  a.createdAt ??
                  DateTime.tryParse('${a.assessmentDate}T12:00:00'),
              notice: null,
              assessment: a,
            ),
    ];
    items.sort((x, y) {
      final xt = x.time?.millisecondsSinceEpoch ?? 0;
      final yt = y.time?.millisecondsSinceEpoch ?? 0;
      return yt.compareTo(xt);
    });
    return items.take(_maxRows).toList();
  }

  // Date label + time-of-day, e.g. "Today · 2:05 PM".
  String _formatActivityTime(BuildContext context, DateTime? at) {
    if (at == null) return '';
    // The server's time is UTC — show it in the phone's own (Philippine) time.
    final time = at.toLocal();
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final yesterday = today.subtract(const Duration(days: 1));
    final day = DateTime(time.year, time.month, time.day);
    final clock = DateFormat('h:mm a').format(time);
    final dateLabel = day == today
        ? context.tRead('activityToday')
        : day == yesterday
        ? context.tRead('activityYesterday')
        : '${time.month.toString().padLeft(2, '0')}/${time.day.toString().padLeft(2, '0')}/${time.year}';
    return '$dateLabel · $clock';
  }

  /// A row: the bell's icon in its colour, who did what (their name in
  /// green), a small line, and when — tap opens it.
  Widget _row(
    BuildContext context, {
    required Widget icon,
    required (Color, Color) colours,
    required String text,
    required String? name,
    required Widget? sub,
    required String time,
    bool needsYou = false,
    required VoidCallback onTap,
  }) {
    final who = name ?? '';
    final at = who.isEmpty ? -1 : text.indexOf(who);
    const base = TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.w500,
      color: AppColors.neutral900,
    );
    return InkWell(
      onTap: onTap,
      child: Container(
        color: needsYou ? AppColors.amber50.withValues(alpha: 0.5) : null,
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 36,
              height: 36,
              margin: const EdgeInsets.only(top: 2),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: colours.$1,
                shape: BoxShape.circle,
              ),
              child: icon,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text.rich(
                    at < 0
                        ? TextSpan(text: text)
                        : TextSpan(
                            children: [
                              TextSpan(text: text.substring(0, at)),
                              TextSpan(
                                text: who,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.emerald700,
                                ),
                              ),
                              TextSpan(text: text.substring(at + who.length)),
                            ],
                          ),
                    style: base,
                  ),
                  if (sub != null || needsYou) ...[
                    const SizedBox(height: 2),
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      children: [
                        ?sub,
                        if (needsYou)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 1,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.amber50,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: AppColors.amber200),
                            ),
                            child: Text(
                              context.t('notifLabelActionNeeded'),
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w600,
                                color: AppColors.amber800,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 4),
                  Text(
                    time,
                    style: const TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w500,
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

  Widget _itemRow(BuildContext context, _ActivityItem item) {
    final time = _formatActivityTime(context, item.time);
    final n = item.notice;
    if (n != null) {
      final look = notificationLook(n);
      final colours = notifColours(look.colour);
      final words = notificationTexts(context, n);
      return _row(
        context,
        icon: LucideIcon(look.glyph, size: 18, color: colours.$2),
        colours: colours,
        text: words.body,
        name: n.caretakerName?.trim(),
        sub: Text(
          words.title,
          style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
        ),
        time: time,
        needsYou: look.urgency == NotifUrgency.actionNeeded,
        onTap: () => openNotificationTarget(context, n),
      );
    }
    // A caretaker's health check, with how she was.
    final a = item.assessment!;
    final colours = notifColours(NotifColour.health);
    final (Color dot, String key) = switch (a.riskLevel) {
      HealthAssessment.riskHigh => (AppColors.red700, 'activityRiskAttention'),
      HealthAssessment.riskMedium => (
        AppColors.amber700,
        'activityRiskMonitoring',
      ),
      _ => (AppColors.emerald700, 'activityRiskNormal'),
    };
    final name = a.submittedByName;
    return _row(
      context,
      icon: LucideIcon(healthGlyph, size: 18, color: colours.$2),
      colours: colours,
      text: '$name ${context.t('activityAssessmentFor', {'sow': a.sowNumber})}',
      name: name,
      sub: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            margin: const EdgeInsets.only(right: 4),
            decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
          ),
          Text(
            context.t(key),
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w600,
              color: dot,
            ),
          ),
        ],
      ),
      time: time,
      onTap: () => context.go(
        '/sow-condition',
        extra: HealthNotificationLaunch(sowId: a.sowId, assessmentId: a.id),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final activity = _buildActivity();

    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
        boxShadow: const [
          BoxShadow(
            color: Color(0x0A000000),
            blurRadius: 3,
            offset: Offset(0, 1),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.neutral100)),
            ),
            child: Row(
              children: [
                // Matches Web's Activity (lucide-react, an EKG/pulse line) —
                // a feed/timeline concept, not a lightning bolt.
                const Icon(
                  Icons.timeline_rounded,
                  size: 20,
                  color: AppColors.emerald600,
                ),
                const SizedBox(width: 8),
                Text(
                  context.t('recentActivityTitle'),
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
              ],
            ),
          ),
          if (activity.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
              child: Column(
                children: [
                  const Icon(
                    Icons.timeline_rounded,
                    size: 36,
                    color: AppColors.neutral200,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    context.t('noRecentActivityTitle'),
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    context.t('noRecentActivityDesc'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral400,
                    ),
                  ),
                ],
              ),
            )
          else
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 340),
              child: ListView.separated(
                shrinkWrap: true,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                itemCount: activity.length,
                separatorBuilder: (_, _) =>
                    const Divider(height: 1, color: AppColors.neutral100),
                itemBuilder: (itemContext, index) =>
                    _itemRow(itemContext, activity[index]),
              ),
            ),
          const SizedBox(height: 4),
        ],
      ),
    );
  }
}

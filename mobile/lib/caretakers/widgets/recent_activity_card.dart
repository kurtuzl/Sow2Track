import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/health_assessment.dart';
import '../../models/notification.dart';

enum _ActivityType {
  assessment,
  assessmentAlert,
  taskCompleted,
  taskReopened,
  taskCreated,
  taskEdited,
  taskDeleted,
  farrowingRecorded,
  caretakerJoined,
}

class _ActivityItem {
  const _ActivityItem({
    required this.id,
    required this.type,
    required this.description,
    this.sub,
    this.riskLevel,
    required this.time,
  });

  final String id;
  final _ActivityType type;
  final String description;
  final String? sub;
  final String? riskLevel;
  final DateTime? time;
}

/// Figma `Caretaker.tsx`'s "Recent Activity" — caretaker joined, a
/// caretaker's health assessment (any risk level, including "Normal"), and a
/// caretaker's completed task. Built entirely from data this screen already
/// loads: the existing `caretakerJoined`/`taskCompleted` Owner notifications
/// (Phase 11 — already carry a resolved `caretakerName`), and the farm's
/// full health-assessment list filtered to `submittedBy != ownerUid` (the
/// only way to include every risk level — only medium/high ever generate a
/// `sowAttention` notification). No new backend endpoint or schema.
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

  List<_ActivityItem> _buildActivity(BuildContext context) {
    final items = <_ActivityItem>[];

    for (final n in notifications) {
      if (n.type == AppNotificationType.caretakerJoined) {
        items.add(_ActivityItem(
          id: 'joined-${n.id}',
          type: _ActivityType.caretakerJoined,
          description:
              context.tRead('activityJoinedFarm', {'name': n.caretakerName ?? ''}),
          time: n.createdAt,
        ));
      } else if (n.type == AppNotificationType.taskCompleted) {
        items.add(_ActivityItem(
          id: 'task-${n.id}',
          type: _ActivityType.taskCompleted,
          description:
              context.tRead('activityCompletedTask', {'name': n.caretakerName ?? ''}),
          sub: n.taskTitle,
          time: n.createdAt,
        ));
      } else if (n.type == AppNotificationType.taskReopened) {
        items.add(_ActivityItem(
          id: 'task-${n.id}',
          type: _ActivityType.taskReopened,
          description:
              context.tRead('activityReopenedTask', {'name': n.caretakerName ?? ''}),
          sub: n.taskTitle,
          time: n.createdAt,
        ));
      } else if (n.type == AppNotificationType.taskCreated) {
        items.add(_ActivityItem(
          id: 'task-${n.id}',
          type: _ActivityType.taskCreated,
          description:
              context.tRead('activityCreatedTask', {'name': n.caretakerName ?? ''}),
          sub: n.taskTitle,
          time: n.createdAt,
        ));
      } else if (n.type == AppNotificationType.taskEdited) {
        items.add(_ActivityItem(
          id: 'task-${n.id}',
          type: _ActivityType.taskEdited,
          description:
              context.tRead('activityEditedTask', {'name': n.caretakerName ?? ''}),
          sub: n.taskTitle,
          time: n.createdAt,
        ));
      } else if (n.type == AppNotificationType.taskDeleted) {
        items.add(_ActivityItem(
          id: 'task-${n.id}',
          type: _ActivityType.taskDeleted,
          description:
              context.tRead('activityDeletedTask', {'name': n.caretakerName ?? ''}),
          sub: n.taskTitle,
          time: n.createdAt,
        ));
      } else if (n.type == AppNotificationType.farrowingRecorded) {
        items.add(_ActivityItem(
          id: 'farrowing-${n.id}',
          type: _ActivityType.farrowingRecorded,
          description: context.tRead('activityFarrowedSow', {
            'name': n.caretakerName ?? '',
            'sow': n.sowNumber ?? '',
          }),
          time: n.createdAt,
        ));
      }
      // "healthAssessmentCreated" notifications are deliberately NOT
      // surfaced here — the healthAssessments loop below already covers
      // every Caretaker-submitted assessment (every risk level, with its
      // badge). Adding the notification too would show the same event twice.
    }

    final uid = ownerUid;
    if (uid != null) {
      for (final a in healthAssessments) {
        if (a.submittedBy.isEmpty || a.submittedBy == uid) continue;
        items.add(_ActivityItem(
          id: 'assessment-${a.id}',
          type: a.riskLevel == HealthAssessment.riskLow
              ? _ActivityType.assessment
              : _ActivityType.assessmentAlert,
          description: context.tRead('activityAssessmentFor',
              {'name': a.submittedByName, 'sow': a.sowNumber}),
          sub: a.sowNumber,
          riskLevel: a.riskLevel,
          // The actual submission timestamp, not assessmentDate (a plain
          // calendar date the caretaker can backdate) — otherwise same-day
          // assessments all collapse to the same noon sort key and lose
          // their real order relative to each other and to every other
          // activity type here, which all already sort by a real timestamp
          // (notification.createdAt).
          time: a.createdAt ?? DateTime.tryParse('${a.assessmentDate}T12:00:00'),
        ));
      }
    }

    items.sort((x, y) {
      final xt = x.time?.millisecondsSinceEpoch ?? 0;
      final yt = y.time?.millisecondsSinceEpoch ?? 0;
      return yt.compareTo(xt);
    });
    return items.take(12).toList();
  }

  // Date label + time-of-day, e.g. "Today · 2:05 PM" — every activity type
  // here now carries a real timestamp (see _buildActivity), so the clock
  // time is always meaningful, not just a relative day label.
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

  ({Color bg, IconData icon, Color iconColor}) _iconConfig(_ActivityItem item) {
    switch (item.type) {
      case _ActivityType.assessment:
        return (bg: AppColors.emerald50, icon: Icons.monitor_heart_rounded, iconColor: AppColors.emerald600);
      case _ActivityType.assessmentAlert:
        final high = item.riskLevel == HealthAssessment.riskHigh;
        return (
          bg: high ? AppColors.red50 : AppColors.amber50,
          icon: Icons.monitor_heart_rounded,
          iconColor: high ? AppColors.red600 : AppColors.amber700,
        );
      case _ActivityType.taskCompleted:
        return (bg: AppColors.blue50, icon: Icons.check_circle_rounded, iconColor: AppColors.blue600);
      case _ActivityType.taskReopened:
        return (bg: AppColors.amber50, icon: Icons.replay_rounded, iconColor: AppColors.amber600);
      case _ActivityType.taskCreated:
        return (bg: AppColors.purple50, icon: Icons.assignment_rounded, iconColor: AppColors.purple600);
      case _ActivityType.taskEdited:
        return (bg: AppColors.blue50, icon: Icons.edit_rounded, iconColor: AppColors.blue600);
      case _ActivityType.taskDeleted:
        return (bg: AppColors.red50, icon: Icons.delete_rounded, iconColor: AppColors.red600);
      case _ActivityType.farrowingRecorded:
        return (bg: AppColors.pink50, icon: Icons.savings_rounded, iconColor: AppColors.pink700);
      case _ActivityType.caretakerJoined:
        return (bg: AppColors.emerald50, icon: Icons.people_rounded, iconColor: AppColors.emerald600);
    }
  }

  Widget? _riskBadge(BuildContext context, String? riskLevel) {
    if (riskLevel == null) return null;
    late final Color color;
    late final String label;
    if (riskLevel == HealthAssessment.riskLow) {
      color = AppColors.emerald700;
      label = context.tRead('activityRiskNormal');
    } else if (riskLevel == HealthAssessment.riskMedium) {
      color = AppColors.amber700;
      label = context.tRead('activityRiskMonitoring');
    } else {
      color = AppColors.red700;
      label = context.tRead('activityRiskAttention');
    }
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 6,
          height: 6,
          margin: const EdgeInsets.only(right: 4),
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        Text(
          label,
          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: color),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final activity = _buildActivity(context);

    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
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
                const Icon(Icons.timeline_rounded, size: 20, color: AppColors.emerald600),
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
                  const Icon(Icons.timeline_rounded, size: 36, color: AppColors.neutral200),
                  const SizedBox(height: 8),
                  Text(
                    context.t('noRecentActivityTitle'),
                    style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral500),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    context.t('noRecentActivityDesc'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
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
                separatorBuilder: (_, _) => const Divider(height: 1, color: AppColors.neutral100),
                itemBuilder: (itemContext, index) {
                  final item = activity[index];
                  final cfg = _iconConfig(item);
                  final badge = _riskBadge(itemContext, item.riskLevel);
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 36,
                          height: 36,
                          margin: const EdgeInsets.only(top: 2),
                          decoration: BoxDecoration(color: cfg.bg, shape: BoxShape.circle),
                          child: Icon(cfg.icon, size: 16, color: cfg.iconColor),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                item.description,
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w500,
                                  color: AppColors.neutral900,
                                ),
                              ),
                              if (item.sub != null || badge != null) ...[
                                const SizedBox(height: 2),
                                Wrap(
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  spacing: 6,
                                  children: [
                                    if (item.sub != null)
                                      Text(
                                        item.sub!,
                                        style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
                                      ),
                                    ?badge,
                                  ],
                                ),
                              ],
                              const SizedBox(height: 4),
                              Text(
                                _formatActivityTime(itemContext, item.time),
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
                  );
                },
              ),
            ),
          const SizedBox(height: 4),
        ],
      ),
    );
  }
}

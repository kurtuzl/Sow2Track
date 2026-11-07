import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/breeding.dart';
import '../../models/task.dart';
import '../../core/date_utils.dart';
import '../../core/owner_work.dart';
import 'caretaker_summary.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../tasks/widgets/task_stat_cards.dart';

String _formatDateTime(DateTime? value) {
  if (value == null) return '';
  return DateFormat('MM/dd/yyyy').format(value.toLocal());
}

/// One card in the "Pending Invitations" section — an amber Mail-icon
/// avatar (no name to show an initial for yet — the invited person hasn't
/// linked an account), the email, a "Pending" chip, the farm they were
/// invited to, the invited date, and Resend / Cancel actions only. Issue 11
/// — Create Task/Assign Task were removed: a pending invitation is not an
/// active caretaker and must not be assignable
/// (`assertCaretakerInFarm`/`isCaretakerAssignable` on the backend now reject
/// it too — this is UI parity with that rule, not the only enforcement of
/// it).
class PendingCaretakerCard extends StatelessWidget {
  const PendingCaretakerCard({
    super.key,
    required this.caretaker,
    required this.busy,
    required this.farmName,
    required this.onResend,
    required this.onCancel,
  });

  final Caretaker caretaker;
  final bool busy;

  /// The currently-selected farm's actual name (from `FarmController`), not
  /// this caretaker's own data — an invitation carries no farm name of its
  /// own. Empty until the farm context has loaded; the line is hidden rather
  /// than showing a hardcoded placeholder.
  final String farmName;

  final VoidCallback onResend;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    return _CardShell(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: const BoxDecoration(color: AppColors.amber100, shape: BoxShape.circle),
                alignment: Alignment.center,
                child: const LucideIcon(Lucide.mail, size: 20, color: AppColors.amber700),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      caretaker.email,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Container(
                          width: 6,
                          height: 6,
                          decoration: const BoxDecoration(
                            color: AppColors.amber500,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          context.t('pendingChip'),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.amber700,
                          ),
                        ),
                      ],
                    ),
                    if (farmName.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        context.t('invitedToFarmLabel', {'farmName': farmName}),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                    if (caretaker.invitedAt != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        context.t('invitedOnLabel',
                            {'date': _formatDateTime(caretaker.invitedAt)}),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onResend,
                  child: Text(context.t('resendInvitation')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.red600,
                    side: const BorderSide(color: AppColors.red200),
                  ),
                  onPressed: busy ? null : onCancel,
                  child: Text(context.t('cancelInvitation')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// The Owner's Team Members card — the same card as Web's `TeamMemberCard`:
/// a coloured edge when they're behind (amber due today, red overdue), who
/// on a soft green band with a status pill (On track / Due today / N
/// overdue), three small stat cards (Farrowings, To do, Completed), their
/// next task and the last one they finished, then New Task, Give My Task and
/// View details. Tapping the card opens the details too.
class ActiveCaretakerCard extends StatelessWidget {
  const ActiveCaretakerCard({
    super.key,
    required this.caretaker,
    required this.busy,
    required this.farrowings,
    required this.tasks,
    this.penWork = const [],
    required this.onCreateTask,
    required this.onAssignTask,
    required this.onViewDetails,
    this.onReviewLeaveRequest,
    this.onTap,
    this.onViewOverdue,
    this.onViewTile,
  });

  final Caretaker caretaker;
  final bool busy;

  /// The farrowings you gave this caretaker, soonest first (no sow
  /// assignment any more — every caretaker sees the whole farm).
  final List<Breeding> farrowings;

  /// Their tasks (open and done).
  final List<Task> tasks;

  /// Their pen cleaning / pen move for the sows they farrow — counted with
  /// their tasks, as on their phone and on Web.
  final List<PlanWork> penWork;

  /// Tapping the "N overdue" pill: their details, on the overdue tasks.
  final VoidCallback? onViewOverdue;

  /// Tapping a stat card: their details, on that list.
  final ValueChanged<TaskStat>? onViewTile;

  final VoidCallback onCreateTask;
  final VoidCallback onAssignTask;
  final VoidCallback onViewDetails;

  /// Only called when [caretaker] has a pending leave request (the amber
  /// banner's "Review" link).
  final VoidCallback? onReviewLeaveRequest;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final hasPendingLeave = caretaker.leaveRequest?.isPending ?? false;
    final today = todayString();
    final open = [
      for (final t in tasks)
        if (!t.completed) t,
    ]..sort((a, b) => '${a.dueDate} ${a.dueTime}'.compareTo('${b.dueDate} ${b.dueTime}'));
    final done = [
      for (final t in tasks)
        if (t.completed) t,
    ]..sort((a, b) => (b.completedAt ?? '').compareTo(a.completedAt ?? ''));
    final counts = CaretakerCounts(tasks: tasks, pen: penWork, today: today);
    final tone = counts.tone;
    // Next: the soonest of their open tasks and pen jobs.
    final penNext = ([for (final w in penWork) if (penIsOpen(w)) w]..sort((a, b) => a.date.compareTo(b.date)))
        .firstOrNull;
    final taskNext = open.isEmpty ? null : open.first;
    final next = penNext != null && (taskNext == null || penNext.date.compareTo(taskNext.dueDate) < 0)
        ? (title: penNext.record.name, dueDate: penNext.date, dueTime: '')
        : taskNext == null
            ? null
            : (title: taskNext.title, dueDate: taskNext.dueDate, dueTime: taskNext.dueTime);
    final lastDone = done.isEmpty ? null : done.first;
    String short(String d) => context.fmtDate(d);

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: hasPendingLeave ? AppColors.amber200 : AppColors.neutral200),
          boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1))],
        ),
        child: Container(
          // The coloured edge — only when someone needs attention.
          decoration: tone == CaretakerTone.ok
              ? null
              : BoxDecoration(
                  border: Border(
                    left: BorderSide(
                      color: tone == CaretakerTone.late ? AppColors.red500 : AppColors.amber500,
                      width: 4,
                    ),
                  ),
                ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (hasPendingLeave)
                Container(
                  color: AppColors.amber50,
                  padding: const EdgeInsets.fromLTRB(16, 8, 12, 8),
                  child: Row(
                    children: [
                      const LucideIcon(Lucide.circleAlert, size: 14, color: AppColors.amber600),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          context.t('leaveRequestBannerText', {'name': caretaker.name}),
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.amber800),
                        ),
                      ),
                      InkWell(
                        onTap: onReviewLeaveRequest,
                        child: Text(
                          '${context.t('reviewButton')} →',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.amber700),
                        ),
                      ),
                    ],
                  ),
                ),
              // Who — on a soft green band.
              Container(
                padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xCCECFDF5), Color(0x4DECFDF5), AppColors.white],
                  ),
                  border: Border(bottom: BorderSide(color: Color(0x99D1FAE5))),
                ),
                child: Row(
                  children: [
                    CaretakerAvatar(name: caretaker.name),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            caretaker.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                          ),
                          Text(
                            [
                              caretaker.email,
                              if (caretaker.joinedAt != null)
                                context.t('joinedLabel', {
                                  // In the app language ("Okt 9, 2026" in Tagalog).
                                  'date': formatDate(dateString(caretaker.joinedAt!.toLocal())),
                                }),
                            ].join(' · '),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              // Workload — the Tasks screen's stat cards, small; each opens its list.
              TaskStatCards(
                compact: true,
                padding: const EdgeInsets.fromLTRB(14, 14, 14, 10),
                dueToday: counts.dueToday,
                overdue: counts.overdue,
                upcoming: counts.upcoming,
                completed: counts.done,
                selected: null,
                onTap: (s) => onViewTile != null ? onViewTile!(s) : onViewDetails(),
              ),
              // Next task · last done.
              Container(
                margin: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                decoration: BoxDecoration(
                  color: AppColors.neutral50,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.neutral100),
                ),
                child: Column(
                  children: [
                    _InfoLine(
                      key: const Key('team-member-next'),
                      icon: Lucide.calendarClock,
                      iconColor: AppColors.emerald600,
                      label: context.t('ctNextTaskLabel'),
                      text: next?.title ?? context.t('ctNoOpenTasks'),
                      strong: next != null,
                      trailing: next == null
                          ? null
                          : '${next.dueDate == today ? context.t('planCheckToday') : short(next.dueDate)}'
                              '${next.dueTime.isNotEmpty ? ', ${formatTimeString12h(next.dueTime)}' : ''}',
                      trailingRed: next != null && next.dueDate.compareTo(today) < 0,
                    ),
                    const Divider(height: 1, color: AppColors.neutral100),
                    _InfoLine(
                      key: const Key('team-member-last-done'),
                      icon: Lucide.rotateCcwClock,
                      iconColor: AppColors.neutral400,
                      label: context.t('ctLastDoneLabel'),
                      text: lastDone?.title ?? context.t('ctNothingDoneYet'),
                      strong: lastDone != null,
                      trailing: lastDone?.completedAt == null
                          ? null
                          : _shortDateTime(DateTime.parse(lastDone!.completedAt!).toLocal()),
                    ),
                  ],
                ),
              ),
              // Actions — New Task first.
              Container(
                padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
                decoration: const BoxDecoration(
                  color: Color(0x66FAFAFA),
                  border: Border(top: BorderSide(color: AppColors.neutral100)),
                ),
                child: Row(
                  children: [
                    // The two buttons use the room left by "View details";
                    // they shrink a little only when they don't fit (a
                    // narrow phone, a long word) — never past the card.
                    Expanded(
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              _SmallButton(
                                primary: true,
                                icon: Lucide.plus,
                                label: context.t('newTaskButton'),
                                onPressed: busy ? null : onCreateTask,
                              ),
                              const SizedBox(width: 8),
                              _SmallButton(
                                icon: Lucide.hand,
                                label: context.t('assignTaskButton'),
                                onPressed: busy ? null : onAssignTask,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 4),
                    TextButton(
                      key: const Key('team-member-details'),
                      onPressed: onViewDetails,
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.emerald700,
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                        minimumSize: const Size(0, 36),
                        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(context.t('ctViewDetails')),
                          const LucideIcon(Lucide.chevronRight, size: 16, color: AppColors.emerald700),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "Okt 23, 9:00 AM" — the day in the app language, no year.
String _shortDateTime(DateTime d) {
  final day = formatDate(dateString(d)).replaceFirst(RegExp(r',? \d{4}$'), '');
  return '$day, ${formatClockTime(d)}';
}

/// "Next task · Clean pen · Oct 23, 9:00 AM" — one line of the small box.
class _InfoLine extends StatelessWidget {
  const _InfoLine({
    super.key,
    required this.icon,
    required this.iconColor,
    required this.label,
    required this.text,
    required this.strong,
    this.trailing,
    this.trailingRed = false,
  });

  final LucideGlyph icon;
  final Color iconColor;
  final String label;
  final String text;
  final bool strong;
  final String? trailing;
  final bool trailingRed;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      child: Row(
        children: [
          LucideIcon(icon, size: 14, color: iconColor),
          const SizedBox(width: 6),
          SizedBox(
            width: 72,
            child: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          ),
          Expanded(
            child: Text(
              text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12,
                fontWeight: strong ? FontWeight.w500 : FontWeight.w400,
                color: strong ? AppColors.neutral900 : AppColors.neutral500,
              ),
            ),
          ),
          if (trailing != null) ...[
            const SizedBox(width: 8),
            Text(
              trailing!,
              style: TextStyle(
                fontSize: 12,
                fontWeight: trailingRed ? FontWeight.w500 : FontWeight.w400,
                color: trailingRed ? AppColors.red600 : AppColors.neutral500,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// The card's two action buttons — green New Task, white Give My Task.
class _SmallButton extends StatelessWidget {
  const _SmallButton({required this.icon, required this.label, required this.onPressed, this.primary = false});

  final LucideGlyph icon;
  final String label;
  final VoidCallback? onPressed;
  final bool primary;

  @override
  Widget build(BuildContext context) {
    const size = Size(0, 36);
    const padding = EdgeInsets.symmetric(horizontal: 12);
    const text = TextStyle(fontSize: 13, fontWeight: FontWeight.w600);
    final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(10));
    return primary
        ? FilledButton.icon(
            onPressed: onPressed,
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.emerald600,
              foregroundColor: AppColors.white,
              minimumSize: size,
              padding: padding,
              textStyle: text,
              shape: shape,
            ),
            icon: const LucideIcon(Lucide.plus, size: 16, color: AppColors.white),
            label: Text(label),
          )
        : OutlinedButton.icon(
            onPressed: onPressed,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.neutral700,
              backgroundColor: AppColors.white,
              side: const BorderSide(color: AppColors.neutral200),
              minimumSize: size,
              padding: padding,
              textStyle: text,
              shape: shape,
            ),
            icon: LucideIcon(icon, size: 16, color: AppColors.emerald600),
            label: Text(label),
          );
  }
}

class _CardShell extends StatelessWidget {
  const _CardShell({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      child: child,
    );
  }
}

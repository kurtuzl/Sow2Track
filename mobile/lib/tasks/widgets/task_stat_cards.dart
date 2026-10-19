import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';

/// An open Heat Check task's check window (any day in it does the check).
typedef HeatTaskWindow = ({int round, String from, String to});

/// Past due — or, for a Heat Check task, past its window's last day.
bool isTaskOverdue(Task t, [HeatTaskWindow? win]) => win != null
    ? !t.completed && todayString().compareTo(win.to) > 0
    : taskStatus(completed: t.completed, dueDate: t.dueDate, dueTime: t.dueTime) == TaskStatus.overdue;

/// Which stat card is selected (its filter is the current one), if any.
enum TaskStat { dueToday, overdue, upcoming, completed }

/// Not completed, due on today's date, and its time hasn't passed yet (then
/// it's Overdue) — the Due Today tab and stat card on the Owner and
/// Caretaker Tasks screens.
bool isTaskDueToday(Task t, [HeatTaskWindow? win]) => win != null
    // A Heat Check task: any day in its window.
    ? !t.completed && todayString().compareTo(win.from) >= 0 && todayString().compareTo(win.to) <= 0
    : !t.completed &&
        t.dueDate == todayString() &&
        taskStatus(completed: false, dueDate: t.dueDate, dueTime: t.dueTime) != TaskStatus.overdue;

/// Not completed and due after today — the Upcoming tab / stat card / card
/// state. Every active task is exactly one of overdue (before today), due
/// today, or upcoming.
bool isTaskUpcoming(Task t, [HeatTaskWindow? win]) => win != null
    ? !t.completed && todayString().compareTo(win.from) < 0
    : !t.completed && t.dueDate.compareTo(todayString()) > 0;

/// Figma `Tasks.tsx` stat cards, shared by the Owner and Caretaker Tasks
/// screens: Due Today (amber), Overdue (red), Upcoming (neutral), Completed
/// (green) — a 2×2 grid so the labels stay readable on a phone. Each card
/// shows its count; tapping one calls [onTap] (the screen applies or clears
/// that filter); the [selected] one gets a stronger border + ring.
class TaskStatCards extends StatelessWidget {
  const TaskStatCards({
    super.key,
    required this.dueToday,
    required this.overdue,
    required this.upcoming,
    required this.completed,
    required this.selected,
    required this.onTap,
    this.padding = const EdgeInsets.fromLTRB(24, 20, 24, 4),
    this.compact = false,
  });

  /// Around the grid (the Tasks screen's by default).
  final EdgeInsets padding;

  /// The caretaker card's smaller cards.
  final bool compact;

  final int dueToday;
  final int overdue;
  final int upcoming;
  final int completed;
  final TaskStat? selected;
  final ValueChanged<TaskStat> onTap;

  @override
  Widget build(BuildContext context) {
    final stats = [
      (TaskStat.dueToday, 'dueToday', dueToday, context.t('taskStatDueToday'), AppColors.amber50,
          AppColors.amber200, AppColors.amber500, AppColors.amber100, AppColors.amber700),
      (TaskStat.overdue, 'overdue', overdue, context.t('taskStatOverdue'), AppColors.red50, AppColors.red200,
          AppColors.red500, AppColors.red100, AppColors.red700),
      (TaskStat.upcoming, 'upcoming', upcoming, context.t('taskStatUpcoming'), AppColors.white,
          AppColors.neutral200, AppColors.neutral500, AppColors.neutral100, AppColors.neutral700),
      (TaskStat.completed, 'completed', completed, context.t('taskStatCompleted'), AppColors.emerald50,
          AppColors.emerald200, AppColors.emerald500, AppColors.emerald100, AppColors.emerald700),
    ];
    Widget cell(int i) => Expanded(
              child: Builder(builder: (context) {
                final (value, key, count, label, bg, border, activeBorder, ring, text) = stats[i];
                final active = selected == value;
                return Material(
                  key: Key('taskStat-$key'),
                  color: bg,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: BorderSide(color: active ? activeBorder : border, width: 2),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => onTap(value),
                    child: Container(
                      decoration: active
                          ? BoxDecoration(
                              borderRadius: BorderRadius.circular(10),
                              boxShadow: [BoxShadow(color: ring, spreadRadius: 2)],
                            )
                          : null,
                      padding: EdgeInsets.symmetric(horizontal: 12, vertical: compact ? 8 : 12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '$count',
                            key: Key('statValue-$key'),
                            style: TextStyle(fontSize: compact ? 20 : 24, fontWeight: FontWeight.w700, color: text),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: text.withValues(alpha: 0.8),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              }),
            );
    final gap = compact ? 8.0 : 12.0;
    return Padding(
      padding: padding,
      child: Column(
        children: [
          Row(children: [cell(0), SizedBox(width: gap), cell(1)]),
          SizedBox(height: gap),
          Row(children: [cell(2), SizedBox(width: gap), cell(3)]),
        ],
      ),
    );
  }
}

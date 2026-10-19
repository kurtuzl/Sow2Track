import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../state/auth_controller.dart';
import '../../core/heat_calendar.dart';
import '../../state/breeding_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import 'task_stat_cards.dart' show HeatTaskWindow;

/// An open Heat Check task's check window — from this side's own data
/// (the Owner's, or the caretaker's), else null. Same as Web's
/// `heatTaskWindow`.
HeatTaskWindow? heatTaskWindowOf(BuildContext context, Task task) {
  if (task.completed || !task.isHeatCheck) return null;
  final caretaker = context.read<AuthController>().isCaretaker;
  final breedings = caretaker
      ? context.watch<MyHomeController?>()?.breedings
      : context.watch<BreedingController?>()?.breedings;
  final checks = caretaker
      ? context.watch<MyPregnancyCheckController?>()?.checks
      : context.watch<PregnancyCheckController?>()?.checks;
  if (breedings == null || checks == null) return null;
  return heatTaskWindow(
    sowId: task.sowId,
    dueDate: task.dueDate,
    breedings: breedings,
    checks: checks,
    today: todayString(),
  );
}

/// Relative hints only for dates within this many days of today.
const int _relativeDaysLimit = 30;

/// A task card's readable due line — same as Web's Tasks cards: calendar +
/// clock icons, "Today" / "Tomorrow" for an active task (else "Oct 2, 2026"),
/// the 12-hour time, and a relative hint ("6 days ago" / "in 7 days") for an
/// active task within a month. Completed tasks show the plain date.
/// [color] / [emphasized] carry the card state (red / amber / neutral).
class TaskDueLine extends StatelessWidget {
  const TaskDueLine({super.key, required this.task, required this.color, this.emphasized = false});

  final Task task;
  final Color color;
  final bool emphasized;

  @override
  Widget build(BuildContext context) {
    final language = context.watch<AuthController>().language;
    final style = TextStyle(
      fontSize: 12,
      fontWeight: emphasized ? FontWeight.w500 : FontWeight.w400,
      color: color,
    );
    // A Heat Check task: any day in its window; the time only rings the reminder.
    final win = heatTaskWindowOf(context, task);
    if (win != null) {
      String short(String d) => formatReadableDate(d, language).replaceFirst(RegExp(r',? \d{4}$'), '');
      return Wrap(
        key: const Key('taskDueLine'),
        spacing: 6,
        runSpacing: 2,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              LucideIcon(Lucide.calendarDays, size: 13, color: color),
              const SizedBox(width: 4),
              Text(
                context.t('workCheckAnyDay', {'from': short(win.from), 'to': short(win.to)}),
                key: const Key('taskHeatWindow'),
                style: style,
              ),
            ],
          ),
          if (task.dueTime.isNotEmpty) ...[
            Text('·', style: style),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                LucideIcon(Lucide.clock, size: 13, color: color),
                const SizedBox(width: 4),
                Text(
                  context.t('heatTaskReminderLine', {
                    'date': short(task.dueDate),
                    'time': formatTimeString12h(task.dueTime),
                  }),
                  key: const Key('taskHeatReminder'),
                  style: style,
                ),
              ],
            ),
          ],
        ],
      );
    }
    final days = daysFromToday(task.dueDate);
    final active = !task.completed;
    final dateText = active && days == 0
        ? context.t('dueDateToday')
        : active && days == 1
            ? context.t('dueDateTomorrow')
            : formatReadableDate(task.dueDate, language);
    final String? relative = !active
        ? null
        : days < 0 && days >= -_relativeDaysLimit
            ? context.t(days == -1 ? 'dueDaysAgoOne' : 'dueDaysAgoMany', {'n': -days})
            : days > 1 && days <= _relativeDaysLimit
                ? context.t('dueInDaysMany', {'n': days})
                : null;

    return Wrap(
      key: const Key('taskDueLine'),
      spacing: 6,
      runSpacing: 2,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            LucideIcon(Lucide.calendarDays, size: 13, color: color),
            const SizedBox(width: 4),
            Text(dateText, key: const Key('taskDueDate'), style: style),
          ],
        ),
        if (task.dueTime.isNotEmpty) ...[
          Text('·', style: style),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              LucideIcon(Lucide.clock, size: 13, color: color),
              const SizedBox(width: 4),
              Text(formatTimeString12h(task.dueTime), key: const Key('taskDueTime'), style: style),
            ],
          ),
        ],
        if (relative != null)
          Text(
            '($relative)',
            key: const Key('taskDueRelative'),
            style: style.copyWith(color: color.withValues(alpha: 0.8)),
          ),
      ],
    );
  }
}

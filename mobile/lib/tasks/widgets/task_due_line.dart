import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../state/auth_controller.dart';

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

    final style = TextStyle(
      fontSize: 12,
      fontWeight: emphasized ? FontWeight.w500 : FontWeight.w400,
      color: color,
    );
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

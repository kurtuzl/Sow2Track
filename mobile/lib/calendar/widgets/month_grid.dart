import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../calendar_event.dart';

class MonthGridCell {
  const MonthGridCell(this.date, {required this.inMonth});
  final DateTime date;
  final bool inMonth;
}

/// A Sun–Sat month grid, ported from the Web `buildGrid` — leading days from the
/// previous month, trailing days from the next, padded to whole weeks.
List<MonthGridCell> buildMonthGrid(int year, int month) {
  final first = DateTime(year, month, 1);
  final daysInMonth = DateTime(year, month + 1, 0).day;
  final prevLast = DateTime(year, month, 0).day;
  final startDow = first.weekday % 7; // Dart: Mon=1..Sun=7 -> Sun=0..Sat=6

  final cells = <MonthGridCell>[
    for (var i = startDow - 1; i >= 0; i--)
      MonthGridCell(DateTime(year, month - 1, prevLast - i), inMonth: false),
    for (var d = 1; d <= daysInMonth; d++)
      MonthGridCell(DateTime(year, month, d), inMonth: true),
  ];
  final remainder = cells.length % 7 == 0 ? 0 : 7 - (cells.length % 7);
  for (var d = 1; d <= remainder; d++) {
    cells.add(MonthGridCell(DateTime(year, month + 1, d), inMonth: false));
  }
  return cells;
}

/// The monthly calendar card: weekday header + a 7-column day grid. Each day
/// shows up to [maxChips] event chips and a "+N more" overflow line.
class MonthGrid extends StatelessWidget {
  const MonthGrid({
    super.key,
    required this.year,
    required this.month,
    required this.todayIso,
    required this.eventsForDate,
    required this.onEventTap,
    this.maxChips = 2,
  });

  final int year;
  final int month;
  final String todayIso;
  final List<CalEvent> Function(String iso) eventsForDate;
  final ValueChanged<CalEvent> onEventTap;
  final int maxChips;

  @override
  Widget build(BuildContext context) {
    final cells = buildMonthGrid(year, month);

    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral200),
      ),
      padding: const EdgeInsets.all(8),
      child: Column(
        children: [
          Row(
            children: [
              for (final d in const [
                'SUN',
                'MON',
                'TUE',
                'WED',
                'THU',
                'FRI',
                'SAT'
              ])
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 8, top: 4),
                    child: Text(
                      d,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 0.5,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ),
                ),
            ],
          ),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: cells.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 7,
              childAspectRatio: 0.62,
            ),
            itemBuilder: (context, i) {
              final cell = cells[i];
              final iso = dateString(cell.date);
              final events = eventsForDate(iso);
              final isToday = iso == todayIso;

              return Container(
                decoration: BoxDecoration(
                  border: Border.all(color: AppColors.neutral100),
                  color: cell.inMonth
                      ? AppColors.white
                      : AppColors.neutral50.withValues(alpha: 0.5),
                ),
                padding: const EdgeInsets.all(3),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Container(
                        width: 22,
                        height: 22,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: isToday
                              ? AppColors.emerald500
                              : Colors.transparent,
                          shape: BoxShape.circle,
                        ),
                        child: Text(
                          '${cell.date.day}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: isToday
                                ? AppColors.white
                                : cell.inMonth
                                    ? AppColors.neutral700
                                    : AppColors.neutral300,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 2),
                    for (final event in events.take(maxChips))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 2),
                        child: _EventChip(
                          event: event,
                          onTap: () => onEventTap(event),
                        ),
                      ),
                    if (events.length > maxChips)
                      Text(
                        '+${events.length - maxChips} more',
                        style: const TextStyle(
                          fontSize: 9,
                          color: AppColors.neutral400,
                        ),
                      ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _EventChip extends StatelessWidget {
  const _EventChip({required this.event, required this.onTap});

  final CalEvent event;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(event.category);
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 2),
        decoration: BoxDecoration(
          color: cfg.background,
          borderRadius: BorderRadius.circular(4),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(cfg.icon, size: 8, color: cfg.foreground),
            const SizedBox(width: 2),
            Expanded(
              child: Text(
                event.primary,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 9,
                  fontWeight: FontWeight.w700,
                  color: cfg.foreground,
                  height: 1.1,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

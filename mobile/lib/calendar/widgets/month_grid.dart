import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';

/// The calendar days for [month] — leading `null`s for the weekday offset of the
/// 1st, then `1..daysInMonth`. Matches Figma `Calendar.tsx`: no leading/trailing
/// days from adjacent months, no whole-week padding.
List<int?> buildMonthGrid(int year, int month) {
  final firstDow = DateTime(year, month, 1).weekday % 7; // Mon=1..Sun=7 → Sun=0
  final daysInMonth = DateTime(year, month + 1, 0).day;
  return [
    ...List<int?>.filled(firstDow, null),
    ...List<int?>.generate(daysInMonth, (i) => i + 1),
  ];
}

/// Month grid — Figma `Calendar.tsx`: a `Sun … Sat` header row, then a
/// `grid-cols-7` of day cells. Each cell is just the day number plus up to two
/// tiny category dots; "today" fills the whole cell with an emerald `rounded-lg`
/// background. The grid itself has no card border — it sits inside the white
/// header block.
class MonthGrid extends StatelessWidget {
  const MonthGrid({
    super.key,
    required this.year,
    required this.month,
    required this.todayDay,
    required this.dotsForDay,
  });

  final int year;
  final int month;

  /// Day-of-month that is "today", or null when the visible month isn't the
  /// current one.
  final int? todayDay;

  /// Up to two dot colours for [day] (unfiltered — all categories).
  final List<Color> Function(int day) dotsForDay;

  @override
  Widget build(BuildContext context) {
    final cells = buildMonthGrid(year, month);
    final rows = <Widget>[];
    for (var i = 0; i < cells.length; i += 7) {
      final week = <int?>[
        ...cells.sublist(i, (i + 7).clamp(0, cells.length)),
      ];
      while (week.length < 7) {
        week.add(null);
      }
      rows.add(Row(
        children: [
          for (final day in week)
            Expanded(
              child: day == null
                  ? const SizedBox(height: 40)
                  : _DayCell(
                      day: day,
                      isToday: day == todayDay,
                      dots: dotsForDay(day),
                    ),
            ),
        ],
      ));
    }

    return Column(
      children: [
        Row(
          children: [
            for (final key in const [
              'dayAbbrSun',
              'dayAbbrMon',
              'dayAbbrTue',
              'dayAbbrWed',
              'dayAbbrThu',
              'dayAbbrFri',
              'dayAbbrSat',
            ])
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Text(
                    context.t(key),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral400,
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 4),
        ...rows,
      ],
    );
  }
}

class _DayCell extends StatelessWidget {
  const _DayCell({
    required this.day,
    required this.isToday,
    required this.dots,
  });

  final int day;
  final bool isToday;
  final List<Color> dots;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.all(1),
      padding: const EdgeInsets.symmetric(vertical: 6),
      decoration: BoxDecoration(
        color: isToday ? AppColors.emerald600 : null,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            '$day',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: isToday ? AppColors.white : AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 4),
          SizedBox(
            height: 6,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (final color in dots)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 1),
                    child: Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: isToday ? color.withValues(alpha: 0.8) : color,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

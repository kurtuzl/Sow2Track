import 'package:flutter/material.dart';

import '../../../calendar/widgets/month_grid.dart' show buildMonthGrid;
import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../shared/widgets/lucide_icons.dart';

/// Caretaker-only month grid — visually identical to Owner's `MonthGrid`
/// (`calendar/widgets/month_grid.dart`, reused via `buildMonthGrid` for the
/// day-of-month layout), plus the Figma `Calendar.tsx` day-selection ring
/// Owner's Calendar never implemented: tapping a day highlights it
/// (`bg-emerald-100 ring-2 ring-emerald-400`, or solid emerald if it's also
/// "today") and reports the tap to the caller. A new, Caretaker-only widget
/// rather than a change to Owner's `MonthGrid`/`_DayCell`, which has no
/// selection concept at all.
class CaretakerMonthGrid extends StatelessWidget {
  const CaretakerMonthGrid({
    super.key,
    required this.year,
    required this.month,
    required this.todayDay,
    required this.selectedDay,
    required this.dotsForDay,
    this.doneForDay,
    this.heatForDay,
    required this.onDayTap,
  });

  final int year;
  final int month;

  /// Day-of-month that is "today", or null when the visible month isn't the
  /// current one.
  final int? todayDay;

  /// Day-of-month currently selected, or null when nothing is selected.
  final int? selectedDay;

  /// Up to two dot colours for [day] (unfiltered — all categories).
  final List<Color> Function(int day) dotsForDay;

  /// True when [day] had tasks completed — they're hidden from the dots,
  /// and a small ✓ marks the day instead (tap it to see them in the list).
  final bool Function(int day)? doneForDay;

  /// True when [day] is inside an open heat check window — a short indigo
  /// line under the date (the window is listed once when a day is tapped).
  final bool Function(int day)? heatForDay;

  final ValueChanged<int> onDayTap;

  @override
  Widget build(BuildContext context) {
    final cells = buildMonthGrid(year, month);
    final rows = <Widget>[];
    for (var i = 0; i < cells.length; i += 7) {
      final week = <int?>[...cells.sublist(i, (i + 7).clamp(0, cells.length))];
      while (week.length < 7) {
        week.add(null);
      }
      rows.add(Row(
        children: [
          for (final day in week)
            Expanded(
              child: day == null
                  ? const SizedBox(height: 40)
                  : _CaretakerDayCell(
                      day: day,
                      isToday: day == todayDay,
                      isSelected: day == selectedDay,
                      dots: dotsForDay(day),
                      done: doneForDay?.call(day) ?? false,
                      heat: heatForDay?.call(day) ?? false,
                      onTap: () => onDayTap(day),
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

class _CaretakerDayCell extends StatelessWidget {
  const _CaretakerDayCell({
    required this.day,
    required this.isToday,
    required this.isSelected,
    required this.dots,
    this.done = false,
    this.heat = false,
    required this.onTap,
  });

  final int day;
  final bool isToday;
  final bool isSelected;
  final List<Color> dots;

  /// The day had completed tasks — shown as a tiny ✓ after the dots.
  final bool done;

  /// Inside an open heat check window: a short indigo line under the date.
  final bool heat;
  final VoidCallback onTap;

  /// Tailwind `emerald-400` — Figma's selected-day ring colour. Not part of
  /// `AppColors` since it's a one-off, Calendar-selection-only accent (same
  /// precedent as the inline pink sow-chip colours elsewhere in this app).
  static const _emerald400 = Color(0xFF34D399);

  @override
  Widget build(BuildContext context) {
    // Figma: `today` takes precedence over `isSelected` when a day is both.
    final showSelectedRing = isSelected && !isToday;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        margin: const EdgeInsets.all(1),
        padding: const EdgeInsets.symmetric(vertical: 6),
        decoration: BoxDecoration(
          color: isToday
              ? AppColors.emerald600
              : (showSelectedRing ? AppColors.emerald100 : null),
          borderRadius: BorderRadius.circular(8),
          border: showSelectedRing ? Border.all(color: _emerald400, width: 2) : null,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              '$day',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w500,
                color: isToday
                    ? AppColors.white
                    : (showSelectedRing ? AppColors.emerald700 : AppColors.neutral900),
              ),
            ),
            const SizedBox(height: 2),
            Container(
              key: heat ? ValueKey('dayHeat-$day') : null,
              width: 22,
              height: 3,
              decoration: BoxDecoration(
                color: heat ? (isToday ? AppColors.white : AppColors.indigo500) : Colors.transparent,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 2),
            SizedBox(
              height: 9,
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
                  if (done)
                    Padding(
                      padding: const EdgeInsets.only(left: 1),
                      child: LucideIcon(
                        Lucide.check,
                        key: ValueKey('dayDone-$day'),
                        size: 9,
                        color: isToday ? AppColors.white : AppColors.emerald600,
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

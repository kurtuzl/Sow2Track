import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../calendar_event.dart' show HeatDayLines;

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
    this.doneForDay,
    this.heatForDay,
    this.selectedDay,
    this.onDayTap,
  });

  final int year;
  final int month;

  /// Day-of-month that is "today", or null when the visible month isn't the
  /// current one.
  final int? todayDay;

  /// Up to two dot colours for [day] (unfiltered — all categories).
  final List<Color> Function(int day) dotsForDay;

  /// True when [day] had tasks completed — they're hidden from the dots,
  /// and a small ✓ marks the day instead (tap it to see them in the list).
  final bool Function(int day)? doneForDay;

  /// [day]'s heat check lines — one per sow in her window, a dot on her
  /// last day (the windows are listed when a day is tapped).
  final HeatDayLines Function(int day)? heatForDay;

  /// Day-of-month currently selected, or null when nothing is selected.
  final int? selectedDay;

  /// Non-null enables Figma `Calendar.tsx`'s day-tap selection (ring
  /// highlight); omitted, cells render as plain, non-interactive squares.
  final ValueChanged<int>? onDayTap;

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
                      isSelected: day == selectedDay,
                      dots: dotsForDay(day),
                      done: doneForDay?.call(day) ?? false,
                      heat: heatForDay?.call(day),
                      onTap: onDayTap == null ? null : () => onDayTap!(day),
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
    required this.isSelected,
    required this.dots,
    this.done = false,
    this.heat,
    required this.onTap,
  });

  final int day;
  final bool isToday;
  final bool isSelected;
  final List<Color> dots;

  /// The day had completed tasks — shown as a tiny ✓ after the dots.
  final bool done;

  /// Its heat check lines (null — no heat windows this month).
  final HeatDayLines? heat;
  final VoidCallback? onTap;

  /// Tailwind `emerald-400` — Figma's selected-day ring colour. Matches
  /// `CaretakerMonthGrid`'s `_emerald400` (one-off accent, not in [AppColors]).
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
            if (heat != null && heat!.lanes.isNotEmpty)
              HeatDayLinesView(day: day, lines: heat!, color: AppColors.amber500, isToday: isToday)
            else
              const SizedBox(height: 3),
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

/// A day's heat check lines — one thin line per sow in her window (each keeps
/// her own row across the week), a dot on her last day, "+N" past the
/// lanes shown. Shared by the Owner's and the Caretaker's month grid.
class HeatDayLinesView extends StatelessWidget {
  const HeatDayLinesView({
    super.key,
    required this.day,
    required this.lines,
    required this.color,
    required this.isToday,
  });

  final int day;
  final HeatDayLines lines;
  final Color color;
  final bool isToday;

  @override
  Widget build(BuildContext context) {
    final c = isToday ? AppColors.white : color;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final (i, slot) in lines.lanes.indexed)
          Padding(
            padding: EdgeInsets.only(top: i == 0 ? 0 : 4, left: 3, right: 3),
            child: SizedBox(
              height: 6,
              child: slot == null
                  ? null
                  : Row(
                      key: ValueKey('dayHeat-$day-$i'),
                      children: [
                        Expanded(
                          child: Container(
                            height: 2.5,
                            decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(2)),
                          ),
                        ),
                        // Her last day.
                        if (slot) ...[
                          const SizedBox(width: 1),
                          Container(
                            key: ValueKey('dayHeatLast-$day-$i'),
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(color: c, shape: BoxShape.circle),
                          ),
                        ],
                      ],
                    ),
            ),
          ),
        if (lines.more > 0)
          Text(
            '+${lines.more}',
            key: ValueKey('dayHeatMore-$day'),
            style: TextStyle(fontSize: 8, height: 1.1, fontWeight: FontWeight.w700, color: c),
          ),
      ],
    );
  }
}

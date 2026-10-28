import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../calendar_event.dart';

/// Shared by the Owner and Caretaker calendars so both match Web's
/// Farm Calendar: the colour legend, the coloured category filter chips,
/// the Overdue · Due today · Next 7 days counts, "Show done", and the
/// "Today" button.

/// Chip colours per filter — same as Web's `tabClasses`: white with a soft
/// border in the kind's colour; the chosen one fills with it. `null` = All.
({Color activeBg, Color idleBg, Color idleFg, Color idleBorder}) _chipColors(CalCategory? c) =>
    switch (c) {
      null => (activeBg: AppColors.emerald600, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.neutral200),
      CalCategory.heatCheck => (activeBg: AppColors.amber500, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.amber200),
      CalCategory.healthMonitoring => (activeBg: AppColors.emerald700, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.emerald300),
      CalCategory.vaccination => (activeBg: AppColors.pink600, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.pink200),
      CalCategory.expectedFarrowing => (activeBg: AppColors.emerald600, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.emerald200),
      CalCategory.general => (activeBg: AppColors.cyan600, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.cyan200),
      CalCategory.cleaning => (activeBg: AppColors.cyan600, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.cyan200),
      CalCategory.feeding => (activeBg: AppColors.orange500, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.orange200),
      CalCategory.farrowing => (activeBg: AppColors.blue600, idleBg: AppColors.white, idleFg: AppColors.neutral700, idleBorder: AppColors.blue200),
    };

/// Horizontally scrolling row of coloured category chips (All, Expected
/// Farrowing, General, …) — replaces the old dropdown, same as Web.
class CalendarFilterChips extends StatelessWidget {
  const CalendarFilterChips({
    super.key,
    required this.value,
    required this.options,
    required this.onChanged,
  });

  final CalCategory? value;
  final List<({String label, CalCategory? value})> options;
  final ValueChanged<CalCategory?> onChanged;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      key: const Key('calendarFilterChips'),
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final (i, o) in options.indexed) ...[
            if (i > 0) const SizedBox(width: 8),
            _FilterChip(
              key: Key('calendarChip-${o.value?.name ?? 'all'}'),
              label: o.label,
              active: value == o.value,
              colors: _chipColors(o.value),
              dot: o.value == null ? null : calCategoryConfig(o.value!).dot,
              kind: o.value,
              onTap: () => onChanged(o.value),
            ),
          ],
        ],
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    super.key,
    required this.label,
    required this.active,
    required this.colors,
    required this.onTap,
    this.dot,
    this.kind,
  });

  /// The category's colour (null for All).
  final Color? dot;

  /// The kind (null for All) — its own tint when chosen.
  final CalCategory? kind;
  final String label;
  final bool active;
  final ({Color activeBg, Color idleBg, Color idleFg, Color idleBorder}) colors;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    // Calm white chips with a colour dot; the chosen one is tinted with its
    // own colour — All fills green (same as Web).
    final tint = kind == null ? null : calCategoryConfig(kind!);
    final bg = !active ? AppColors.white : (tint?.pillBackground ?? colors.activeBg);
    final fg = !active ? AppColors.neutral700 : (tint?.pillForeground ?? AppColors.white);
    return Material(
      color: bg,
      shape: StadiumBorder(
        side: BorderSide(color: !active ? AppColors.neutral200 : (tint?.dot ?? colors.activeBg)),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (dot != null) ...[
                Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
                ),
                const SizedBox(width: 6),
              ],
              Text(
                label,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: active ? FontWeight.w600 : FontWeight.w500,
                  color: fg,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Category colour legend (dot + label), same as Web's header legend — it
/// explains the dots on the month grid.
class CalendarLegend extends StatelessWidget {
  const CalendarLegend({super.key});

  // The kinds of work, same as the filter chips (Farm Tasks = General,
  // Cleaning and the old kinds).
  static final _categories = [
    for (final o in calendarKindOptions)
      if (o.value != null) o,
  ];

  @override
  Widget build(BuildContext context) {
    return Wrap(
      key: const Key('calendarLegend'),
      spacing: 14,
      runSpacing: 6,
      children: [
        for (final o in _categories)
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: calCategoryConfig(o.value!).dot, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Text(
                context.t(o.labelKey),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
              ),
            ],
          ),
      ],
    );
  }
}

/// Overdue · Due today · Next 7 days — tap one: the list shows only those
/// (tap again: all). Same as Web.
class CalendarQuickCounts extends StatelessWidget {
  const CalendarQuickCounts({
    super.key,
    required this.counts,
    required this.value,
    required this.onChanged,
  });

  final ({int overdue, int today, int week}) counts;

  /// 'overdue' / 'today' / 'week', or null (all).
  final String? value;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget pill(String key, String labelKey, int n, Color bg, Color border, Color fg) {
      final on = value == key;
      return Material(
        key: Key('calQuick-$key'),
        color: bg,
        shape: StadiumBorder(side: BorderSide(color: on ? fg : border, width: on ? 2 : 1)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => onChanged(on ? null : key),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            child: Text(
              context.t(labelKey, {'n': n}),
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: fg),
            ),
          ),
        ),
      );
    }

    return Wrap(
      key: const Key('calendarQuickCounts'),
      spacing: 6,
      runSpacing: 6,
      children: [
        pill('overdue', 'calQuickOverdue', counts.overdue, AppColors.red50, AppColors.red200, AppColors.red700),
        pill('today', 'calQuickToday', counts.today, AppColors.amber50, AppColors.amber200, AppColors.amber800),
        pill('week', 'calQuickWeek', counts.week, AppColors.emerald50, AppColors.emerald200, AppColors.emerald800),
      ],
    );
  }
}

/// "Show done" — the ✓ for done work on the grid only when ticked. Same as Web.
class CalendarShowDone extends StatelessWidget {
  const CalendarShowDone({super.key, required this.value, required this.onChanged});

  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      key: const Key('calendarShowDone'),
      onTap: () => onChanged(!value),
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 18,
              height: 18,
              child: Checkbox(
                value: value,
                onChanged: (v) => onChanged(v ?? false),
                activeColor: AppColors.emerald600,
                materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                visualDensity: VisualDensity.compact,
              ),
            ),
            const SizedBox(width: 6),
            Text(context.t('calShowDone'), style: const TextStyle(fontSize: 12, color: AppColors.neutral600)),
          ],
        ),
      ),
    );
  }
}

/// Outlined emerald "Today" button — same as Web's.
class CalendarTodayButton extends StatelessWidget {
  const CalendarTodayButton({super.key, required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      key: const Key('calendarTodayButton'),
      onPressed: onTap,
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 34),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        foregroundColor: AppColors.emerald700,
        side: const BorderSide(color: AppColors.emerald500),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
      ),
      child: Text(context.t('today')),
    );
  }
}

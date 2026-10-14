import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../calendar_event.dart';

/// Shared by the Owner and Caretaker calendars so both match Web's
/// Gestation Calendar: the colour legend, the coloured category filter
/// chips, and the "Today" button.

/// Chip colours per filter — same as Web's `tabClasses`: a solid colour when
/// selected, a pale tint + coloured text + border otherwise. `null` = All.
({Color activeBg, Color idleBg, Color idleFg, Color idleBorder}) _chipColors(CalCategory? c) =>
    switch (c) {
      null => (
          activeBg: AppColors.emerald600,
          idleBg: AppColors.white,
          idleFg: AppColors.neutral700,
          idleBorder: AppColors.neutral200,
        ),
      CalCategory.expectedFarrowing => (
          activeBg: AppColors.emerald600,
          idleBg: AppColors.emerald50,
          idleFg: AppColors.emerald700,
          idleBorder: AppColors.emerald200,
        ),
      CalCategory.farrowing => (
          activeBg: AppColors.orange500,
          idleBg: AppColors.orange50,
          idleFg: AppColors.orange600,
          idleBorder: AppColors.orange200,
        ),
      CalCategory.vaccination => (
          activeBg: AppColors.pink600,
          idleBg: AppColors.pink50,
          idleFg: AppColors.pink700,
          idleBorder: AppColors.pink200,
        ),
      CalCategory.heatCheck => (
          activeBg: AppColors.indigo600,
          idleBg: AppColors.indigo50,
          idleFg: AppColors.indigo700,
          idleBorder: AppColors.indigo200,
        ),
      CalCategory.feeding => (
          activeBg: AppColors.blue600,
          idleBg: AppColors.blue50,
          idleFg: AppColors.blue600,
          idleBorder: AppColors.blue200,
        ),
      CalCategory.cleaning => (
          activeBg: AppColors.purple600,
          idleBg: AppColors.purple50,
          idleFg: AppColors.purple600,
          idleBorder: AppColors.purple200,
        ),
      CalCategory.healthMonitoring => (
          activeBg: AppColors.amber500,
          idleBg: AppColors.amber50,
          idleFg: AppColors.amber600,
          idleBorder: AppColors.amber200,
        ),
      CalCategory.general => (
          activeBg: AppColors.neutral600,
          idleBg: AppColors.white,
          idleFg: AppColors.neutral700,
          idleBorder: AppColors.neutral200,
        ),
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
  });

  /// The category's colour (null for All).
  final Color? dot;
  final String label;
  final bool active;
  final ({Color activeBg, Color idleBg, Color idleFg, Color idleBorder}) colors;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    // Calm white chips with a colour dot; the chosen one fills with its
    // colour (same as Web).
    return Material(
      color: active ? colors.activeBg : AppColors.white,
      shape: StadiumBorder(
        side: BorderSide(color: active ? colors.activeBg : AppColors.neutral200),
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
                  decoration: BoxDecoration(color: active ? AppColors.white : dot, shape: BoxShape.circle),
                ),
                const SizedBox(width: 6),
              ],
              Text(
                label,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: active ? AppColors.white : AppColors.neutral700,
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

  static const _categories = [
    CalCategory.expectedFarrowing,
    CalCategory.feeding,
    CalCategory.cleaning,
    CalCategory.healthMonitoring,
    CalCategory.farrowing,
    CalCategory.general,
    CalCategory.vaccination,
    CalCategory.heatCheck,
  ];

  @override
  Widget build(BuildContext context) {
    return Wrap(
      key: const Key('calendarLegend'),
      spacing: 14,
      runSpacing: 6,
      children: [
        for (final c in _categories)
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: calCategoryConfig(c).dot, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Text(
                context.t(c == CalCategory.farrowing ? 'farrowingTaskLegend' : calCategoryConfig(c).labelKey),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
              ),
            ],
          ),
      ],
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

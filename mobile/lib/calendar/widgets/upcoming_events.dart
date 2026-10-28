import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../sow_condition/vaccination/vax_record_card.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../calendar_event.dart';

/// The Calendar event list — same as Web's Gestation Calendar sidebar:
/// a heading (with "Clear" when a day is selected), open events grouped
/// under date headings ("Wed, September 2, 2026"), and completed tasks in
/// their own "Completed" group at the bottom. Shared by the Owner and
/// Caretaker calendars.
class CalendarEventList extends StatelessWidget {
  const CalendarEventList({
    super.key,
    required this.heading,
    required this.events,
    required this.onTap,
    this.onClear,
    this.assigneeName,
    this.selectedDay,
  });

  final String heading;

  /// The picked day (YYYY-MM-DD), or null: everything for it sits under the
  /// heading (no date groups), and a heat window says how many days are left.
  final String? selectedDay;

  /// Already filtered by the active category (and, if selected, the day) and
  /// sorted for display.
  final List<CalEvent> events;
  final ValueChanged<CalEvent> onTap;

  /// Non-null (and rendered as a "Clear" link) only when a day is selected.
  final VoidCallback? onClear;

  /// Resolves an event's `assignedTo` (a `Caretaker.id`) to a display name,
  /// or null when not assigned / not found. Omitted entirely when null.
  final String? Function(CalEvent event)? assigneeName;

  List<CalEvent> get _activeEvents =>
      events.where((e) => !(e.isToDo && e.completed)).toList();

  List<CalEvent> get _completedEvents =>
      events.where((e) => e.isToDo && e.completed).toList();

  @override
  Widget build(BuildContext context) {
    // Open events grouped by date, dates ascending (stable within a date) —
    // everything past its day in one Overdue group first (same as Web), and
    // one group with no date heading when a day is picked.
    final today = todayString();
    final byDate = <String, List<CalEvent>>{};
    for (final e in _activeEvents) {
      byDate.putIfAbsent(selectedDay ?? calendarListKey(e, today), () => []).add(e);
    }
    final dates = byDate.keys.toList()
      ..sort((a, b) => a == 'overdue' ? -1 : b == 'overdue' ? 1 : a.compareTo(b));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                heading,
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
            ),
            if (onClear != null)
              InkWell(
                onTap: onClear,
                borderRadius: BorderRadius.circular(8),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                  child: Text(
                    context.t('clearSelectedDay'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.emerald600,
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 12),
        if (events.isEmpty)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 40),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Column(
              children: [
                Text(
                  context.t('noEventsToShow'),
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral500),
                ),
                const SizedBox(height: 4),
                Text(
                  context.t('tryChangingFilter'),
                  style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
                ),
              ],
            ),
          )
        else ...[
          for (final (i, date) in dates.indexed) ...[
            if (i > 0) const SizedBox(height: 16),
            if (selectedDay == null)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                date == 'overdue'
                    ? context.t('calOverdueGroup', {'n': byDate[date]!.length})
                    : date == today
                    ? '${context.t('calTodayGroup')} · ${_dateHeading(date)}'
                    : _dateHeading(date),
                key: Key('calendarDateHeading-$date'),
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: date == 'overdue' ? AppColors.red700 : AppColors.neutral900,
                ),
              ),
            ),
            for (final (j, e) in byDate[date]!.indexed) ...[
              if (j > 0) const SizedBox(height: 8),
              _EventCard(event: e, onTap: () => onTap(e), assigneeName: assigneeName?.call(e), day: selectedDay),
            ],
          ],
          if (_completedEvents.isNotEmpty) ...[
            SizedBox(height: _activeEvents.isNotEmpty ? 20 : 0),
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                context.t('filterCompleted'),
                key: const Key('calendarCompletedHeading'),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.neutral500,
                ),
              ),
            ),
            for (final (j, e) in _completedEvents.indexed) ...[
              if (j > 0) const SizedBox(height: 8),
              _EventCard(event: e, onTap: () => onTap(e), assigneeName: assigneeName?.call(e)),
            ],
          ],
        ],
      ],
    );
  }
}

/// "Wed, September 2, 2026" — same as Web's sidebar date headings.
String _dateHeading(String isoDate) {
  final d = parseDate(isoDate);
  return d == null ? isoDate : DateFormat('EEE, MMMM d, y').format(d);
}

/// An overdue (not-yet-done, past-due) task — farrowing events and completed
/// tasks are never "overdue".
bool _isOverdue(CalEvent event) => calendarEventOverdue(event);

/// Event card — same as Web's `CalendarEventCard`: icon tile, primary line
/// (the sow tag, else the task title) with an OVERDUE tag, a coloured badge
/// (the task title / category), and the time · assignee line. Overdue cards
/// are tinted red; completed ones are muted and struck through.
class _EventCard extends StatelessWidget {
  const _EventCard({required this.event, required this.onTap, this.assigneeName, this.day});

  final CalEvent event;

  /// The picked day: an open heat window there says how many days are left.
  final String? day;
  final VoidCallback onTap;
  final String? assigneeName;

  @override
  Widget build(BuildContext context) {
    final cfg = calCategoryConfig(event.category);
    final overdue = _isOverdue(event);
    final completed = event.isToDo && event.completed;
    final farrowing = event.type == CalEventType.farrowing;
    // A plan keeps its own type (Vaccine / Medication / Practice) inside the
    // one Vaccination, Medication & Practice category.
    final planType = event.planCategory == null ? null : vaxCategoryStyle(event.planCategory!);
    final icon = planType?.glyph ?? cfg.glyph;

    // Same primary/secondary split as Web.
    final primary = event.sowNumber ?? event.title;
    final secondary = farrowing
        ? context.t(event.tentative ? 'expectedFarrowingIfPregnant' : 'expectedFarrowingTitle')
        : event.heat != null
        ? heatEventLabel(context, event.heat!)
        : planType != null
        ? '${context.t(planType.labelKey)} · ${event.title}'
        : (event.sowNumber != null ? event.title : context.t(cfg.labelKey));
    final time = event.time;
    final timeText = time != null && time.isNotEmpty ? formatTimeString12h(time) : context.t('allDayLabel');
    // Her window, on the picked day: "3 days left" / "Last day" (+ a task's reminder time).
    final h = event.heat;
    final left = day != null && h != null && isOpenHeatWindow(event)
        ? (parseDate(h.to)!.difference(parseDate(day!)!).inDays)
        : null;
    final whenText = left == null || left < 0
        ? timeText
        : [
            left == 0
                ? context.t('heatBarLastDay')
                : context.t(left == 1 ? 'heatDaysLeftOne' : 'heatDaysLeftMany', {'n': left}),
            if (time != null && time.isNotEmpty) formatTimeString12h(time),
          ].join(' · ');

    final (Color bg, Color border) = overdue
        ? (AppColors.red50, AppColors.red200)
        : (AppColors.white, AppColors.neutral200);

    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Opacity(
          opacity: completed || event.tentative ? 0.75 : 1,
          child: Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: border),
            ),
            padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: completed ? AppColors.neutral200 : cfg.pillBackground,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  alignment: Alignment.center,
                  child: completed
                      ? const LucideIcon(Lucide.circleCheck, size: 20, color: AppColors.neutral500)
                      : planType != null
                      ? LucideIcon(icon, size: 20, color: cfg.pillForeground)
                      : calCategoryIcon(event.category, color: cfg.pillForeground),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              primary,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: completed ? AppColors.neutral500 : AppColors.neutral900,
                                decoration: completed ? TextDecoration.lineThrough : TextDecoration.none,
                              ),
                            ),
                          ),
                          if (event.heatOpenUntil != null && !completed) ...[
                            const SizedBox(width: 6),
                            Flexible(
                              child: Container(
                                key: const Key('calendarHeatStillTime'),
                                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                decoration: BoxDecoration(
                                  color: AppColors.amber100,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  context.t('heatStillTimeUntil', {
                                    'date': context.fmtDate(event.heatOpenUntil).replaceFirst(RegExp(r',? \d{4}$'), ''),
                                  }),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: AppColors.amber700),
                                ),
                              ),
                            ),
                          ],
                          if (overdue) ...[
                            const SizedBox(width: 6),
                            Container(
                              key: const Key('calendarOverdueTag'),
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppColors.red100,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                context
                                    .t(
                                      event.heat != null
                                          ? 'heatRowMissed'
                                          : event.type == CalEventType.farrowing
                                          ? 'farrowingPastDueBadge'
                                          : 'overdue',
                                    )
                                    .toUpperCase(),
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.red600,
                                  letterSpacing: 0.3,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 4),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: completed ? AppColors.neutral200 : cfg.pillBackground,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: completed ? AppColors.neutral200 : cfg.pillBorder),
                        ),
                        child: Text(
                          completed ? context.t('filterCompleted') : secondary,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: completed ? AppColors.neutral600 : cfg.pillForeground,
                          ),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        assigneeName != null
                            ? '$whenText · ${context.t('assignedToLabel', {'name': assigneeName!})}'
                            : whenText,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
                      ),
                    ],
                  ),
                ),
                const LucideIcon(Lucide.chevronRight, size: 20, color: AppColors.neutral300),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

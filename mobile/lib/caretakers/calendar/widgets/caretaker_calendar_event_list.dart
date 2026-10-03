import 'package:flutter/material.dart';

import '../../../calendar/calendar_event.dart';
import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../i18n/t.dart';

/// Caretaker-only Calendar event list — visually identical to Owner's
/// `CalendarEventList` (`calendar/widgets/upcoming_events.dart`), plus the
/// Figma `Calendar.tsx` "Clear" link next to the heading when a day is
/// selected. A new, Caretaker-only widget rather than a change to Owner's
/// file: `CalendarEventList` has no slot for a trailing heading action, and
/// its card-rendering pieces are private, so the whole list is duplicated
/// here rather than partially reused.
class CaretakerCalendarEventList extends StatelessWidget {
  const CaretakerCalendarEventList({
    super.key,
    required this.heading,
    required this.events,
    required this.onTap,
    this.onClear,
  });

  final String heading;

  /// Already filtered by the active category (and, if selected, the day) and
  /// sorted by date ascending.
  final List<CalEvent> events;
  final ValueChanged<CalEvent> onTap;

  /// Non-null (and rendered as a "Clear" link) only when a day is selected.
  final VoidCallback? onClear;

  List<CalEvent> get _activeEvents =>
      events.where((e) => !(e.type == CalEventType.task && e.completed)).toList();

  List<CalEvent> get _completedEvents =>
      events.where((e) => e.type == CalEventType.task && e.completed).toList();

  @override
  Widget build(BuildContext context) {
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
                  fontSize: 16,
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
            padding: const EdgeInsets.symmetric(vertical: 48),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral100),
            ),
            child: Center(
              child: Text(
                context.t('noEventsToShow'),
                style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
              ),
            ),
          )
        else ...[
          // Events are already ordered overdue -> upcoming -> farrowing/other
          // -> completed (sortCalendarEventsForDisplay, calendar_event.dart);
          // this just groups the already-sorted list under two headings
          // instead of changing the order itself.
          if (_activeEvents.isNotEmpty && _completedEvents.isNotEmpty)
            _SectionLabel(context.t('activeEventsHeading')),
          for (var i = 0; i < _activeEvents.length; i++) ...[
            if (i > 0) const SizedBox(height: 10),
            _EventCard(event: _activeEvents[i], onTap: () => onTap(_activeEvents[i])),
          ],
          if (_completedEvents.isNotEmpty) ...[
            SizedBox(height: _activeEvents.isNotEmpty ? 20 : 0),
            _SectionLabel(context.t('filterCompleted')),
            for (var i = 0; i < _completedEvents.length; i++) ...[
              if (i > 0) const SizedBox(height: 10),
              _EventCard(event: _completedEvents[i], onTap: () => onTap(_completedEvents[i])),
            ],
          ],
        ],
      ],
    );
  }
}

/// Small uppercase sub-heading ("Active Events" / "Completed") separating the
/// two event groups — mirrors Owner's `upcoming_events.dart`.
class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        label.toUpperCase(),
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: AppColors.neutral400,
          letterSpacing: 0.6,
        ),
      ),
    );
  }
}

/// Whether [event] is an overdue (not-yet-done, past-due) task — farrowing
/// events are never "overdue" (there's no due-time concept for them). A
/// completed task is never "overdue" either, even if its due date has
/// passed — see `_EventCard`'s own completed/muted styling for that state.
bool _isOverdue(CalEvent event) =>
    event.type == CalEventType.task &&
    !event.completed &&
    event.date.compareTo(todayString()) < 0;

class _EventCard extends StatelessWidget {
  const _EventCard({required this.event, required this.onTap});

  final CalEvent event;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final cfg = calCategoryConfig(event.category);
    final time = event.time;
    final dateLine = time != null && time.isNotEmpty
        ? '${formatDate(event.date)} · ${formatTimeString12h(time)}'
        : formatDate(event.date);
    final title = event.type == CalEventType.farrowing
        ? '${event.title} — ${context.t('expectedFarrowingTitle')}'
        : event.title;
    final overdue = _isOverdue(event);
    final completed = event.type == CalEventType.task && event.completed;

    return Material(
      color: completed ? AppColors.neutral50 : (overdue ? AppColors.red50 : AppColors.white),
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        highlightColor: overdue ? AppColors.red100 : AppColors.emerald50,
        splashColor: overdue ? AppColors.red100 : AppColors.emerald50,
        child: Opacity(
          opacity: completed ? 0.7 : 1,
          child: Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: completed ? AppColors.neutral200 : (overdue ? AppColors.red200 : AppColors.neutral200),
              ),
              boxShadow: const [
                BoxShadow(color: Color(0x1A000000), blurRadius: 6, offset: Offset(0, 3)),
              ],
            ),
            padding: const EdgeInsets.all(14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: completed ? AppColors.neutral200 : cfg.pillBackground,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  alignment: Alignment.center,
                  child: Icon(
                    completed ? Icons.check_circle_rounded : cfg.icon,
                    size: 22,
                    color: completed ? AppColors.neutral500 : cfg.pillForeground,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Text(
                              title,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                height: 1.3,
                                color: completed ? AppColors.neutral500 : AppColors.neutral900,
                                decoration: completed ? TextDecoration.lineThrough : TextDecoration.none,
                              ),
                            ),
                          ),
                          if (overdue) ...[
                            const SizedBox(width: 6),
                            _StatusBadge(
                              label: context.t('overdue'),
                              background: AppColors.red100,
                              foreground: AppColors.red600,
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 6),
                      if (completed)
                        _Pill(
                          label: context.t('filterCompleted'),
                          background: AppColors.neutral200,
                          foreground: AppColors.neutral600,
                        )
                      else
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            _Pill(
                              label: context.t(cfg.labelKey),
                              background: cfg.pillBackground,
                              foreground: cfg.pillForeground,
                            ),
                            if (event.sowNumber != null) _SowPill(label: event.sowNumber!),
                          ],
                        ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          const Icon(Icons.schedule, size: 13, color: AppColors.neutral400),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              dateLine,
                              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 4),
                const Icon(Icons.chevron_right, size: 22, color: AppColors.neutral300),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _StatusBadge extends StatelessWidget {
  const _StatusBadge({required this.label, required this.background, required this.foreground});

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(999)),
      child: Text(
        label.toUpperCase(),
        style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: foreground, letterSpacing: 0.3),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.label, required this.background, required this.foreground});

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(999)),
      child: Text(
        label,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: foreground),
      ),
    );
  }
}

class _SowPill extends StatelessWidget {
  const _SowPill({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFFFDF2F8),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: const Color(0xFFF9A8D4)),
      ),
      child: Text(
        label,
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFEC4899)),
      ),
    );
  }
}

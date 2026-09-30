import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../calendar_event.dart';

/// The Calendar event list — Figma `Calendar.tsx`: a section heading
/// (`All Events` / `{Category} Events`), then a flat list of tappable event
/// cards, or an empty-state card when there are none.
class CalendarEventList extends StatelessWidget {
  const CalendarEventList({
    super.key,
    required this.heading,
    required this.events,
    required this.onTap,
    this.onClear,
    this.assigneeName,
  });

  final String heading;

  /// Already filtered by the active category (and, if selected, the day) and
  /// sorted by date ascending.
  final List<CalEvent> events;
  final ValueChanged<CalEvent> onTap;

  /// Non-null (and rendered as a "Clear" link) only when a day is selected.
  final VoidCallback? onClear;

  /// Resolves an event's `assignedTo` (a `Caretaker.id`) to a display name,
  /// or null when not assigned / not found. Omitted entirely when null.
  final String? Function(CalEvent event)? assigneeName;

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
        else
          for (var i = 0; i < events.length; i++) ...[
            if (i > 0) const SizedBox(height: 12),
            _EventCard(
              event: events[i],
              onTap: () => onTap(events[i]),
              assigneeName: assigneeName?.call(events[i]),
            ),
          ],
      ],
    );
  }
}

class _EventCard extends StatelessWidget {
  const _EventCard({required this.event, required this.onTap, this.assigneeName});

  final CalEvent event;
  final VoidCallback onTap;
  final String? assigneeName;

  @override
  Widget build(BuildContext context) {
    final cfg = calCategoryConfig(event.category);
    final time = event.time;
    final dateLine = time != null && time.isNotEmpty
        ? '${formatDate(event.date)} · $time'
        : formatDate(event.date);
    final title = event.type == CalEventType.farrowing
        ? '${event.title} — ${context.t('expectedFarrowingTitle')}'
        : event.title;

    return Material(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        highlightColor: AppColors.neutral50,
        splashColor: AppColors.neutral100,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.neutral200),
            boxShadow: const [
              BoxShadow(
                color: Color(0x14000000),
                blurRadius: 4,
                offset: Offset(0, 2),
              ),
            ],
          ),
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        height: 1.3,
                        color: AppColors.neutral900,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  const Icon(
                    Icons.chevron_right,
                    size: 20,
                    color: AppColors.neutral400,
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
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
              Text(
                dateLine,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral400,
                ),
              ),
              if (assigneeName != null) ...[
                const SizedBox(height: 4),
                Text(
                  context.t('assignedToLabel', {'name': assigneeName!}),
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral400,
                  ),
                ),
              ],
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerRight,
                child: Text(
                  context.t('tapToViewDetailsHint'),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                    color: AppColors.neutral300,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({
    required this.label,
    required this.background,
    required this.foreground,
  });

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: foreground,
        ),
      ),
    );
  }
}

/// The pink "sow number" pill — Figma inline style `#fdf2f8 / #EC4899 / #f9a8d4`.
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
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: Color(0xFFEC4899),
        ),
      ),
    );
  }
}

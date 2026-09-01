import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../calendar_event.dart';

/// "Upcoming Events" list — Figma Make `Calendar.tsx` sidebar. Events are
/// grouped by date; the first five dates show by default with a "View All
/// Events" toggle, matching the Web behaviour.
class UpcomingEvents extends StatefulWidget {
  const UpcomingEvents({
    super.key,
    required this.events,
    required this.onEventTap,
  });

  /// Already filtered by the active category and sorted by date ascending.
  final List<CalEvent> events;
  final ValueChanged<CalEvent> onEventTap;

  @override
  State<UpcomingEvents> createState() => _UpcomingEventsState();
}

class _UpcomingEventsState extends State<UpcomingEvents> {
  bool _showAll = false;

  @override
  Widget build(BuildContext context) {
    final grouped = <String, List<CalEvent>>{};
    for (final event in widget.events) {
      grouped.putIfAbsent(event.date, () => []).add(event);
    }
    final dates = grouped.keys.toList()..sort();
    final visible = _showAll ? dates : dates.take(5).toList();

    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 16, 16, 12),
            child: Text(
              'Upcoming Events',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
          ),
          const Divider(height: 1, color: AppColors.neutral100),
          if (dates.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 40),
              child: Column(
                children: [
                  Text(
                    'No events to show',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral500,
                    ),
                  ),
                  SizedBox(height: 4),
                  Text(
                    'Try changing the filter.',
                    style: TextStyle(fontSize: 12, color: AppColors.neutral400),
                  ),
                ],
              ),
            )
          else
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final date in visible) ...[
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8, top: 4),
                      child: Text(
                        _formatHeader(date),
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.neutral900,
                        ),
                      ),
                    ),
                    for (final event in grouped[date]!) ...[
                      _EventRow(
                        event: event,
                        onTap: () => widget.onEventTap(event),
                      ),
                      const SizedBox(height: 8),
                    ],
                  ],
                  if (dates.length > 5)
                    OutlinedButton(
                      onPressed: () => setState(() => _showAll = !_showAll),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.emerald600,
                        side: const BorderSide(color: AppColors.emerald500),
                        minimumSize: const Size.fromHeight(44),
                      ),
                      child: Text(_showAll ? 'Show Less' : 'View All Events'),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  String _formatHeader(String iso) {
    final date = parseDate(iso);
    if (date == null) return iso;
    return DateFormat('EEE, MMMM d, yyyy').format(date);
  }
}

class _EventRow extends StatelessWidget {
  const _EventRow({required this.event, required this.onTap});

  final CalEvent event;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(event.category);
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: cfg.background,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: AppColors.white.withValues(alpha: 0.7),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(cfg.icon, size: 16, color: cfg.foreground),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    event.primary,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    event.secondary,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            const Text(
              'All Day',
              style: TextStyle(fontSize: 11, color: AppColors.neutral400),
            ),
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/task_categories.dart';
import '../models/breeding.dart';
import '../models/task.dart';
import '../shared/widgets/app_scaffold.dart';
import '../state/breeding_controller.dart';
import '../state/task_controller.dart';
import 'calendar_event.dart';
import 'widgets/event_detail_sheet.dart';
import 'widgets/month_grid.dart';
import 'widgets/upcoming_events.dart';

/// Gestation Calendar — Figma Make `pages/Calendar.tsx`. A monthly grid plus an
/// "Upcoming Events" list, both built from live breedings (farrowing-due) and
/// tasks (due dates). No separate calendar data — same event logic as the Web
/// (`web/src/pages/calendar/CalendarPage.tsx`).
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});

  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  DateTime _current = nowInManila();

  /// `null` == the "All" tab.
  TaskCategory? _filter;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final tasks = context.read<TaskController>();
      final breedings = context.read<BreedingController>();
      if (!tasks.initialised) tasks.load();
      if (!breedings.initialised) breedings.load();
    });
  }

  Future<void> _refresh() async {
    await Future.wait([
      context.read<TaskController>().load(silent: true),
      context.read<BreedingController>().load(),
    ]);
  }

  void _navigateMonth(int delta) {
    setState(() =>
        _current = DateTime(_current.year, _current.month + delta, 1));
  }

  void _goToToday() => setState(() => _current = nowInManila());

  @override
  Widget build(BuildContext context) {
    final taskC = context.watch<TaskController>();
    final breedingC = context.watch<BreedingController>();

    final loading =
        (!taskC.initialised && taskC.status == TaskLoadStatus.loading) ||
            (!breedingC.initialised && breedingC.loading);
    final error = (!taskC.initialised ? taskC.error : null) ??
        (!breedingC.initialised ? breedingC.error : null);

    return AppScaffold(
      currentRoute: '/calendar',
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            const _Header(),
            if (loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 64),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (error != null)
              Padding(
                padding: const EdgeInsets.all(24),
                child: _ErrorBox(message: error, onRetry: _refresh),
              )
            else
              _content(context, taskC, breedingC),
          ],
        ),
      ),
    );
  }

  Widget _content(
    BuildContext context,
    TaskController taskC,
    BreedingController breedingC,
  ) {
    final events = buildCalendarEvents(
      breedings: breedingC.breedings,
      tasks: taskC.tasks,
      sows: taskC.sows,
    ).where((e) => eventMatchesFilter(e, _filter)).toList();

    List<CalEvent> eventsForDate(String iso) {
      final list = events.where((e) => e.date == iso).toList()
        ..sort((a, b) => a.type.index.compareTo(b.type.index));
      return list;
    }

    final sorted = [...events]..sort((a, b) => a.date.compareTo(b.date));
    final todayIso = dateString(nowInManila());

    void openDetail(CalEvent event) {
      Breeding? breeding;
      var day = 0;
      var percent = 0;
      var total = 114;
      if (event.type == CalEventType.farrowing) {
        for (final b in breedingC.breedings) {
          if (b.id == event.sourceId) {
            breeding = b;
            break;
          }
        }
        if (breeding != null) {
          day = breedingC.gestationDay(breeding);
          percent = breedingC.progressPercent(breeding);
          total = breeding.gestationDays;
        }
      }

      final task = event.type == CalEventType.task
          ? _firstWhereOrNull(taskC.tasks, (t) => t.id == event.sourceId)
          : null;

      openEventDetailSheet(
        context,
        event: event,
        breeding: breeding,
        task: task,
        relatedSow: taskC.sowById(task?.sowId ?? event.sowId),
        gestationDay: day,
        gestationTotal: total,
        gestationPercent: percent,
      );
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Controls(
            monthLabel: DateFormat('MMMM y').format(_current),
            onToday: _goToToday,
            onPrev: () => _navigateMonth(-1),
            onNext: () => _navigateMonth(1),
          ),
          const SizedBox(height: 12),
          _FilterTabs(
            active: _filter,
            onChanged: (f) => setState(() => _filter = f),
          ),
          const SizedBox(height: 12),
          MonthGrid(
            year: _current.year,
            month: _current.month,
            todayIso: todayIso,
            eventsForDate: eventsForDate,
            onEventTap: openDetail,
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              const Icon(Icons.lightbulb_outline,
                  size: 16, color: AppColors.neutral400),
              const SizedBox(width: 6),
              Text(
                'Tip: Tap any event to view details.',
                style: TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral400,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          UpcomingEvents(events: sorted, onEventTap: openDetail),
        ],
      ),
    );
  }
}

T? _firstWhereOrNull<T>(List<T> list, bool Function(T) test) {
  for (final item in list) {
    if (test(item)) return item;
  }
  return null;
}

class _Header extends StatelessWidget {
  const _Header();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Gestation Calendar',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Track upcoming farrowings and task schedules.',
            style: TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 16,
            runSpacing: 6,
            children: [
              for (final item in calendarLegend)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: item.dot,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      item.label,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Controls extends StatelessWidget {
  const _Controls({
    required this.monthLabel,
    required this.onToday,
    required this.onPrev,
    required this.onNext,
  });

  final String monthLabel;
  final VoidCallback onToday;
  final VoidCallback onPrev;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        OutlinedButton(
          onPressed: onToday,
          style: OutlinedButton.styleFrom(
            foregroundColor: AppColors.emerald700,
            side: const BorderSide(color: AppColors.emerald500),
            minimumSize: const Size(0, 36),
            padding: const EdgeInsets.symmetric(horizontal: 14),
          ),
          child: const Text('Today'),
        ),
        IconButton(
          onPressed: onPrev,
          icon: const Icon(Icons.chevron_left, color: AppColors.neutral600),
        ),
        IconButton(
          onPressed: onNext,
          icon: const Icon(Icons.chevron_right, color: AppColors.neutral600),
        ),
        Expanded(
          child: Text(
            monthLabel,
            textAlign: TextAlign.end,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        ),
      ],
    );
  }
}

class _FilterTabs extends StatelessWidget {
  const _FilterTabs({required this.active, required this.onChanged});

  final TaskCategory? active;
  final ValueChanged<TaskCategory?> onChanged;

  @override
  Widget build(BuildContext context) {
    final tabs = <({String label, TaskCategory? value})>[
      (label: 'All', value: null),
      for (final c in taskCategoryOrder)
        (label: categoryConfig(c).label, value: c),
    ];

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final tab in tabs) ...[
            _Tab(
              label: tab.label,
              active: active == tab.value,
              onTap: () => onChanged(tab.value),
            ),
            const SizedBox(width: 8),
          ],
        ],
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
        decoration: BoxDecoration(
          color: active ? AppColors.emerald600 : AppColors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: active ? AppColors.emerald600 : AppColors.neutral200,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: active ? AppColors.white : AppColors.neutral600,
          ),
        ),
      ),
    );
  }
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.red700),
          ),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: const Text('Retry')),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../breeding/sheets/edit_breeding_sheet.dart';
import '../breeding/sheets/farrowing_result_sheet.dart';
import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/task_categories.dart';
import '../models/breeding.dart';
import '../models/task.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/breeding_controller.dart';
import '../state/task_controller.dart';
import '../tasks/sheets/edit_task_sheet.dart';
import 'calendar_event.dart';
import 'widgets/event_detail_sheet.dart';
import 'widgets/month_grid.dart';
import 'widgets/upcoming_events.dart';

/// Calendar — Figma Make `pages/Calendar.tsx`. A month grid (day dots) over a
/// filterable list of upcoming events, both projected from the live
/// `/api/breedings` (farrowing-due) and `/api/tasks` (due dates) data. No
/// separate calendar collection.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});

  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  DateTime _current = nowInManila();

  /// `null` == the "All" filter.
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
    setState(() => _current = DateTime(_current.year, _current.month + delta, 1));
  }

  @override
  Widget build(BuildContext context) {
    final taskC = context.watch<TaskController>();
    final breedingC = context.watch<BreedingController>();

    final loading =
        (!taskC.initialised && taskC.status == TaskLoadStatus.loading) ||
            (!breedingC.initialised && breedingC.loading);
    final error = (!taskC.initialised ? taskC.error : null) ??
        (!breedingC.initialised ? breedingC.error : null);

    final allEvents = buildCalendarEvents(
      breedings: breedingC.breedings,
      tasks: taskC.tasks,
      sows: taskC.sows,
    );
    final filtered = [
      for (final e in allEvents)
        if (eventMatchesFilter(e, _filter)) e,
    ]..sort((a, b) => a.date.compareTo(b.date));

    final now = nowInManila();
    final todayDay =
        (now.year == _current.year && now.month == _current.month)
            ? now.day
            : null;

    List<Color> dotsForDay(int day) {
      final iso = dateString(DateTime(_current.year, _current.month, day));
      final cats = <TaskCategory>[];
      for (final e in allEvents) {
        if (e.date == iso && !cats.contains(e.category)) cats.add(e.category);
      }
      return [for (final c in cats.take(2)) categoryConfig(c).dot];
    }

    final heading = _filter == null
        ? 'All Events'
        : '${categoryConfig(_filter!).label} Events';

    return AppScaffold(
      currentRoute: '/calendar',
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _CalendarHeader(
              monthLabel: DateFormat('MMMM yyyy').format(_current),
              year: _current.year,
              month: _current.month,
              todayDay: todayDay,
              dotsForDay: dotsForDay,
              onPrev: () => _navigateMonth(-1),
              onNext: () => _navigateMonth(1),
            ),
            _FilterBar(
              active: _filter,
              onChanged: (f) => setState(() => _filter = f),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 24),
              child: loading
                  ? const Padding(
                      padding: EdgeInsets.symmetric(vertical: 48),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  : error != null
                      ? _ErrorBox(message: error, onRetry: _refresh)
                      : CalendarEventList(
                          heading: heading,
                          events: filtered,
                          onTap: (e) => _openDetail(taskC, breedingC, e),
                        ),
            ),
          ],
        ),
      ),
    );
  }

  void _openDetail(
    TaskController taskC,
    BreedingController breedingC,
    CalEvent event,
  ) {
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

    Task? task;
    if (event.type == CalEventType.task) {
      for (final t in taskC.tasks) {
        if (t.id == event.sourceId) {
          task = t;
          break;
        }
      }
    }

    // Actions close the detail sheet first, then run the same flow the Tasks /
    // Home screens use — no new endpoints, no data mutation of their own.
    VoidCallback? onMarkDone;
    VoidCallback? onEditTask;
    if (task != null) {
      final t = task;
      onMarkDone = () => _markTaskDone(taskC, t);
      onEditTask = () {
        Navigator.of(context).pop();
        openEditTaskSheet(context, t);
      };
    }

    VoidCallback? onFarrow;
    VoidCallback? onEditBreeding;
    VoidCallback? onDeleteBreeding;
    if (breeding != null) {
      final b = breeding;
      onFarrow = () {
        Navigator.of(context).pop();
        openFarrowingResultSheet(context, b);
      };
      onEditBreeding = () {
        Navigator.of(context).pop();
        openEditBreedingSheet(context, b);
      };
      onDeleteBreeding = () => _deleteBreeding(breedingC, b);
    }

    openEventDetailSheet(
      context,
      event: event,
      breeding: breeding,
      task: task,
      relatedSow: taskC.sowById(task?.sowId ?? event.sowId),
      gestationDay: day,
      gestationTotal: total,
      gestationPercent: percent,
      onMarkDone: onMarkDone,
      onEditTask: onEditTask,
      onFarrow: onFarrow,
      onEditBreeding: onEditBreeding,
      onDeleteBreeding: onDeleteBreeding,
    );
  }

  Future<void> _markTaskDone(TaskController taskC, Task task) async {
    Navigator.of(context).pop();
    try {
      await taskC.toggleCompletion(task);
      if (mounted) showSnack(context, 'Task completed');
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _deleteBreeding(
    BreedingController breedingC,
    Breeding breeding,
  ) async {
    Navigator.of(context).pop();
    final ok = await showConfirmDialog(
      context,
      icon: Icons.delete_outline,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: 'Delete this breeding record?',
      message: 'This breeding record and all its associated data will be '
          'permanently removed.',
      confirmLabel: 'Delete',
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    try {
      await breedingC.deleteBreeding(breeding.id);
      if (mounted) showSnack(context, 'Breeding record deleted');
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    }
  }
}

/// White block: "Calendar" title, month nav, weekday row, and the month grid —
/// Figma `Calendar.tsx` header (`bg-white px-4 pt-12 pb-4 border-b`).
class _CalendarHeader extends StatelessWidget {
  const _CalendarHeader({
    required this.monthLabel,
    required this.year,
    required this.month,
    required this.todayDay,
    required this.dotsForDay,
    required this.onPrev,
    required this.onNext,
  });

  final String monthLabel;
  final int year;
  final int month;
  final int? todayDay;
  final List<Color> Function(int day) dotsForDay;
  final VoidCallback onPrev;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Calendar',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 20),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _NavButton(icon: Icons.chevron_left, onTap: onPrev),
              Text(
                monthLabel,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              _NavButton(icon: Icons.chevron_right, onTap: onNext),
            ],
          ),
          const SizedBox(height: 20),
          MonthGrid(
            year: year,
            month: month,
            todayDay: todayDay,
            dotsForDay: dotsForDay,
          ),
        ],
      ),
    );
  }
}

class _NavButton extends StatelessWidget {
  const _NavButton({required this.icon, required this.onTap});

  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      customBorder: const CircleBorder(),
      child: Padding(
        padding: const EdgeInsets.all(8),
        child: Icon(icon, size: 20, color: AppColors.neutral700),
      ),
    );
  }
}

/// White block with the horizontally-scrolling category filter chips — Figma
/// `Calendar.tsx` (`bg-white border-b px-4 py-3`). Active chip fills with the
/// category's own colour.
class _FilterBar extends StatelessWidget {
  const _FilterBar({required this.active, required this.onChanged});

  final TaskCategory? active;
  final ValueChanged<TaskCategory?> onChanged;

  static const List<({String label, TaskCategory? value})> _options = [
    (label: 'All', value: null),
    (label: 'Farrowing', value: TaskCategory.farrowing),
    (label: 'Feeding', value: TaskCategory.feeding),
    (label: 'Cleaning', value: TaskCategory.cleaning),
    (label: 'Health Monitoring', value: TaskCategory.healthMonitoring),
    (label: 'Assisted Farrowing', value: TaskCategory.assistedFarrowing),
    (label: 'General', value: TaskCategory.general),
  ];

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            for (var i = 0; i < _options.length; i++) ...[
              if (i > 0) const SizedBox(width: 8),
              _Chip(
                label: _options[i].label,
                active: active == _options[i].value,
                activeColor: _options[i].value == null
                    ? AppColors.emerald600
                    : categoryConfig(_options[i].value!).activeColor,
                onTap: () => onChanged(_options[i].value),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({
    required this.label,
    required this.active,
    required this.activeColor,
    required this.onTap,
  });

  final String label;
  final bool active;
  final Color activeColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          color: active ? activeColor : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: active ? activeColor : AppColors.neutral200,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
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
  final Future<void> Function() onRetry;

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
          OutlinedButton(
            onPressed: () => onRetry(),
            child: const Text('Retry'),
          ),
        ],
      ),
    );
  }
}

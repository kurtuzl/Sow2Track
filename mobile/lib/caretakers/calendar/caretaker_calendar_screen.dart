import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../calendar/calendar_event.dart';
import '../../calendar/widgets/month_grid.dart';
import '../../calendar/widgets/upcoming_events.dart';
import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/filter_dropdown.dart';
import '../../shared/widgets/snack.dart';
import '../../state/my_home_controller.dart';
import '../../state/my_task_controller.dart';
import '../tasks/sheets/complete_task_sheet.dart';
import 'widgets/caretaker_expected_farrowing_sheet.dart';
import 'widgets/caretaker_task_detail_sheet.dart';

/// Caretaker Calendar — Figma Make `pages/Calendar.tsx`'s caretaker branch,
/// built on the current (non-Figma) Owner Calendar's working design:
/// `buildCalendarEvents`/`MonthGrid`/`CalendarEventList` are reused directly
/// (all three are already generic, dependency-injected, and Caretaker-safe).
/// Data comes only from `MyTaskController` (Phase 5, rule-B visibility) and
/// `MyHomeController` (Phase 4, assigned-sow breedings) — never the
/// farm-wide Owner `TaskController`/`BreedingController`. No day-tap
/// filtering (matches the current Owner Flutter Calendar, not Figma's).
class CaretakerCalendarScreen extends StatefulWidget {
  const CaretakerCalendarScreen({super.key});

  @override
  State<CaretakerCalendarScreen> createState() => _CaretakerCalendarScreenState();
}

class _CaretakerCalendarScreenState extends State<CaretakerCalendarScreen> {
  DateTime _current = nowInManila();

  /// `null` == "All Events".
  CalCategory? _filter;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final tasks = context.read<MyTaskController>();
      final home = context.read<MyHomeController>();
      if (!tasks.initialised) tasks.load();
      if (!home.initialised) home.load();
    });
  }

  Future<void> _refresh() async {
    await Future.wait([
      context.read<MyTaskController>().load(silent: true),
      context.read<MyHomeController>().load(silent: true),
    ]);
  }

  void _navigateMonth(int delta) {
    setState(() => _current = DateTime(_current.year, _current.month + delta, 1));
  }

  List<({String label, CalCategory? value})> _filterOptions(BuildContext context) => [
        (label: context.t('allEvents'), value: null),
        (label: context.t('expectedFarrowingTitle'), value: CalCategory.expectedFarrowing),
        (label: context.t(calCategoryConfig(CalCategory.general).labelKey), value: CalCategory.general),
        (label: context.t(calCategoryConfig(CalCategory.feeding).labelKey), value: CalCategory.feeding),
        (label: context.t(calCategoryConfig(CalCategory.cleaning).labelKey), value: CalCategory.cleaning),
        (
          label: context.t(calCategoryConfig(CalCategory.healthMonitoring).labelKey),
          value: CalCategory.healthMonitoring
        ),
        (label: context.t(calCategoryConfig(CalCategory.farrowing).labelKey), value: CalCategory.farrowing),
        (
          label: context.t(calCategoryConfig(CalCategory.assistedFarrowing).labelKey),
          value: CalCategory.assistedFarrowing
        ),
      ];

  @override
  Widget build(BuildContext context) {
    final taskC = context.watch<MyTaskController>();
    final homeC = context.watch<MyHomeController>();

    final loading =
        (!taskC.initialised && taskC.status == MyTaskLoadStatus.loading) ||
            (!homeC.initialised && homeC.status == MyHomeLoadStatus.loading);
    final error = (!taskC.initialised ? taskC.error : null) ??
        (!homeC.initialised ? homeC.error : null);

    final allEvents = buildCalendarEvents(
      breedings: homeC.breedings,
      tasks: taskC.tasks,
      sows: homeC.sows,
    );
    final filtered = [
      for (final e in allEvents)
        if (eventMatchesFilter(e, _filter)) e,
    ]..sort((a, b) => a.date.compareTo(b.date));

    final now = nowInManila();
    final todayDay = (now.year == _current.year && now.month == _current.month)
        ? now.day
        : null;

    List<Color> dotsForDay(int day) {
      final iso = dateString(DateTime(_current.year, _current.month, day));
      final cats = <CalCategory>[];
      for (final e in allEvents) {
        if (e.date == iso && !cats.contains(e.category)) cats.add(e.category);
      }
      return [for (final c in cats.take(2)) calCategoryConfig(c).dot];
    }

    final heading = switch (_filter) {
      null => context.t('allEvents'),
      CalCategory.expectedFarrowing => context.t('expectedFarrowingTitle'),
      final f => context.t('categoryEventsHeading', {'category': context.t(calCategoryConfig(f).labelKey)}),
    };

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(
        backgroundColor: AppColors.white,
        surfaceTintColor: AppColors.white,
        elevation: 0,
        scrolledUnderElevation: 0,
        foregroundColor: AppColors.neutral900,
        title: Text(context.t('navCalendar')),
      ),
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
            Container(
              decoration: const BoxDecoration(
                color: AppColors.white,
                border: Border(bottom: BorderSide(color: AppColors.neutral200)),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: FilterDropdown<CalCategory?>(
                value: _filter,
                items: _filterOptions(context).map((o) => (value: o.value, label: o.label)).toList(),
                onChanged: (v) => setState(() => _filter = v),
              ),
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
                          onTap: (e) => _openDetail(taskC, e),
                        ),
            ),
          ],
        ),
      ),
    );
  }

  void _openDetail(MyTaskController taskC, CalEvent event) {
    if (event.type == CalEventType.farrowing) {
      showAppBottomSheet<void>(
        context,
        title: context.tRead('expectedFarrowingTitle'),
        child: CaretakerExpectedFarrowingSheet(breedingId: event.sourceId),
      );
      return;
    }

    Task? task;
    for (final t in taskC.tasks) {
      if (t.id == event.sourceId) {
        task = t;
        break;
      }
    }
    if (task == null) return;
    final t = task;

    openCaretakerTaskDetailSheet(
      context,
      task: t,
      relatedSow: taskC.sowById(t.sowId),
      onMarkDone: () => _markTaskDone(taskC, t),
    );
  }

  Future<void> _markTaskDone(MyTaskController taskC, Task task) async {
    Navigator.of(context).pop(); // close the task-detail sheet first
    final notes = await openCompleteTaskSheet(context);
    if (notes == null || !mounted) return; // sheet cancelled
    try {
      await taskC.complete(task.id, completionNotes: notes.isEmpty ? null : notes);
      if (mounted) showSnack(context, context.tRead('taskCompletedMessage'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    }
  }
}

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
          MonthGrid(year: year, month: month, todayDay: todayDay, dotsForDay: dotsForDay),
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
          OutlinedButton(onPressed: () => onRetry(), child: Text(context.t('tryAgain'))),
        ],
      ),
    );
  }
}

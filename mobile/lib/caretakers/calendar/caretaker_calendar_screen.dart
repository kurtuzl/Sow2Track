import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../calendar/calendar_event.dart';
import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/month_year_picker_sheet.dart';
import '../../shared/widgets/snack.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/my_task_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../calendar/widgets/event_detail_sheet.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../tasks/sheets/complete_task_sheet.dart';
import '../widgets/not_joined_farm_view.dart';
import '../sows/caretaker_sow_detail_screen.dart';
import '../../calendar/widgets/calendar_controls.dart';
import '../../calendar/widgets/upcoming_events.dart';
import 'widgets/caretaker_expected_farrowing_sheet.dart';
import 'widgets/caretaker_month_grid.dart';
import 'widgets/caretaker_task_detail_sheet.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../calendar/widgets/heat_window_sheet.dart';
import '../sow_condition/caretaker_health_screen.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Caretaker Calendar — Figma Make `pages/Calendar.tsx`'s caretaker branch is
/// the visual source of truth. Like every Caretaker page in Figma's
/// persistent `Layout` shell, this screen carries the SAME app shell as Home
/// (`CaretakerAppBar` + `CaretakerDrawer` — hamburger, logo, bell, white
/// header, bottom divider), not a standalone back-arrow screen. The in-body
/// Header (title, legend, Today, colour filter chips) and the date-grouped
/// event list match Web's Gestation Calendar and are shared with the Owner
/// calendar (`calendar_controls.dart`, `CalendarEventList`); the month grid
/// is the Caretaker-only `CaretakerMonthGrid`.
/// `buildCalendarEvents`/`eventMatchesFilter` (the pure event model) are
/// still reused directly from Owner's `calendar_event.dart` — unchanged.
/// Data comes only from `MyTaskController` (Phase 5, rule-B visibility) and
/// `MyHomeController` (Phase 4, assigned-sow breedings) — never the
/// farm-wide Owner `TaskController`/`BreedingController`.
class CaretakerCalendarScreen extends StatefulWidget {
  const CaretakerCalendarScreen({super.key});

  @override
  State<CaretakerCalendarScreen> createState() =>
      _CaretakerCalendarScreenState();
}

class _CaretakerCalendarScreenState extends State<CaretakerCalendarScreen> {
  DateTime _current = nowInManila();

  /// `null` == "All Events".
  CalCategory? _filter;

  /// The picked count (Overdue / Due today / Next 7 days), or null — all.
  String? _quick;

  /// The ✓ for done work on the grid only when ticked (same as Web).
  bool _showDone = false;

  /// Day-of-month selected on the grid, or null — Figma `Calendar.tsx`'s
  /// `selectedDay` state.
  int? _selectedDay;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // A not-yet-active caretaker has no farm to load data for — this would
      // just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status ==
          CaretakerStatus.active;
      if (!isActive) return;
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
    setState(() {
      _current = DateTime(_current.year, _current.month + delta, 1);
      _selectedDay = null;
    });
  }

  void _goToToday() {
    final now = nowInManila();
    setState(() {
      _current = DateTime(now.year, now.month, 1);
      _selectedDay = null;
    });
  }

  void _jumpToMonth(int year, int month) {
    setState(() {
      _current = DateTime(year, month, 1);
      _selectedDay = null;
    });
  }

  void _openMonthYearPicker() {
    showMonthYearPickerSheet(
      context,
      initial: _current,
      onSelected: _jumpToMonth,
    );
  }

  void _toggleDay(int day) {
    setState(() {
      _selectedDay = _selectedDay == day ? null : day;
      if (_selectedDay != null) _quick = null;
    });
  }

  List<({String label, CalCategory? value})> _filterOptions(
    BuildContext context,
  ) => [
    for (final o in calendarKindOptions)
      (label: context.t(o.labelKey), value: o.value),
  ];

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    if (record?.status != CaretakerStatus.active) {
      return Scaffold(
        backgroundColor: AppColors.neutral50,
        appBar: const CaretakerAppBar(),
        drawer: const CaretakerDrawer(current: CaretakerDestination.calendar),
        body: NotJoinedFarmView(caretakerId: record?.id),
      );
    }

    final taskC = context.watch<MyTaskController>();
    final homeC = context.watch<MyHomeController>();
    final planC = context.watch<MyVaccinationController>();
    // Heat check windows of their own sows.
    final heatChecks = watchPregnancyChecks<MyPregnancyCheckController>(
      context,
    );
    if (!planC.initialised && planC.status == VaxLoadStatus.idle) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && planC.status == VaxLoadStatus.idle) {
          planC.load(silent: true);
        }
      });
    }

    final loading =
        (!taskC.initialised && taskC.status == MyTaskLoadStatus.loading) ||
        (!homeC.initialised && homeC.status == MyHomeLoadStatus.loading);
    final error =
        (!taskC.initialised ? taskC.error : null) ??
        (!homeC.initialised ? homeC.error : null);

    final allEvents = buildCalendarEvents(
      breedings: homeC.breedings,
      tasks: taskC.tasks,
      sows: homeC.sows,
      includeCompletedTasks: true,
      plans: planC.records,
      checks: heatChecks?.checks ?? const [],
    );
    // Overdue, then upcoming, then farrowing/other active events, with
    // completed tasks sinking to their own group at the bottom — see
    // calendarEventTier (calendar_event.dart), shared with the Owner
    // calendar screen so both follow the identical ordering.
    final categoryFiltered = sortCalendarEventsForDisplay([
      for (final e in allEvents)
        if (eventMatchesFilter(e, _filter)) e,
    ]);

    final selectedDate = _selectedDay != null
        ? DateTime(_current.year, _current.month, _selectedDay!)
        : null;
    final displayedEvents = selectedDate == null
        ? [
            for (final e in categoryFiltered)
              if (calendarQuickMatch(e, _quick)) e,
          ]
        : [
            for (final e in categoryFiltered)
              if (calendarEventOnDay(e, dateString(selectedDate))) e,
          ];

    final now = nowInManila();
    final todayDay = (now.year == _current.year && now.month == _current.month)
        ? now.day
        : null;

    // Completed tasks don't add dots; the day gets a ✓ instead (they stay
    // listed under the day's events below).
    List<Color> dotsForDay(int day) {
      final iso = dateString(DateTime(_current.year, _current.month, day));
      final cats = <CalCategory>[];
      for (final e in allEvents) {
        if (e.date == iso &&
            !e.completed &&
            !isOpenHeatWindow(e) &&
            !cats.contains(e.category)) {
          cats.add(e.category);
        }
      }
      return [for (final c in cats.take(2)) calCategoryConfig(c).dot];
    }

    // Open heat check windows: one line per sow under each of their days,
    // each sow on her own row through the month.
    final monthFrom = dateString(DateTime(_current.year, _current.month, 1));
    final monthTo = dateString(DateTime(_current.year, _current.month + 1, 0));
    final heatLanes = heatWindowLanes(categoryFiltered, monthFrom, monthTo);
    final heatLaneCount = heatLanes.isEmpty
        ? 0
        : (heatLanes.values.reduce((a, b) => a > b ? a : b) + 1).clamp(1, maxHeatLanes);
    HeatDayLines heatForDay(int day) => heatLinesForDay(
      categoryFiltered,
      heatLanes,
      heatLaneCount,
      dateString(DateTime(_current.year, _current.month, day)),
    );

    bool doneForDay(int day) {
      if (!_showDone) return false;
      final iso = dateString(DateTime(_current.year, _current.month, day));
      return allEvents.any((e) => e.date == iso && e.completed);
    }

    final categoryLabel = switch (_filter) {
      null => null,
      CalCategory.expectedFarrowing => context.t('expectedFarrowingTitle'),
      final f => context.t(calKindLabelKey(f)),
    };

    // Figma: `${selectedDayLabel}${filter !== "all" ? " · " + label : ""}`
    // when a day is selected, else the plain category/"All Events" heading.
    final heading = selectedDate != null
        ? (categoryLabel != null
              ? '${DateFormat('MMMM d, yyyy').format(selectedDate)} · $categoryLabel'
              : DateFormat('MMMM d, yyyy').format(selectedDate))
        : switch (_filter) {
            null => context.t('allEvents'),
            CalCategory.expectedFarrowing => context.t(
              'expectedFarrowingTitle',
            ),
            final f => context.t('categoryEventsHeading', {
              'category': context.t(calKindLabelKey(f)),
            }),
          };

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.calendar),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.zero,
          children: [
            _CalendarHeader(
              monthLabel: DateFormat('MMMM yyyy').format(_current),
              year: _current.year,
              month: _current.month,
              todayDay: todayDay,
              selectedDay: _selectedDay,
              dotsForDay: dotsForDay,
              doneForDay: doneForDay,
              heatForDay: heatForDay,
              onToday: _goToToday,
              onPrev: () => _navigateMonth(-1),
              onNext: () => _navigateMonth(1),
              onMonthLabelTap: _openMonthYearPicker,
              onDayTap: _toggleDay,
            ),
            Container(
              decoration: const BoxDecoration(
                color: AppColors.white,
                border: Border(bottom: BorderSide(color: AppColors.neutral200)),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CalendarFilterChips(
                    value: _filter,
                    options: _filterOptions(context),
                    onChanged: (v) => setState(() => _filter = v),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: CalendarQuickCounts(
                          counts: calendarQuickCounts(categoryFiltered),
                          value: _quick,
                          onChanged: (v) => setState(() {
                            _quick = v;
                            _selectedDay = null;
                          }),
                        ),
                      ),
                      const SizedBox(width: 8),
                      CalendarShowDone(
                        value: _showDone,
                        onChanged: (v) => setState(() => _showDone = v),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 20),
              child: loading
                  ? const Padding(
                      padding: EdgeInsets.symmetric(vertical: 48),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  : error != null
                  ? _ErrorBox(message: error, onRetry: _refresh)
                  : CalendarEventList(
                      heading: heading,
                      events: displayedEvents,
                      onTap: (e) => _openDetail(taskC, e),
                      onClear: selectedDate != null
                          ? () => setState(() => _selectedDay = null)
                          : null,
                      selectedDay: selectedDate == null ? null : dateString(selectedDate),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  void _openDetail(MyTaskController taskC, CalEvent event) {
    // A window (a Heat Check task drawn as its window opens as the task).
    final heat = event.type == CalEventType.heat ? event.heat : null;
    if (heat != null) {
      openHeatWindowSheet(
        context,
        heat: heat,
        breeding: context
            .read<MyHomeController>()
            .breedings
            .where((b) => b.id == heat.breedingId)
            .firstOrNull,
        // Any caretaker can record a heat check (the Owner decides).
        hasCaretaker: false,
        checks: context.read<MyPregnancyCheckController?>()?.checks ?? const [],
        canRecord: true,
        canAssign: false,
        checkController: context.read<MyPregnancyCheckController?>(),
        // Her Heat Check task (if any) is done now.
        onRecorded: () => taskC.load(silent: true),
      );
      return;
    }
    if (event.type == CalEventType.farrowing) {
      showAppBottomSheet<void>(
        context,
        title: context.tRead(
          event.tentative
              ? 'expectedFarrowingIfPregnant'
              : 'expectedFarrowingTitle',
        ),
        child: CaretakerExpectedFarrowingSheet(breedingId: event.sourceId),
      );
      return;
    }

    // A plan: open its task when it's this caretaker's (doing the task does
    // the plan), else the plan itself, read-only.
    var taskId = event.sourceId;
    if (event.type == CalEventType.vaccination) {
      final plan = context
          .read<MyVaccinationController>()
          .records
          .where((r) => r.id == event.sourceId)
          .firstOrNull;
      if (plan == null) return;
      final planTask = plan.task;
      final known =
          planTask != null && taskC.tasks.any((t) => t.id == planTask.id);
      if (!known) {
        openPlanDetailSheet(
          context,
          plan: plan,
          sowLabel: taskC.sowById(plan.sowId)?.tagId,
          assigneeName: planTask?.assigneeName,
        );
        return;
      }
      taskId = planTask.id;
    }

    Task? task;
    for (final t in taskC.tasks) {
      if (t.id == taskId) {
        task = t;
        break;
      }
    }
    if (task == null) return;
    final t = task;

    openCaretakerTaskDetailSheet(
      context,
      heatOpenUntil: event.heatOpenUntil,
      heat: event.heat,
      task: t,
      relatedSow: taskC.sowById(t.sowId),
      onMarkDone: () => _markTaskDone(taskC, t),
      // Only the actual completer may reopen a completed task — if the Owner
      // completed this one, this Caretaker cannot undo it here (backend-
      // enforced; this is UI parity with that rule). Mirrors the exact same
      // gate already used by caretaker_tasks_screen.dart's own `onToggle`.
      onUndo: t.completed && t.completedByRole == 'caretaker'
          ? () => _undoTaskCompletion(taskC, t)
          : null,
    );
  }

  Future<void> _markTaskDone(MyTaskController taskC, Task task) async {
    Navigator.of(context).pop(); // close the task-detail sheet first
    // A Health Assessment task: her assessment (submitting completes it).
    if (task.isHealthAssessment) {
      await Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => CaretakerHealthScreen(task: task)),
      );
      if (mounted) await taskC.load(silent: true);
      return;
    }
    // A Heat Check task: her page, where the check is recorded.
    if (task.isHeatCheck) {
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => CaretakerSowDetailScreen(sowId: task.sowId!),
        ),
      );
      if (mounted) await taskC.load(silent: true);
      return;
    }
    // One tap — a note is never required ("Add a note" right after).
    try {
      await taskC.complete(task.id);
      if (mounted) showTaskDone(context, taskC, task);
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _undoTaskCompletion(MyTaskController taskC, Task task) async {
    Navigator.of(context).pop(); // close the task-detail sheet first
    try {
      await taskC.reopen(task.id);
      if (mounted) showSnack(context, context.tRead('taskMarkedIncomplete'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    }
  }
}

/// White header block: "Calendar" H1 (Figma `text-2xl font-bold`), month
/// nav, weekday row, and the (Caretaker) month grid.
class _CalendarHeader extends StatelessWidget {
  const _CalendarHeader({
    required this.monthLabel,
    required this.year,
    required this.month,
    required this.todayDay,
    required this.selectedDay,
    required this.dotsForDay,
    required this.doneForDay,
    required this.heatForDay,
    required this.onToday,
    required this.onPrev,
    required this.onNext,
    required this.onMonthLabelTap,
    required this.onDayTap,
  });

  final String monthLabel;
  final int year;
  final int month;
  final int? todayDay;
  final int? selectedDay;
  final List<Color> Function(int day) dotsForDay;
  final bool Function(int day) doneForDay;

  /// Inside an open heat check window (an indigo line under the date).
  final HeatDayLines Function(int day) heatForDay;
  final VoidCallback onToday;
  final VoidCallback onPrev;
  final VoidCallback onNext;
  final VoidCallback onMonthLabelTap;
  final ValueChanged<int> onDayTap;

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
          Text(
            context.t('calendarPageTitle'),
            style: const TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            context.t('calendarSubtitle'),
            style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
          ),
          const SizedBox(height: 12),
          const CalendarLegend(),
          const SizedBox(height: 16),
          Row(
            children: [
              CalendarTodayButton(onTap: onToday),
              const SizedBox(width: 4),
              _NavButton(icon: Lucide.chevronLeft, onTap: onPrev),
              _NavButton(icon: Lucide.chevronRight, onTap: onNext),
              const Spacer(),
              InkWell(
                onTap: onMonthLabelTap,
                borderRadius: BorderRadius.circular(8),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        monthLabel,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(width: 4),
                      const LucideIcon(
                        Lucide.chevronDown,
                        size: 18,
                        color: AppColors.neutral500,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          CaretakerMonthGrid(
            year: year,
            month: month,
            todayDay: todayDay,
            selectedDay: selectedDay,
            dotsForDay: dotsForDay,
            doneForDay: doneForDay,
            heatForDay: heatForDay,
            onDayTap: onDayTap,
          ),
        ],
      ),
    );
  }
}

class _NavButton extends StatelessWidget {
  const _NavButton({required this.icon, required this.onTap});

  final LucideGlyph icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      customBorder: const CircleBorder(),
      child: Padding(
        padding: const EdgeInsets.all(8),
        child: LucideIcon(icon, size: 20, color: AppColors.neutral700),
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
            child: Text(context.t('tryAgain')),
          ),
        ],
      ),
    );
  }
}

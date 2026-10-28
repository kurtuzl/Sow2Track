import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/task_sow_eligibility.dart';
import '../core/errors.dart';
import '../home/widgets/gestation_card.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../models/caretaker.dart';
import '../models/task.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/month_year_picker_sheet.dart';
import '../shared/widgets/snack.dart';
import '../state/breeding_controller.dart';
import '../state/caretaker_controller.dart';
import '../state/task_controller.dart';
import '../state/vaccination_controller.dart';
import '../tasks/sheets/edit_task_sheet.dart';
import 'calendar_event.dart';
import 'widgets/event_detail_sheet.dart';
import 'widgets/cal_detail.dart' show CalOpenInLink;
import 'widgets/calendar_controls.dart';
import 'widgets/month_grid.dart';
import 'widgets/upcoming_events.dart';

import 'package:go_router/go_router.dart';

import '../models/notification.dart';
import '../state/pregnancy_check_controller.dart';
import '../pregnancy_check/record_heat_check.dart';
import 'widgets/heat_window_sheet.dart';
import '../home/widgets/awaiting_confirmation_card.dart';
import '../shared/widgets/lucide_icons.dart';

/// Calendar — Figma Make `pages/Calendar.tsx`. A month grid (day dots) over a
/// filterable list of upcoming events, both projected from the live
/// `/api/breedings` (Expected Farrowing) and `/api/tasks` (due dates) data. No
/// separate calendar collection.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});

  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  DateTime _current = nowInManila();

  /// `null` == "All Events".
  CalCategory? _filter;

  /// Everyone's / only mine / only the caretakers' items.
  String _who = 'all';

  /// The picked count (Overdue / Due today / Next 7 days), or null — all.
  String? _quick;

  /// The ✓ for done work on the grid only when ticked (same as Web).
  bool _showDone = false;

  /// Day-of-month selected on the grid, or null — Figma `Calendar.tsx`'s
  /// `selectedDay` state. Mirrors `_CaretakerCalendarScreenState._selectedDay`.
  int? _selectedDay;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final tasks = context.read<TaskController>();
      final breedings = context.read<BreedingController>();
      final caretakers = context.read<CaretakerController>();
      if (!tasks.initialised) tasks.load();
      if (!tasks.caretakerManagementInitialised) {
        tasks.loadCaretakerManagement();
      }
      if (!breedings.initialised) breedings.load();
      if (!caretakers.initialised) caretakers.load();
      final plans = context.read<VaccinationController>();
      if (!plans.initialised) plans.load(silent: true);
    });
  }

  Future<void> _refresh() async {
    await Future.wait([
      context.read<TaskController>().load(silent: true),
      context.read<TaskController>().loadCaretakerManagement(silent: true),
      context.read<BreedingController>().load(),
      context.read<CaretakerController>().load(silent: true),
      context.read<VaccinationController>().load(silent: true),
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
    final taskC = context.watch<TaskController>();
    final plans = context.watch<VaccinationController>().records;
    final breedingC = context.watch<BreedingController>();
    final caretakerC = context.watch<CaretakerController>();
    // Heat check windows on the calendar.
    final heatChecks = watchPregnancyChecks<PregnancyCheckController>(context);

    final loading =
        (!taskC.initialised && taskC.status == TaskLoadStatus.loading) ||
        (!taskC.caretakerManagementInitialised &&
            taskC.caretakerManagementStatus == TaskLoadStatus.loading) ||
        (!breedingC.initialised && breedingC.loading);
    final error =
        (!taskC.initialised ? taskC.error : null) ??
        (!taskC.caretakerManagementInitialised
            ? taskC.caretakerManagementError
            : null) ??
        (!breedingC.initialised ? breedingC.error : null);

    // The Owner must see every task on the farm in Calendar, including ones
    // assigned to a Caretaker — `taskC.tasks` (`GET /api/tasks`) deliberately
    // excludes those (the Owner Tasks page's own scoping), so they're merged
    // in here from `caretakerManagementTasks` (`GET
    // /api/tasks/caretaker-management`). The two lists are exact complements
    // server-side (never overlap), so no dedup is needed.
    final allEvents = buildCalendarEvents(
      breedings: breedingC.breedings,
      tasks: [...taskC.tasks, ...taskC.caretakerManagementTasks],
      sows: taskC.sows,
      includeCompletedTasks: true,
      plans: plans,
      checks: heatChecks?.checks ?? const [],
    );
    // Overdue, then upcoming, then farrowing/other active events, with
    // completed tasks sinking to their own group at the bottom — see
    // calendarEventTier (calendar_event.dart), shared with the Caretaker
    // calendar screen so both follow the identical ordering.
    final categoryFiltered = sortCalendarEventsForDisplay([
      for (final e in allEvents)
        if (eventMatchesFilter(e, _filter) &&
            (_who == 'all' || (_who == 'mine') == (e.assignedTo == null)))
          e,
    ]);

    final selectedDate = _selectedDay != null
        ? DateTime(_current.year, _current.month, _selectedDay!)
        : null;
    final filtered = selectedDate == null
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

    return AppScaffold(
      currentRoute: '/calendar',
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
                  if (caretakerC.caretakers.any(
                    (c) => c.status == CaretakerStatus.active,
                  )) ...[
                    _WhoFilter(
                      value: _who,
                      onChanged: (v) => setState(() => _who = v),
                    ),
                    const SizedBox(height: 12),
                  ],
                  _FilterLabel(context.t('calFilterKind')),
                  const SizedBox(height: 6),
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
                      onTap: (e) => _openDetail(taskC, caretakerC, e),
                      onClear: selectedDate != null
                          ? () => setState(() => _selectedDay = null)
                          : null,
                      selectedDay: selectedDate == null ? null : dateString(selectedDate),
                      assigneeName: (e) => caretakerC.byId(e.assignedTo)?.name,
                    ),
            ),
          ],
        ),
      ),
    );
  }

  void _openDetail(
    TaskController taskC,
    CaretakerController caretakerC,
    CalEvent event,
  ) {
    // A window (a Heat Check task drawn as its window opens as the task).
    final heat = event.type == CalEventType.heat ? event.heat : null;
    if (heat != null) {
      final breeding = context
          .read<BreedingController>()
          .breedings
          .where((b) => b.id == heat.breedingId)
          .firstOrNull;
      openHeatWindowSheet(
        context,
        heat: heat,
        breeding: breeding,
        hasCaretaker: caretakerC.caretakers.any(
          (c) => c.status == CaretakerStatus.active,
        ),
        checks: context.read<PregnancyCheckController?>()?.checks ?? const [],
        canRecord: true,
        canAssign: true,
        checkController: context.read<PregnancyCheckController?>(),
        // Her Heat Check task (if any) is done now.
        onRecorded: () => taskC.loadCaretakerManagement(silent: true),
        onOpenIn: () => _openIn('/', GestationFocusLaunch(sowId: heat.sowId)),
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
        child: _ExpectedFarrowingSheet(
          breedingId: event.sourceId,
          onOpenIn: (sowId) => _openIn('/', GestationFocusLaunch(sowId: sowId)),
        ),
      );
      return;
    }

    // A plan: open its task when it has one (doing the task does the plan),
    // else the plan itself, read-only.
    var taskId = event.sourceId;
    if (event.type == CalEventType.vaccination) {
      final plan = context
          .read<VaccinationController>()
          .records
          .where((r) => r.id == event.sourceId)
          .firstOrNull;
      if (plan == null) return;
      final planTask = plan.task;
      final known =
          planTask != null &&
          [
            ...taskC.tasks,
            ...taskC.caretakerManagementTasks,
          ].any((t) => t.id == planTask.id);
      if (!known) {
        openPlanDetailSheet(
          context,
          plan: plan,
          sowLabel: taskC.sowById(plan.sowId)?.tagId,
          assigneeName: planTask?.assigneeName,
          onOpenIn: () => _openIn(
            '/care',
            HealthVaccinationLaunch(sowId: plan.sowId, highlightRecordId: plan.id, focused: true),
          ),
        );
        return;
      }
      taskId = planTask.id;
    }

    Task? task;
    for (final t in [...taskC.tasks, ...taskC.caretakerManagementTasks]) {
      if (t.id == taskId) {
        task = t;
        break;
      }
    }
    if (task == null) return;
    final t = task;
    final assignedCaretakerName = caretakerC.byId(t.assignedTo)?.name;
    final breedingC = context.read<BreedingController>();
    final needsAssessment = taskNeedsAssessment(
      t,
      breedingC.initialised ? breedingC.breedings : null,
      todayString(),
    );

    final needsHeatCheck = taskNeedsHeatCheck(
      t,
      breedingC.initialised ? breedingC.breedings : null,
    );
    openTaskDetailSheet(
      context,
      heatOpenUntil: event.heatOpenUntil,
      heat: event.heat,
      needsAssessment: needsAssessment,
      needsHeatCheck: needsHeatCheck,
      task: t,
      relatedSow: taskC.sowById(t.sowId),
      assignedCaretakerName: assignedCaretakerName,
      onOpenIn: () => _openIn('/tasks', CalendarTaskLaunch(t.id)),
      onEdit: () {
        Navigator.of(context).pop();
        openEditTaskSheet(context, t);
      },
      // Also offered for a Caretaker-assigned task — same as Caretaker → View
      // Details. The backend keeps the assignment, records the Owner as the
      // completer, and notifies the Caretaker (taskCompletedByOwner).
      onMarkDone: t.completed
          ? null
          : needsAssessment
          // Completed by doing the sow's assessment — never a tick (unless
          // she can't be assessed any more).
          ? () {
              Navigator.of(context).pop();
              context.push(
                '/sow-condition',
                extra: HealthTaskLaunch(sowId: t.sowId!, taskId: t.id),
              );
            }
          : needsHeatCheck
          // Recorded for THIS sow, right here.
          ? () {
              final breeding = breedingC.breedings
                  .where(
                    (b) =>
                        b.sowId == t.sowId &&
                        !b.completed &&
                        b.pregnancyStatus == Breeding.statusPending,
                  )
                  .firstOrNull;
              final checks = context.read<PregnancyCheckController?>();
              Navigator.of(context).pop();
              if (breeding == null || checks == null) return;
              recordHeatCheckFor(
                context,
                breeding: breeding,
                checks: checks,
                onRecorded: () async {
                  await taskC.load(silent: true);
                  await taskC.loadCaretakerManagement(silent: true);
                },
              );
            }
          : () => _toggleTaskCompletion(taskC, t),
      // Only when the Owner themselves completed it — mirrors the backend's
      // canReopenTask and CaretakerDetailModal.tsx's `byOwner` gate (see
      // event_detail_sheet.dart's doc comment). A task the Caretaker
      // completed never gets this button here.
      onUndo: t.completed && t.completedByRole == 'owner'
          ? () => _toggleTaskCompletion(taskC, t)
          : null,
    );
  }

  /// "Open in …": closes the sheet and opens the page on top — ← (top-left)
  /// comes back here, same month and day.
  void _openIn(String route, Object launch) {
    Navigator.of(context).pop();
    context.push(route, extra: launch);
  }

  Future<void> _toggleTaskCompletion(TaskController taskC, Task task) async {
    Navigator.of(context).pop();
    final wasCompleted = task.completed;
    try {
      await taskC.toggleCompletion(task);
      // A plan's task: its plan changed too.
      if (task.isVaccinationRecordTask && mounted) {
        await context.read<VaccinationController>().load(silent: true);
      }
      if (mounted) {
        showSnack(
          context,
          context.tRead(
            wasCompleted ? 'taskMarkedIncomplete' : 'taskMarkedDone',
          ),
        );
      }
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    }
  }
}

/// Everyone · Mine · Caretakers' — a small segmented switch (same as Web).
class _WhoFilter extends StatelessWidget {
  const _WhoFilter({required this.value, required this.onChanged});

  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    // A segmented switch (one of three) — same as Web.
    Widget option(String key, String label) {
      final on = value == key;
      return Expanded(
        child: InkWell(
          key: Key('calWho-$key'),
          onTap: () => onChanged(key),
          borderRadius: BorderRadius.circular(8),
          child: Container(
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(vertical: 7),
            decoration: BoxDecoration(
              color: on ? AppColors.white : Colors.transparent,
              borderRadius: BorderRadius.circular(8),
              boxShadow: on
                  ? const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))]
                  : null,
            ),
            child: Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: on ? AppColors.neutral900 : AppColors.neutral500,
              ),
            ),
          ),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _FilterLabel(
          context.t('calShowWorkFor').replaceFirst(RegExp(r':\s*$'), ''),
        ),
        const SizedBox(height: 6),
        Container(
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
            color: AppColors.neutral100,
            borderRadius: BorderRadius.circular(11),
          ),
          child: Row(
            children: [
              option('all', context.t('calWhoAll')),
              option('mine', context.t('calWhoMine')),
              option('caretakers', context.t('calWhoCaretakers')),
            ],
          ),
        ),
      ],
    );
  }
}

/// Small grey caps label above a filter ("SHOW WORK FOR", "KIND OF WORK").
class _FilterLabel extends StatelessWidget {
  const _FilterLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text.toUpperCase(),
    style: const TextStyle(
      fontSize: 11,
      fontWeight: FontWeight.w600,
      letterSpacing: 0.5,
      color: AppColors.neutral500,
    ),
  );
}

/// The "Expected Farrowing" bottom-sheet body — Figma `Calendar.tsx` embeds the
/// shared `SowGestationCard`. This mirrors it with the app's [GestationCard]
/// (edit / delete / "Farrowed" all handled inside that widget). Closes itself
/// when the breeding is deleted or farrowed and drops off the active list.
class _ExpectedFarrowingSheet extends StatelessWidget {
  const _ExpectedFarrowingSheet({required this.breedingId, required this.onOpenIn});

  final String breedingId;

  /// "Open in Breeding & Farrowing": her card, just her.
  final ValueChanged<String> onOpenIn;

  @override
  Widget build(BuildContext context) {
    final c = context.watch<BreedingController>();
    Breeding? breeding;
    for (final b in c.breedings) {
      if (b.id == breedingId && !b.completed) {
        breeding = b;
        break;
      }
    }

    if (breeding == null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final nav = Navigator.of(context);
        if (nav.canPop()) nav.pop();
      });
      return const SizedBox.shrink();
    }

    // Not confirmed yet: her pregnancy check (record, confirm…) — Farrowed
    // comes once she's confirmed.
    final sowId = breeding.sowId;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (breeding.pregnancyStatus == Breeding.statusPending)
          AwaitingConfirmationCard(breeding: breeding)
        else
          GestationCard(
            breeding: breeding,
            lockFarrowingDateToToday: true,
            showDelete: false,
          ),
        CalOpenInLink(pageKey: 'navHome', onTap: () => onOpenIn(sowId)),
      ],
    );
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
          MonthGrid(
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

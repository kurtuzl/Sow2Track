import 'dart:async';

import 'package:flutter/material.dart';
import '../shared/widgets/rise_in.dart';

import '../sow_condition/vaccination/record_done_sheet.dart';

import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/owner_work.dart';
import '../core/task_sow_eligibility.dart';
import '../core/task_categories.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../models/notification.dart';
import '../models/task.dart';
import '../models/vaccination_record.dart';
import '../pregnancy_check/record_heat_check.dart';
import '../sow_condition/vaccination/add_edit_vax_record_sheet.dart'
    show openEditVaxRecordSheet;
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/breeding_controller.dart';
import '../state/sow_controller.dart';
import '../core/vaccination_timeline.dart' show isWeaningPlan;
import '../home/widgets/litter_end_sheet.dart' show openLitterEndSheet;
import '../state/caretaker_controller.dart';
import '../state/pregnancy_check_controller.dart';
import '../state/task_controller.dart';
import '../state/vaccination_controller.dart';
import 'sheets/create_task_sheet.dart';
import 'sheets/edit_task_sheet.dart';
import 'sheets/heat_work_edit_sheet.dart';
import 'widgets/owner_work_card.dart';
import 'widgets/task_card.dart';
import 'widgets/task_category_dropdown.dart';
import 'widgets/task_stat_cards.dart';
import 'widgets/task_due_line.dart' show heatTaskWindowOf;
import '../pregnancy_check/heat_task_screen.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/highlight_frame.dart';

enum _Filter { all, dueToday, missing, upcoming, completed }

/// The stat card matching [f], if any (Overdue ↔ the Missing filter).
TaskStat? _statFor(_Filter f) => switch (f) {
  _Filter.dueToday => TaskStat.dueToday,
  _Filter.missing => TaskStat.overdue,
  _Filter.upcoming => TaskStat.upcoming,
  _Filter.completed => TaskStat.completed,
  _Filter.all => null,
};

_Filter _filterFor(TaskStat s) => switch (s) {
  TaskStat.dueToday => _Filter.dueToday,
  TaskStat.overdue => _Filter.missing,
  TaskStat.upcoming => _Filter.upcoming,
  TaskStat.completed => _Filter.completed,
};

/// Kind dropdown options: All · Farm tasks · Health check · Heat check ·
/// Vaccination & Care (same as Web). Farm tasks = General, Cleaning and the
/// old kinds.
List<({String labelKey, TaskCategory? value})> _categoryOptions() =>
    taskKindFilterOptions;

/// Tasks — Figma Make `pages/Tasks.tsx`. Real data via `GET /api/tasks` and the
/// `/:id/{complete,reopen}` + `PATCH` + `DELETE` actions (Owner-only backend).
class TasksScreen extends StatefulWidget {
  const TasksScreen({
    super.key,
    this.initialOpenTaskId,
    this.openedFromNotification = false,
    this.showBack = false,
    this.initialOpenPlanId,
    this.openedFromCareNotification = false,
  });

  /// Opened from a care reminder (bell): that plan of mine, highlighted — or
  /// a message when it's already done / given to a caretaker.
  final String? initialOpenPlanId;
  final bool openedFromCareNotification;

  /// Set when opened from a task notification (see `core/router.dart`'s
  /// `/tasks` route, fed by `notification_center_sheet.dart`'s `extra`). The
  /// task's CURRENT status is resolved from the already-loaded list once
  /// available — never trusts whatever status the notification implied when
  /// it was created. Null even when [openedFromNotification] is true for the
  /// two "deleted" notification types, which never carry a taskId.
  final String? initialOpenTaskId;

  /// True whenever this screen was reached via ANY task notification tap —
  /// including the two "deleted" types, where [initialOpenTaskId] is null.
  /// Distinguishes "opened from a notification whose task is gone" (show a
  /// message) from "opened normally" (say nothing), which a null
  /// [initialOpenTaskId] alone can't tell apart.
  final bool openedFromNotification;

  /// Opened from a Calendar card: ← (top-left) goes back to it.
  final bool showBack;

  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  _Filter _filter = _Filter.all;

  /// `null` == "All Categories".
  TaskCategory? _categoryFilter;
  final Set<String> _busy = {};
  bool _consumedInitialOpenTaskId = false;
  bool _consumedInitialOpenPlanId = false;

  /// The task a notification tap is pointing at — briefly highlighted and
  /// scrolled into view, then cleared automatically. Never persisted,
  /// doesn't touch the task itself.
  String? _highlightedTaskId;
  final GlobalKey _highlightedTaskKey = GlobalKey();
  Timer? _highlightTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<TaskController>();
      if (!c.initialised) c.load();
      final caretakers = context.read<CaretakerController>();
      if (!caretakers.initialised) caretakers.load();
      // My own care work (plans and heat checks nobody was given).
      final plans = context.read<VaccinationController?>();
      if (plans != null && !plans.initialised) plans.load(silent: true);
      final breedings = context.read<BreedingController?>();
      if (breedings != null) {
        if (!breedings.initialised) breedings.load();
        // A caretaker's heat check task keeps her window off my list.
        if (!c.caretakerManagementInitialised) {
          c.loadCaretakerManagement(silent: true);
        }
      }
    });
  }

  /// My own care work that isn't a task: planned vaccines / medications /
  /// practices and heat checks nobody was given (core/owner_work.dart).
  List<OwnerWork> _work(TaskController c) {
    final breedingC = context.watch<BreedingController?>();
    final plans =
        context.watch<VaccinationController?>()?.records ??
        const <VaccinationRecord>[];
    final checks =
        watchPregnancyChecks<PregnancyCheckController>(context)?.checks ??
        const [];
    final breedings = breedingC != null && breedingC.initialised
        ? breedingC.breedings
        : const <Breeding>[];
    final today = todayString();
    return [
      ...ownerPlanWork(plans, c.sows, breedings, today),
      ...ownerHeatWork(breedings, checks, [
        ...c.tasks,
        ...c.caretakerManagementTasks,
      ], today),
    ];
  }

  void _maybeOpenPlan(List<OwnerWork> work) {
    if (_consumedInitialOpenPlanId || !widget.openedFromCareNotification) {
      return;
    }
    final plans = context.read<VaccinationController?>();
    final breedings = context.read<BreedingController?>();
    if (plans == null ||
        !plans.initialised ||
        breedings == null ||
        !breedings.initialised) {
      return;
    }
    _consumedInitialOpenPlanId = true;
    final target = work
        .whereType<PlanWork>()
        .where((w) => w.record.id == widget.initialOpenPlanId)
        .firstOrNull;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (target == null || target.state == WorkState.completed) {
        showSnack(context, context.tRead('careNoLongerOnList'), isError: true);
        return;
      }
      setState(() {
        _filter = target.state == WorkState.overdue
            ? _Filter.missing
            : _Filter.all;
        _categoryFilter = null;
        _highlightedTaskId = target.id;
      });
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final targetContext = _highlightedTaskKey.currentContext;
        if (targetContext != null) {
          Scrollable.ensureVisible(
            targetContext,
            duration: const Duration(milliseconds: 400),
            alignment: 0.3,
          );
        }
      });
      _highlightTimer?.cancel();
      _highlightTimer = Timer(const Duration(milliseconds: 2500), () {
        if (mounted) setState(() => _highlightedTaskId = null);
      });
    });
  }

  bool _workMatches(OwnerWork w) {
    final byStatus = switch (_filter) {
      _Filter.all => w.state != WorkState.completed,
      _Filter.dueToday => w.state == WorkState.dueToday,
      _Filter.missing => w.state == WorkState.overdue,
      _Filter.upcoming => w.state == WorkState.upcoming,
      _Filter.completed => w.state == WorkState.completed,
    };
    if (!byStatus) return false;
    if (_categoryFilter == null) return true;
    return _categoryFilter ==
        (w is PlanWork ? TaskCategory.vaccination : TaskCategory.heatCheck);
  }

  /// Her Weaning: the weaning window (how her litter ended, how many) —
  /// the same as on her card. Undo on the message.
  Future<void> _recordWeaningFrom(VaccinationRecord record) async {
    final breedingsC = context.read<BreedingController>();
    final plans = context.read<VaccinationController?>();
    final breeding = breedingsC.breedings.where((b) => b.id == record.breedingId).firstOrNull;
    if (breeding == null || breeding.farrowingDate == null) return;
    final tag = context.read<SowController?>()?.sowById(breeding.sowId)?.tagId ?? breeding.sowNumber;
    final picked = await openLitterEndSheet(context, breeding: breeding, sowTag: tag, startWeaned: true);
    if (picked == null || !mounted) return;
    final overlay = Overlay.of(context, rootOverlay: true);
    final saved = '${context.tRead('litterSavedFor', {'sow': tag})} ${context.tRead('litterHeatLine')}';
    final undone = context.tRead('weanUndone', {'sow': tag});
    final undoLabel = context.tRead('undoAction');
    try {
      await breedingsC.recordWeaning(
        breeding.id,
        picked.weanedOn,
        reason: picked.reason,
        weanedCount: picked.weanedCount,
        why: picked.why,
        note: picked.note,
        backPen: picked.backPen,
      );
      await plans?.load(silent: true);
      showSnackIn(
        overlay,
        saved,
        actionLabel: undoLabel,
        long: true,
        onAction: () => breedingsC
            .clearWeaning(breeding.id)
            .then((_) => plans?.load(silent: true))
            .then((_) => showSnackIn(overlay, undone))
            .catchError((Object error) {
              showSnackIn(overlay, describeError(error), tone: SnackTone.error);
            }),
      );
    } catch (error) {
      showSnackIn(overlay, describeError(error), tone: SnackTone.error);
    }
  }

  Future<void> _togglePlan(VaccinationRecord record, [OwnerWork? work]) async {
    if (!record.completed &&
        record.breedingId != null &&
        isWeaningPlan(type: record.type, timingKey: record.timingKey, name: record.name)) {
      return _recordWeaningFrom(record);
    }
    final plans = context.read<VaccinationController?>();
    if (plans == null) return;
    setState(() => _busy.add(record.id));
    try {
      if (record.completed) {
        await plans.undo(record);
      } else {
        await plans.complete(record);
        if (mounted && work != null) _showDone(work: work);
      }
      if (mounted) {
        showSnack(
          context,
          context.tRead(record.completed ? 'recordUndone' : 'recordMarkedDone'),
        );
      }
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(record.id));
    }
  }

  /// "Record as done" on her own care from a cycle that ended.
  Future<void> _recordDone(VaccinationRecord record, [OwnerWork? work]) async {
    final plans = context.read<VaccinationController?>();
    if (plans == null) return;
    final day = await showRecordDoneSheet(context, record);
    if (day == null || !mounted) return;
    setState(() => _busy.add(record.id));
    try {
      await plans.recordDone(record, day);
      if (mounted && work != null) _showDone(work: work);
      if (mounted) showSnack(context, context.tRead('recordMarkedDone'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(record.id));
    }
  }

  Future<void> _deletePlan(VaccinationRecord record) async {
    final plans = context.read<VaccinationController?>();
    if (plans == null) return;
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteRecordConfirmTitle'),
      message: context.tRead('deleteRecordConfirmMessage'),
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;
    setState(() => _busy.add(record.id));
    try {
      await plans.delete(record.id);
      if (mounted) showSnack(context, context.tRead('recordDeleted'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(record.id));
    }
  }

  /// Her active caretaker (for "Who will do it?"), or null.
  /// Record her heat check right here (her name is on the form).
  void _recordHeat(TaskController c, Breeding breeding) {
    final checks = context.read<PregnancyCheckController?>();
    if (checks == null) return;
    recordHeatCheckFor(
      context,
      breeding: breeding,
      checks: checks,
      // Recording completes her Heat Check task, if any.
      onRecorded: () => c.load(silent: true),
    );
  }

  /// New task(s): All, each outlined with "✓ Just added".
  Future<void> _createTask() async {
    final ids = await openCreateTaskSheet(context);
    if (!mounted || ids.isEmpty) return;
    setState(() {
      _filter = _Filter.all;
      _categoryFilter = null;
    });
    JustDone.mark(ids.map(JustDone.task), context.tRead('flashJustAdded'));
  }

  /// Ticked off just now: still listed, ticked with "✓ Done", for a moment
  /// — then it leaves (same as Web).
  final Map<String, Task> _lingering = {};
  final Map<String, OwnerWork> _lingeringWork = {};
  final Map<String, Timer> _lingerTimers = {};
  static const _doneLinger = Duration(milliseconds: 1200);

  void _showDone({Task? task, OwnerWork? work}) {
    if (_filter == _Filter.completed) return;
    final id = task?.id ?? work!.id;
    setState(() {
      if (task != null) _lingering[id] = task;
      if (work != null) _lingeringWork[id] = work;
    });
    JustDone.mark([task != null ? JustDone.task(id) : JustDone.record(id)], context.tRead('flashDone'));
    _lingerTimers[id]?.cancel();
    _lingerTimers[id] = Timer(_doneLinger, () {
      if (!mounted) return;
      setState(() {
        _lingering.remove(id);
        _lingeringWork.remove(id);
      });
    });
  }

  @override
  void dispose() {
    _highlightTimer?.cancel();
    for (final t in _lingerTimers.values) {
      t.cancel();
    }
    super.dispose();
  }

  /// The Owner's own Health Assessment task (a recheck they took) while her
  /// sow can be assessed: done by assessing her — same as the Calendar.
  bool _needsAssessment(Task task) {
    final b = context.read<BreedingController?>();
    return !task.completed &&
        taskNeedsAssessment(
          task,
          b != null && b.initialised ? b.breedings : null,
          todayString(),
        );
  }

  /// A Heat Check task while her check is open: recorded on Home's Awaiting
  /// Confirmation.
  bool _needsHeatCheck(Task task) {
    final b = context.read<BreedingController?>();
    return taskNeedsHeatCheck(
      task,
      b != null && b.initialised ? b.breedings : null,
    );
  }

  bool _heatNotNeeded(Task task) {
    final b = context.read<BreedingController?>();
    return heatCheckTaskNotNeeded(
      task,
      b != null && b.initialised ? b.breedings : null,
    );
  }

  /// Awaiting Check showing only her card, with the task banner — the same
  /// flow as a Health check task (and Web). Recording completes the task.
  Future<void> _doHeatCheck(Task task) async {
    final tasks = context.read<TaskController>();
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => HeatTaskScreen.forTask(task: task, caretaker: false),
      ),
    );
    if (!mounted) return;
    await tasks.load(silent: true);
    _flashTask(task.id);
  }

  Future<void> _doAssessment(Task task) async {
    final tasks = context.read<TaskController>();
    await context.push(
      '/sow-condition',
      extra: HealthTaskLaunch(sowId: task.sowId!, taskId: task.id),
    );
    if (!mounted) return;
    await tasks.load(silent: true);
    _flashTask(task.id);
  }

  /// My own heat check → its page (only her card, the banner); my own plan →
  /// her Vaccination & Care page with it outlined. Back → the card outlined.
  Future<void> _openWork(OwnerWork w) async {
    if (w is HeatWork) {
      final h = w.heat;
      String short(String d) =>
          formatDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => HeatTaskScreen(
            sowId: h.sowId,
            title:
                '${context.tRead(h.round == 1 ? 'heatRowFirst' : 'heatRowSecond')} · ${h.sowNumber}',
            when: '${short(h.from)} – ${short(h.to)}',
            round: h.round,
            caretaker: false,
          ),
        ),
      );
    } else if (w is PlanWork) {
      await context.push(
        '/care',
        // Just her, on the plan's own section; ← goes back to Tasks.
        extra: HealthVaccinationLaunch(
          sowId: w.sow.id,
          highlightRecordId: w.record.id,
          focused: true,
        ),
      );
    }
    if (!mounted) return;
    _flashTask(w.id);
  }

  /// Back from a task's page: that task card, outlined and in view (the same
  /// as after tapping a notification).
  void _flashTask(String id) {
    setState(() => _highlightedTaskId = id);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final targetContext = _highlightedTaskKey.currentContext;
      if (targetContext != null) {
        Scrollable.ensureVisible(
          targetContext,
          duration: const Duration(milliseconds: 400),
          alignment: 0.3,
        );
      }
    });
    _highlightTimer?.cancel();
    _highlightTimer = Timer(const Duration(milliseconds: 2500), () {
      if (mounted) setState(() => _highlightedTaskId = null);
    });
  }

  Future<void> _toggle(TaskController c, Task task) async {
    if (_needsAssessment(task)) {
      _doAssessment(task);
      return;
    }
    if (_needsHeatCheck(task)) {
      _doHeatCheck(task);
      return;
    }
    setState(() => _busy.add(task.id));
    try {
      final updated = await c.toggleCompletion(task);
      if (!mounted) return;
      if (updated.completed) _showDone(task: updated);
      showSnack(
        context,
        updated.completed
            ? context.tRead('taskCompletedMessage')
            : context.tRead('taskMarkedIncomplete'),
      );
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(task.id));
    }
  }

  Future<void> _delete(TaskController c, Task task) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteThisTaskTitle'),
      message: context.tRead('deleteTaskWarning'),
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _busy.add(task.id));
    try {
      await c.deleteTask(task.id);
      if (mounted) showSnack(context, context.tRead('taskDeletedShort'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(task.id));
    }
  }

  void _maybeApplyInitialOpenTaskId(TaskController c) {
    if (_consumedInitialOpenTaskId ||
        !widget.openedFromNotification ||
        !c.initialised) {
      return;
    }
    _consumedInitialOpenTaskId = true;

    Task? target;
    final targetId = widget.initialOpenTaskId;
    if (targetId != null) {
      for (final t in c.tasks) {
        if (t.id == targetId) {
          target = t;
          break;
        }
      }
    }

    if (target == null) {
      // This screen lists only the Owner's own tasks — a caretaker's task
      // (completed/created/reopened by them, or its reminder/overdue alert)
      // is looked up in the existing caretaker-management list and opened in
      // that caretaker's details instead.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _openCaretakerTaskOrReportGone(c, targetId);
      });
      return;
    }

    final resolvedId = target.id;
    final next = target.completed
        ? _Filter.completed
        : (c.isOverdue(target) ? _Filter.missing : _Filter.all);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      setState(() {
        _filter = next;
        _categoryFilter =
            null; // never let an active category filter hide the target
        _highlightedTaskId = resolvedId;
      });
      // A second frame callback — the GlobalKey only attaches to the target's
      // card once the setState above has actually rebuilt the list.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final targetContext = _highlightedTaskKey.currentContext;
        if (targetContext != null) {
          Scrollable.ensureVisible(
            targetContext,
            duration: const Duration(milliseconds: 400),
            alignment: 0.3,
          );
        }
      });
      _highlightTimer?.cancel();
      _highlightTimer = Timer(const Duration(milliseconds: 2500), () {
        if (mounted) setState(() => _highlightedTaskId = null);
      });
    });
  }

  Future<void> _openCaretakerTaskOrReportGone(
    TaskController c,
    String? taskId,
  ) async {
    if (taskId != null) {
      // Fresh list — the notification may be about a task created moments ago.
      await c.loadCaretakerManagement(silent: c.caretakerManagementInitialised);
      if (!mounted) return;
      for (final t in c.caretakerManagementTasks) {
        final caretakerId = t.assignedTo;
        if (t.id == taskId && caretakerId != null) {
          context.go(
            '/caretaker',
            extra: CaretakerNotificationLaunch(
              caretakerId: caretakerId,
              taskId: t.id,
            ),
          );
          return;
        }
      }
    }
    // Either the notification never had a taskId (the two "deleted" types)
    // or the task is gone/inaccessible for some other reason — same message.
    showSnack(context, context.tRead('taskNoLongerAvailable'), isError: true);
  }

  List<Task> _visible(TaskController c) {
    final byStatus = switch (_filter) {
      // "All" never includes completed tasks.
      _Filter.all => c.activeTasks,
      _Filter.dueToday => [
        for (final t in c.activeTasks)
          if (isTaskDueToday(t, heatTaskWindowOf(context, t))) t,
      ],
      _Filter.missing => [
        for (final t in c.activeTasks)
          if (isTaskOverdue(t, heatTaskWindowOf(context, t))) t,
      ],
      _Filter.upcoming => [
        for (final t in c.activeTasks)
          if (isTaskUpcoming(t, heatTaskWindowOf(context, t))) t,
      ],
      _Filter.completed => c.completedTasks,
    };
    final shown = [
      ...byStatus,
      for (final t in _lingering.values)
        if (_filter != _Filter.completed && !byStatus.any((x) => x.id == t.id)) t,
    ];
    if (_categoryFilter == null) return shown;
    return [
      for (final t in shown)
        if (workKindOf(t.category) == _categoryFilter) t,
    ];
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<TaskController>();
    context.watch<CaretakerController>(); // rebuild when assignee names load
    _maybeApplyInitialOpenTaskId(c);
    final work = _work(c);
    int count(WorkState s) => work.where((w) => w.state == s).length;
    _maybeOpenPlan(work);

    return AppScaffold(
      currentRoute: '/tasks',
      showBack: widget.showBack,
      body: RefreshIndicator(
        onRefresh: () => c.load(silent: true),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.zero,
          children: [
            _Header(
              controller: c,
              extraActive: work.length - count(WorkState.completed),
              extraCompleted: count(WorkState.completed),
              filter: _filter,
              onFilter: _setFilter,
              categoryFilter: _categoryFilter,
              onCategory: (v) => setState(() => _categoryFilter = v),
              onCreate: _createTask,
            ),
            TaskStatCards(
              dueToday:
                  c.activeTasks.where((t) => isTaskDueToday(t, heatTaskWindowOf(context, t))).length +
                  count(WorkState.dueToday),
              overdue: c.activeTasks.where((t) => isTaskOverdue(t, heatTaskWindowOf(context, t))).length + count(WorkState.overdue),
              upcoming:
                  c.activeTasks.where((t) => isTaskUpcoming(t, heatTaskWindowOf(context, t))).length +
                  count(WorkState.upcoming),
              completed: c.completedTasks.length + count(WorkState.completed),
              selected: _statFor(_filter),
              // Tapping the active card returns to All (Figma).
              onTap: (stat) {
                final f = _filterFor(stat);
                _setFilter(_filter == f ? _Filter.all : f);
              },
            ),
            // Switching tabs: the new list rises in (core/motion.dart).
            RiseIn(key: ValueKey('$_filter-$_categoryFilter'), child: _body(c, work)),
          ],
        ),
      ),
    );
  }

  void _setFilter(_Filter f) => setState(() => _filter = f);

  Widget _body(TaskController c, List<OwnerWork> allWork) {
    // My own work (plans, heat checks) loads alongside the tasks — wait for
    // it the first time, so the list shows once, complete (no counts jumping
    // and cards moving a moment later). A failed load doesn't hold it up.
    final plans = context.watch<VaccinationController?>();
    final breedings = context.watch<BreedingController?>();
    final workPending =
        (plans != null &&
            !plans.initialised &&
            plans.status != VaxLoadStatus.error) ||
        (breedings != null &&
            !breedings.initialised &&
            breedings.error == null) ||
        (breedings != null &&
            !c.caretakerManagementInitialised &&
            c.caretakerManagementStatus != TaskLoadStatus.error);
    if ((!c.initialised && c.status == TaskLoadStatus.loading) ||
        (workPending && c.status != TaskLoadStatus.error)) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == TaskLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? context.t('couldNotLoadTasks'),
          onRetry: c.load,
        ),
      );
    }

    final tasks = _visible(c);
    final work = [
      for (final w in allWork)
        if (_workMatches(w)) w,
      for (final w in _lingeringWork.values)
        if (_filter != _Filter.completed && !allWork.any((x) => x.id == w.id && _workMatches(x))) w,
    ];
    if (tasks.isEmpty && work.isEmpty) return _EmptyState(filter: _filter);

    // Tasks and my care work in one list: by date (Completed: newest first).
    final completedView = _filter == _Filter.completed;
    final items = <({String key, Task? task, OwnerWork? work})>[
      for (final t in tasks)
        (
          key: completedView
              ? (t.completedAt ?? '')
              : '${t.dueDate}T${t.dueTime.isEmpty ? '00:00' : t.dueTime}',
          task: t,
          work: null,
        ),
      for (final w in work)
        (
          key: completedView ? w.doneKey : '${w.date}T00:00',
          task: null,
          work: w,
        ),
    ];
    // Stable: tasks keep their own order on equal keys.
    final indexed = items.indexed.toList()
      ..sort((a, b) {
        final byKey = completedView
            ? b.$2.key.compareTo(a.$2.key)
            : a.$2.key.compareTo(b.$2.key);
        return byKey != 0 ? byKey : a.$1.compareTo(b.$1);
      });

    final caretakers = context.read<CaretakerController>();

    // Never infers the completer from `assignedTo` — `completedByName`/
    // `completedByRole` are resolved server-side from the task's actual
    // `completedBy` (or `ownerId` when null). When a name can't be resolved
    // (e.g. a deleted account), falls back to a truthful generic "Completed
    // by Owner/Caretaker" label rather than guessing a name. Deliberately
    // kept independent of assignmentLine below — completion and assignment
    // are unrelated facts about a task.
    String completionLine(Task task) {
      // A Caretaker-assigned task only ever appears on this screen while the
      // OWNER is the one who completed it (see backend isOwnerTask) — call
      // that out explicitly rather than the generic name+date line below.
      if (task.assignedTo != null && task.completedByRole == 'owner') {
        return context.t('completedByYouCaretakerTaskLabel');
      }
      // The Owner did it themselves: "Completed by you on …".
      if (task.completedByRole == 'owner') {
        return context.t('completedByYouOnDate', {
          'date': task.completedAt != null ? formatDate(task.completedAt!) : '',
        });
      }
      if (task.completedByName != null) {
        return context.t('completedByNameOnDate', {
          'name': task.completedByName!,
          'date': task.completedAt != null ? formatDate(task.completedAt!) : '',
        });
      }
      if (task.completedByRole == 'owner') {
        return context.t('completedByOwnerLabel');
      }
      if (task.completedByRole == 'caretaker') {
        return context.t('completedByCaretakerLabel');
      }
      return '';
    }

    // "Created by" and "Assigned to" are separate facts: the creator comes
    // from `createdByRole`/`createdByName` (resolved server-side from
    // `createdBy`), never from the assignee — the Owner may reassign a
    // Caretaker's own task. A Caretaker's self-created, still self-assigned
    // task reads only "Created by {name}" (the Owner never assigned it), as
    // before. Legacy tasks with no `createdBy` were Owner-created.
    String? assignmentLine(Task task) {
      final assignee = caretakers.byId(task.assignedTo);
      final parts = <String>[];
      if (task.createdByCaretaker) {
        parts.add(
          context.t('createdByLabel', {
            'name': task.createdByName ?? context.t('caretakerRoleWord'),
          }),
        );
      }
      if (assignee != null &&
          !(task.createdByCaretaker && task.createdByName == assignee.name)) {
        parts.add(context.t('assignedToLabel', {'name': assignee.name}));
      }
      return parts.isEmpty ? null : parts.join(' · ');
    }

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (i, (_, item)) in indexed.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (item.work case final w?) ...[
              KeyedSubtree(
                key: w.id == _highlightedTaskId ? _highlightedTaskKey : null,
                child: HighlightFrame(
                  markKey: JustDone.record(w.id),
                  radius: 18,
                  child: AnimatedContainer(
                  key: Key('workHighlight-${w.id}'),
                  duration: const Duration(milliseconds: 700),
                  curve: Curves.easeOut,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: w.id == _highlightedTaskId
                          ? AppColors.emerald500
                          : Colors.transparent,
                      width: 2,
                    ),
                  ),
                  padding: const EdgeInsets.all(2),
                  child: OwnerWorkCard(
                    work: w,
                    busy: w is PlanWork && _busy.contains(w.record.id),
                    onTogglePlan: () {
                      if (w is PlanWork) _togglePlan(w.record, w);
                    },
                    onEditPlan: () {
                      if (w is PlanWork) {
                        openEditVaxRecordSheet(
                          context,
                          w.record,
                          cycleAnchor: w.refDate,
                          owner: (
                            sowLabel: w.sow.tagId,
                            caretakers: context
                                .read<CaretakerController>()
                                .caretakers,
                            tasks: c,
                          ),
                        );
                      }
                    },
                    onEditHeat: () {
                      if (w is HeatWork) {
                        openHeatWorkEditSheet(
                          context,
                          work: w,
                          caretakers: context
                              .read<CaretakerController>()
                              .caretakers,
                          tasks: c,
                        );
                      }
                    },
                    onDeletePlan: () {
                      if (w is PlanWork) _deletePlan(w.record);
                    },
                    onRecordHeat: () {
                      if (w is HeatWork) _recordHeat(c, w.breeding);
                    },
                    onOpen: () => _openWork(w),
                    onRecordDone: w is PlanWork
                        ? () => _recordDone(w.record, w)
                        : null,
                  ),
                ),
                ),
              ),
              const SizedBox(height: 12),
            ] else if (item.task case final task?) ...[
              KeyedSubtree(
                key: task.id == _highlightedTaskId ? _highlightedTaskKey : null,
                child: HighlightFrame(
                  markKey: JustDone.task(task.id),
                  radius: 18,
                  child: AnimatedContainer(
                  duration: const Duration(milliseconds: 700),
                  curve: Curves.easeOut,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(18),
                    border: task.id == _highlightedTaskId
                        ? Border.all(color: AppColors.emerald500, width: 2)
                        : Border.all(color: Colors.transparent, width: 2),
                    color: task.id == _highlightedTaskId
                        ? AppColors.emerald50.withValues(alpha: 0.6)
                        : Colors.transparent,
                  ),
                  padding: const EdgeInsets.all(2),
                  child: TaskCard(
                    task: task,
                    sow: c.sowById(task.sowId),
                    assignmentSummary: assignmentLine(task),
                    completionSummary: task.completed
                        ? completionLine(task)
                        : '',
                    overdue: isTaskOverdue(task, heatTaskWindowOf(context, task)),
                    busy: _busy.contains(task.id),
                    onToggle: () => _toggle(c, task),
                    onEdit: () => openEditTaskSheet(context, task),
                    onDelete: () => _delete(c, task),
                    onDoAssessment: _needsAssessment(task)
                        ? () => _doAssessment(task)
                        : null,
                    onDoHeatCheck: _needsHeatCheck(task)
                        ? () => _doHeatCheck(task)
                        : null,
                    notNeeded: _heatNotNeeded(task),
                  ),
                ),
                ),
              ),
              const SizedBox(height: 12),
            ],
            ])),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.controller,
    this.extraActive = 0,
    this.extraCompleted = 0,
    required this.filter,
    required this.onFilter,
    required this.categoryFilter,
    required this.onCategory,
    required this.onCreate,
  });

  final TaskController controller;
  final VoidCallback onCreate;

  /// My care work items (plans / heat checks), counted with the tasks.
  final int extraActive;
  final int extraCompleted;
  final _Filter filter;
  final ValueChanged<_Filter> onFilter;
  final TaskCategory? categoryFilter;
  final ValueChanged<TaskCategory?> onCategory;

  @override
  Widget build(BuildContext context) {
    final c = controller;
    final subtitle = c.initialised
        ? context.t('tasksSubtitle', {
            'active': c.activeTasks.length + extraActive,
            'completed': c.completedTasks.length + extraCompleted,
          })
        : ' ';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 20),
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('navTasks'),
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral900,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      subtitle,
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  minimumSize: Size.zero,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 10,
                  ),
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  textStyle: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                onPressed: onCreate,
                icon: const LucideIcon(Lucide.plus, size: 16),
                label: Text(context.t('newTask')),
              ),
            ],
          ),
          const SizedBox(height: 16),
          // Status filters — one horizontal row; scrolls sideways on narrow
          // phones. The category dropdown sits full-width below it.
          SingleChildScrollView(
            key: const Key('taskStatusFilters'),
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final (i, option) in [
                  (_Filter.all, context.t('filterAll')),
                  (_Filter.dueToday, context.t('filterDueToday')),
                  (_Filter.missing, context.t('filterMissing')),
                  (_Filter.upcoming, context.t('filterUpcoming')),
                  (_Filter.completed, context.t('filterCompleted')),
                ].indexed) ...[
                  if (i > 0) const SizedBox(width: 8),
                  _FilterTab(
                    label: option.$2,
                    active: filter == option.$1,
                    onTap: () => onFilter(option.$1),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          TaskCategoryDropdown(
            value: categoryFilter,
            items: _categoryOptions()
                .map((o) => (value: o.value, label: context.t(o.labelKey)))
                .toList(),
            onChanged: onCategory,
          ),
        ],
      ),
    );
  }
}

class _FilterTab extends StatelessWidget {
  const _FilterTab({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: active ? AppColors.emerald600 : AppColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: active ? AppColors.emerald600 : AppColors.neutral200,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          height: 36,
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: active ? FontWeight.w600 : FontWeight.w500,
              color: active ? AppColors.white : AppColors.neutral600,
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.filter});

  final _Filter filter;

  @override
  Widget build(BuildContext context) {
    final (title, subtitle) = switch (filter) {
      _Filter.completed => (
        context.t('noCompletedTasks'),
        context.t('completedTasksAppearHere'),
      ),
      _Filter.missing => (
        context.t('noMissingTasks'),
        context.t('onTrackMissingTasks'),
      ),
      _Filter.dueToday => (
        context.t('noTasksDueTodayTitle'),
        context.t('noTasksDueTodayHint'),
      ),
      _Filter.upcoming => (
        context.t('noUpcomingTasksTitle'),
        context.t('noUpcomingTasksHint'),
      ),
      _Filter.all => (
        context.t('noTasksFoundTitle'),
        context.t('createTaskToStart'),
      ),
    };

    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 64, 24, 64),
      child: Column(
        children: [
          const LucideIcon(
            Lucide.circleCheck,
            size: 64,
            color: AppColors.neutral300,
          ),
          const SizedBox(height: 16),
          Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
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
          OutlinedButton(
            onPressed: onRetry,
            child: Text(context.t('tryAgain')),
          ),
        ],
      ),
    );
  }
}

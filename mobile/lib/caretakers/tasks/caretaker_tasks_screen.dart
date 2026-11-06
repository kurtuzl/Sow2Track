import 'dart:async';

import 'package:flutter/material.dart';
import '../../shared/widgets/rise_in.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_task_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../sow_condition/caretaker_health_screen.dart';
import '../widgets/not_joined_farm_view.dart';
import 'sheets/complete_task_sheet.dart';
import 'sheets/create_my_task_sheet.dart';
import 'sheets/edit_my_task_sheet.dart';
import '../../tasks/widgets/task_category_dropdown.dart';
import '../../tasks/widgets/task_stat_cards.dart';
import '../../tasks/widgets/task_due_line.dart' show heatTaskWindowOf;
import 'widgets/caretaker_task_card.dart';
import '../../pregnancy_check/heat_task_screen.dart';
import '../../core/date_utils.dart';
import '../../core/owner_work.dart';
import '../../core/vaccination_timeline.dart';
import '../../home/widgets/litter_end_sheet.dart' show openLitterEndSheet;
import '../../sow_condition/vaccination/farrowing_day_plan.dart'
    show farrowingDayPlanFrom, readVaxController, watchVaxController;
import '../../state/my_home_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../tasks/widgets/owner_work_card.dart';
import '../../shared/widgets/lucide_icons.dart';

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

/// Caretaker Tasks — Figma Make `pages/Tasks.tsx`'s caretaker branch. Real
/// data via `GET /api/tasks/mine` and its `/complete`/`reopen` actions
/// (Caretaker-only backend, rule-B visibility). No New Task / Edit / Delete —
/// those stay Owner-only. Like every Caretaker page in Figma's persistent
/// `Layout` shell, this screen carries the SAME app shell as Home
/// (`CaretakerAppBar` + `CaretakerDrawer`), not a standalone back-arrow
/// screen.
class CaretakerTasksScreen extends StatefulWidget {
  const CaretakerTasksScreen({
    super.key,
    this.initialOpenTaskId,
    this.openedFromNotification = false,
  });

  /// Set when opened from a task notification (see
  /// `caretaker_notification_center_sheet.dart`). The task's CURRENT status
  /// is resolved from the already-loaded list once available — never trusts
  /// whatever status the notification implied when it was created. Null even
  /// when [openedFromNotification] is true for `taskDeletedByOwner`, which
  /// never carries a taskId.
  final String? initialOpenTaskId;

  /// True whenever this screen was reached via ANY task notification tap —
  /// including `taskDeletedByOwner`, where [initialOpenTaskId] is null.
  /// Distinguishes "opened from a notification whose task is gone" (show a
  /// message) from "opened normally" (say nothing), which a null
  /// [initialOpenTaskId] alone can't tell apart.
  final bool openedFromNotification;

  @override
  State<CaretakerTasksScreen> createState() => _CaretakerTasksScreenState();
}

class _CaretakerTasksScreenState extends State<CaretakerTasksScreen> {
  _Filter _filter = _Filter.all;

  /// `null` == "All Categories".
  TaskCategory? _categoryFilter;
  final Set<String> _busy = {};
  bool _consumedInitialOpenTaskId = false;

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
      // A not-yet-active caretaker has no farm to load data for — this would
      // just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status ==
          CaretakerStatus.active;
      if (!isActive) return;
      final c = context.read<MyTaskController>();
      if (!c.initialised) c.load();
    });
  }

  @override
  void dispose() {
    _highlightTimer?.cancel();
    super.dispose();
  }

  void _maybeApplyInitialOpenTaskId(MyTaskController c) {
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
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          showSnack(
            context,
            context.tRead('taskNoLongerAvailable'),
            isError: true,
          );
        }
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

  Future<void> _create() async {
    final created = await openCreateMyTaskSheet(context);
    if (created == null || !mounted) return;
    showSnack(context, context.tRead('taskCreatedSuccess'));
  }

  Future<void> _delete(MyTaskController c, Task task) async {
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

  /// Completing opens the notes sheet (Figma's modal); reopening an
  /// already-completed task is a direct toggle, matching Figma's own
  /// fall-through behavior for un-completing.
  Future<void> _toggle(MyTaskController c, Task task) async {
    // Heat Check task: never ticked — Awaiting Check showing only her card,
    // with the task banner (the same flow as a Health check task); recording
    // completes it. Undo (completed) is the usual toggle; it removes that
    // check too.
    if (task.isHeatCheck && !task.completed) {
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => HeatTaskScreen.forTask(task: task, caretaker: true),
        ),
      );
      if (!mounted) return;
      await c.load(silent: true);
      _flashTask(task.id);
      return;
    }
    // Health Assessment task: the circle never ticks it. Pending → open the
    // existing Health Risk Assessment for its sow (submitting completes the
    // task). Completed → Undo, which also marks that assessment Undone
    // (server-side, one transaction; History keeps everything).
    if (task.isHealthAssessment) {
      if (!task.completed) {
        await Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => CaretakerHealthScreen(task: task)),
        );
        if (!mounted) return;
        await c.load(silent: true);
        _flashTask(task.id);
        return;
      }
      final ok = await showConfirmDialog(
        context,
        icon: Lucide.rotateCcw,
        iconColor: AppColors.amber600,
        iconBackground: AppColors.amber50,
        title: context.tRead('undoHealthTaskTitle'),
        message: context.tRead('undoHealthTaskMessage'),
        confirmLabel: context.tRead('undoTaskButton'),
        confirmColor: AppColors.amber600,
      );
      if (!ok || !mounted) return;
      setState(() => _busy.add(task.id));
      try {
        await c.reopen(task.id);
        if (mounted) {
          showSnack(context, context.tRead('healthTaskReopenedMessage'));
        }
      } catch (error) {
        if (mounted) showSnack(context, describeError(error), isError: true);
      } finally {
        if (mounted) setState(() => _busy.remove(task.id));
      }
      return;
    }

    if (task.completed) {
      // A plan's task: Undo also undoes the plan on the Health page — ask.
      final plan = task.vaccinationRecord;
      if (task.isVaccinationRecordTask && plan != null) {
        final ok = await showConfirmDialog(
          context,
          icon: Lucide.rotateCcw,
          iconColor: AppColors.amber600,
          iconBackground: AppColors.amber50,
          title: context.tRead('undoVaxTaskTitle'),
          message: context.tRead('undoVaxTaskMessage', {'name': plan.name}),
          confirmLabel: context.tRead('undoTaskButton'),
          confirmColor: AppColors.amber600,
        );
        if (!ok || !mounted) return;
      }
      setState(() => _busy.add(task.id));
      try {
        await c.reopen(task.id);
        if (mounted) showSnack(context, context.tRead('taskMarkedIncomplete'));
      } catch (error) {
        if (mounted) showSnack(context, describeError(error), isError: true);
      } finally {
        if (mounted) setState(() => _busy.remove(task.id));
      }
      return;
    }

    // Her Weaning (given to me): the weaning window, never a plain done.
    final weanPlan = task.vaccinationRecord;
    if (task.isVaccinationRecordTask &&
        weanPlan != null &&
        isWeaningPlan(type: weanPlan.type, timingKey: weanPlan.timingKey, name: weanPlan.name)) {
      return _recordMyWeaning(task);
    }

    // One tap — a note is never required ("Add a note" right after).
    setState(() => _busy.add(task.id));
    try {
      await c.complete(task.id);
      if (mounted) showTaskDone(context, c, task);
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(task.id));
    }
  }

  /// Her Weaning task: the weaning window for her litter; Undo (5 minutes)
  /// on the message. Same as her card.
  Future<void> _recordMyWeaning(Task task) async {
    final home = context.read<MyHomeController>();
    final tasks = context.read<MyTaskController>();
    final breeding = home.breedings
        .where(
          (b) =>
              b.sowId == task.sowId &&
              b.completed &&
              b.farrowingDate != null &&
              (b.weanedOn ?? '').isEmpty,
        )
        .firstOrNull;
    if (breeding == null) return;
    final tag = home.sowById(breeding.sowId)?.tagId ?? breeding.sowNumber;
    final picked = await openLitterEndSheet(context, breeding: breeding, sowTag: tag, startWeaned: true);
    if (picked == null || !mounted) return;
    final overlay = Overlay.of(context, rootOverlay: true);
    final saved = '${context.tRead('litterSavedFor', {'sow': tag})} ${context.tRead('litterHeatLine')}';
    final undone = context.tRead('weanUndone', {'sow': tag});
    final undoLabel = context.tRead('undoAction');
    setState(() => _busy.add(task.id));
    try {
      await home.recordWeaning(
        breeding.id,
        weanedOn: picked.weanedOn,
        reason: picked.reason,
        weanedCount: picked.weanedCount,
        why: picked.why,
        note: picked.note,
        backPen: picked.backPen,
      );
      await tasks.load(silent: true);
      showSnackIn(
        overlay,
        saved,
        actionLabel: undoLabel,
        long: true,
        onAction: () => home
            .undoWeaning(breeding.id)
            .then((_) => tasks.load(silent: true))
            .then((_) => showSnackIn(overlay, undone))
            .catchError((Object error) {
              showSnackIn(overlay, describeError(error), tone: SnackTone.error);
            }),
      );
    } catch (error) {
      showSnackIn(overlay, describeError(error), tone: SnackTone.error);
    } finally {
      if (mounted) setState(() => _busy.remove(task.id));
    }
  }

  /// Her pen cleaning / pen move for each sow the Owner handed the
  /// farrowing to me — mine without a task (whoever farrows her does it).
  List<PlanWork> _penWork(BuildContext context) {
    final me = context.watch<MyCaretakerController>().record?.id;
    final home = context.watch<MyHomeController?>();
    final vax = watchVaxController<MyVaccinationController>(context);
    if (me == null || home == null || vax == null) return const [];
    if (!home.initialised) {
      WidgetsBinding.instance.addPostFrameCallback((_) => home.ensureLoaded());
    }
    farrowingDayPlanFrom(vax, ''); // loads the care plans once if needed
    return ownerPlanWork(
      vax.records,
      home.sows,
      home.breedings,
      todayString(),
      caretakerId: me,
    );
  }

  List<PlanWork> _visiblePen(List<PlanWork> all) {
    if (_categoryFilter != null &&
        _categoryFilter != TaskCategory.vaccination) {
      return const [];
    }
    return [
      for (final w in all)
        if (switch (_filter) {
          _Filter.all => w.state != WorkState.completed,
          _Filter.dueToday => w.state == WorkState.dueToday,
          _Filter.missing => w.state == WorkState.overdue,
          _Filter.upcoming => w.state == WorkState.upcoming,
          _Filter.completed => w.state == WorkState.completed,
        })
          w,
    ];
  }

  Future<void> _togglePen(PlanWork w) async {
    final vax = readVaxController<MyVaccinationController>(context);
    if (vax == null) return;
    final r = w.record;
    final cleaning = isPenCleaning(
      type: r.type,
      timingKey: r.timingKey,
      name: r.name,
    );
    setState(() => _busy.add(w.id));
    try {
      if (r.completed) {
        await vax.undo(r);
      } else {
        await vax.complete(r);
      }
      if (mounted) {
        showSnack(
          context,
          context.tRead(
            r.completed
                ? (cleaning ? 'penCleanUndoneToast' : 'penUndoneToast')
                : (cleaning ? 'penCleanDoneToast' : 'penTransferMovedToast'),
          ),
        );
      }
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(w.id));
    }
  }

  List<Task> _visible(MyTaskController c) {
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
    if (_categoryFilter == null) return byStatus;
    return [
      for (final t in byStatus)
        if (workKindOf(t.category) == _categoryFilter) t,
    ];
  }

  @override
  Widget build(BuildContext context) {
    final record = context.watch<MyCaretakerController>().record;
    final isActive = record?.status == CaretakerStatus.active;

    if (!isActive) {
      return Scaffold(
        backgroundColor: AppColors.neutral50,
        appBar: const CaretakerAppBar(),
        drawer: const CaretakerDrawer(current: CaretakerDestination.tasks),
        body: NotJoinedFarmView(caretakerId: record?.id),
      );
    }

    final c = context.watch<MyTaskController>();
    _maybeApplyInitialOpenTaskId(c);
    final pen = _penWork(context);
    int penCount(WorkState s) => pen.where((w) => w.state == s).length;

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.tasks),
      body: RefreshIndicator(
        onRefresh: () => c.load(silent: true),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.zero,
          children: [
            _Header(
              controller: c,
              filter: _filter,
              onFilter: (f) => setState(() => _filter = f),
              categoryFilter: _categoryFilter,
              onCategory: (v) => setState(() => _categoryFilter = v),
              // Issue 11D — only an ACTIVE caretaker may create their own
              // tasks; reaching here already guarantees that (see the
              // `isActive` guard above), so this is unconditional now.
              onCreate: _create,
            ),
            TaskStatCards(
              dueToday:
                  c.activeTasks.where((t) => isTaskDueToday(t, heatTaskWindowOf(context, t))).length +
                  penCount(WorkState.dueToday),
              overdue: c.activeTasks.where((t) => isTaskOverdue(t, heatTaskWindowOf(context, t))).length + penCount(WorkState.overdue),
              upcoming:
                  c.activeTasks.where((t) => isTaskUpcoming(t, heatTaskWindowOf(context, t))).length +
                  penCount(WorkState.upcoming),
              completed:
                  c.completedTasks.length + penCount(WorkState.completed),
              selected: _statFor(_filter),
              // Tapping the active card returns to All (Figma).
              onTap: (stat) {
                final f = _filterFor(stat);
                setState(() => _filter = _filter == f ? _Filter.all : f);
              },
            ),
            // Switching tabs: the new list rises in (core/motion.dart).
            RiseIn(key: ValueKey(_filter), child: _body(c, pen)),
          ],
        ),
      ),
    );
  }

  Widget _body(MyTaskController c, List<PlanWork> pen) {
    if (!c.initialised && c.status == MyTaskLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == MyTaskLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? context.t('couldNotLoadTasks'),
          onRetry: c.load,
        ),
      );
    }

    final tasks = _visible(c);
    final penWork = _visiblePen(pen);
    if (tasks.isEmpty && penWork.isEmpty) return _EmptyState(filter: _filter);

    final ownerName = context.watch<MyCaretakerController>().record?.ownerName;
    final currentUid = context.watch<AuthController>().user?.uid;

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Her pen cleaning / pen move — I farrow her, so it's mine.
          for (final (i, w) in penWork.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            OwnerWorkCard(
              key: Key('caretakerPenWork-${w.record.id}'),
              work: w,
              busy: _busy.contains(w.id),
              onTogglePlan: () => _togglePen(w),
              onEditPlan: () {},
              onDeletePlan: () {},
              onRecordHeat: () {},
            ),
            const SizedBox(height: 12),
            ])),
          for (final (i, task) in tasks.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            KeyedSubtree(
              key: task.id == _highlightedTaskId ? _highlightedTaskKey : null,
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
                child: CaretakerTaskCard(
                  task: task,
                  sow: c.sowById(task.sowId),
                  currentUid: currentUid,
                  ownerName: ownerName,
                  overdue: isTaskOverdue(task, heatTaskWindowOf(context, task)),
                  busy: _busy.contains(task.id),
                  // Only the actual completer may reopen a completed task — if
                  // the Owner completed this one, this Caretaker cannot undo it
                  // (backend-enforced; this is UI parity with that rule). A
                  // not-yet-completed task is always toggleable (completing it).
                  onToggle:
                      !task.completed || task.completedByRole == 'caretaker'
                      ? () => _toggle(c, task)
                      : null,
                  // Edit/Delete are offered ONLY for a task this Caretaker
                  // created themselves — never one merely assigned to them by
                  // the Owner, matching the backend's own `isTaskOwnedByCreator`
                  // check on `PATCH/DELETE /api/tasks/mine/:id`.
                  onEdit: task.createdBy != null && task.createdBy == currentUid
                      ? () => openEditMyTaskSheet(context, task)
                      : null,
                  onDelete:
                      task.createdBy != null && task.createdBy == currentUid
                      ? () => _delete(c, task)
                      : null,
                ),
              ),
            ),
            const SizedBox(height: 12),
            ])),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.controller,
    required this.filter,
    required this.onFilter,
    required this.categoryFilter,
    required this.onCategory,
    required this.onCreate,
  });

  final MyTaskController controller;
  final _Filter filter;
  final ValueChanged<_Filter> onFilter;
  final TaskCategory? categoryFilter;
  final ValueChanged<TaskCategory?> onCategory;

  /// Null hides the "New Task" button entirely (Issue 11D — a pending or
  /// declined caretaker must not see any create-task action, not just have
  /// it disabled).
  final VoidCallback? onCreate;

  @override
  Widget build(BuildContext context) {
    final c = controller;
    final subtitle = c.initialised
        ? context.t('tasksSubtitleCaretaker', {
            'active': c.activeTasks.length,
            'completed': c.completedTasks.length,
          })
        : ' ';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 48, 24, 24),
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
              if (onCreate != null) ...[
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
        context.t('caretakerNoTasksDesc'),
      ),
    };

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 48),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
      ),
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

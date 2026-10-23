import 'dart:async';

import 'package:flutter/material.dart';
import '../core/motion.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/task_sow_eligibility.dart';
import '../i18n/t.dart';
import '../models/caretaker.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/auth_controller.dart';
import '../state/breeding_controller.dart';
import '../state/caretaker_controller.dart';
import '../state/sow_controller.dart';
import '../state/task_controller.dart';
import '../tasks/sheets/edit_task_sheet.dart';
import 'sheets/assign_existing_task_sheet.dart';
import 'sheets/create_task_for_caretaker_sheet.dart';

import 'package:go_router/go_router.dart';

import '../models/notification.dart';
import 'widgets/caretaker_farrowings.dart';
import '../shared/widgets/lucide_icons.dart';
import '../core/owner_work.dart';
import '../core/vaccination_timeline.dart';
import '../models/breeding.dart';
import '../pregnancy_check/heat_task_screen.dart';
import '../state/vaccination_controller.dart';
import '../tasks/widgets/task_card_parts.dart';
import 'widgets/caretaker_summary.dart';
import '../tasks/widgets/task_stat_cards.dart';
import '../shared/widgets/highlight_frame.dart';

/// Figma `Caretaker.tsx`'s "Caretaker Details" — pushed (not a modal, per
/// Figma Mobile's own full-screen detail view): profile summary, a 3-stat
/// grid, Assigned Sows, Active Tasks (mark done / edit / delete inline), and
/// Task History. Built entirely from the `SowController`/`TaskController`
/// data already loaded elsewhere — reading live via Provider so any mutation
/// (from here or from the list screen) is reflected immediately.
class CaretakerDetailScreen extends StatefulWidget {
  const CaretakerDetailScreen({
    super.key,
    required this.caretakerId,
    this.focusTaskId,
    this.initialView,
  });

  final String caretakerId;

  /// Set when opened from a task notification: that task (active or in
  /// Task History) is scrolled into view and briefly highlighted, the same
  /// way the Tasks screen does it; a task that's gone gets the usual message.
  final String? focusTaskId;

  /// Opened from a card's stat (or its "N overdue" pill): that list.
  final TaskStat? initialView;

  @override
  State<CaretakerDetailScreen> createState() => _CaretakerDetailScreenState();
}

class _CaretakerDetailScreenState extends State<CaretakerDetailScreen> {
  String? _highlightedTaskId;
  final GlobalKey _highlightedTaskKey = GlobalKey();
  Timer? _highlightTimer;
  bool _focusApplied = false;

  /// To do | Completed, the To do filter, and the whole history shown.
  bool _showDone = false;
  _TodoFilter _filter = _TodoFilter.all;
  bool _allHistory = false;

  @override
  void initState() {
    super.initState();
    switch (widget.initialView) {
      case TaskStat.completed:
        _showDone = true;
      case TaskStat.overdue:
        _filter = _TodoFilter.overdue;
      case TaskStat.dueToday:
        _filter = _TodoFilter.dueToday;
      case TaskStat.upcoming:
        _filter = _TodoFilter.upcoming;
      case null:
        break;
    }
  }

  @override
  void dispose() {
    _highlightTimer?.cancel();
    super.dispose();
  }

  void _maybeApplyFocus(TaskController tasks, List<Task> caretakerTasks) {
    final id = widget.focusTaskId;
    if (id == null || _focusApplied || !tasks.caretakerManagementInitialised) {
      return;
    }
    _focusApplied = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (!caretakerTasks.any((t) => t.id == id)) {
        showSnack(
          context,
          context.tRead('taskNoLongerAvailable'),
          isError: true,
        );
        return;
      }
      // A finished task lives on the Completed tab — show it there.
      final done = caretakerTasks.where((t) => t.id == id && t.completed).isNotEmpty;
      setState(() {
        _highlightedTaskId = id;
        if (done) {
          _showDone = true;
          _allHistory = true;
        } else {
          _filter = _TodoFilter.all;
        }
      });
      // A second frame — the key attaches once the highlight has rebuilt.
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

  /// Same highlight treatment as the Tasks screen's notification focus.
  Widget _focusable(Task task, Widget child) {
    final highlighted = task.id == _highlightedTaskId;
    return KeyedSubtree(
      key: highlighted ? _highlightedTaskKey : null,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 700),
        curve: Curves.easeOut,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: highlighted ? AppColors.emerald500 : Colors.transparent,
            width: 2,
          ),
          color: highlighted
              ? AppColors.emerald50.withValues(alpha: 0.6)
              : Colors.transparent,
        ),
        padding: const EdgeInsets.all(2),
        // Also "what you just did" (given, added, changed) — see JustDone.
        child: HighlightFrame(markKey: JustDone.task(task.id), radius: 18, child: child),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final caretakerId = widget.caretakerId;
    final caretaker = context.watch<CaretakerController>().byId(caretakerId);
    if (caretaker == null) {
      // The caretaker was removed (e.g. leave request approved from here) —
      // pop back to the list rather than show a stale/empty screen.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (Navigator.of(context).canPop()) Navigator.of(context).pop();
      });
      return const Scaffold(body: SizedBox.shrink());
    }

    final sows = context.watch<SowController>().sows;
    // Breedings: whether a Health Assessment task's sow can still be assessed.
    final breedingC = context.watch<BreedingController?>();
    if (breedingC != null && !breedingC.initialised && !breedingC.loading) {
      WidgetsBinding.instance.addPostFrameCallback((_) => breedingC.load());
    }
    final breedings = breedingC != null && breedingC.initialised ? breedingC.breedings : null;
    final plans = context.watch<VaccinationController?>();
    if (plans != null && !plans.initialised) {
      WidgetsBinding.instance.addPostFrameCallback((_) => plans.ensureLoaded());
    }
    final taskController = context.watch<TaskController>();
    final today = todayString();
    final tasks = [
      for (final t in taskController.caretakerManagementTasks)
        if (t.assignedTo == caretaker.id) t,
    ];
    // Their pen cleaning / pen move — counted with their tasks, as on Web.
    final pen = caretakerPenWork(
      records: plans?.records ?? const [],
      sows: sows,
      breedings: breedings ?? const [],
      caretakerId: caretaker.id,
      today: today,
    );
    final counts = CaretakerCounts(tasks: tasks, pen: pen, today: today);
    // The farrowings you gave them (no sow assignment any more).
    final farrowings = farrowingsOf(breedings ?? const [], caretaker.id);
    _maybeApplyFocus(taskController, tasks);

    // To do: their open tasks and pen jobs, soonest first.
    final todo = <_Item>[
      for (final t in tasks)
        if (!t.completed) _Item(date: t.dueDate, task: t),
      for (final w in pen)
        if (penIsOpen(w)) _Item(date: w.date, pen: w),
    ]..sort((a, b) => a.date.compareTo(b.date));
    _TodoFilter stateOf(_Item it) => it.date.compareTo(today) < 0
        ? _TodoFilter.overdue
        : it.date == today
            ? _TodoFilter.dueToday
            : _TodoFilter.upcoming;
    final shownTodo = _filter == _TodoFilter.all ? todo : [for (final it in todo) if (stateOf(it) == _filter) it];
    // Completed: newest first; the newest few, then "Show N older".
    final done = <_Item>[
      for (final t in tasks)
        if (t.completed) _Item(date: t.completedAt ?? '', task: t),
      for (final w in pen)
        if (w.state == WorkState.completed) _Item(date: w.doneKey, pen: w),
    ]..sort((a, b) => b.date.compareTo(a.date));
    final shownDone = _allHistory ? done : done.take(_historyShown).toList();

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: Column(
        children: [
          _Header(
            caretaker: caretaker,
            counts: counts,
            onRemove: () => _remove(context, caretaker, openTasks: tasks.where((t) => !t.completed).length, farrowings: farrowings.length),
          ),
          Expanded(
            child: RefreshIndicator(
              // Pull down: their tasks, farrowings and care, fresh.
              onRefresh: () => Future.wait([
                context.read<CaretakerController>().load(silent: true),
                taskController.loadCaretakerManagement(silent: true),
                if (breedingC != null) breedingC.load(silent: true),
                if (plans != null) plans.load(silent: true),
              ]),
              child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                // Their workload — the Tasks screen's cards, as on their card.
                // Each opens its list below (tap again: all); the shown one
                // has a ring.
                TaskStatCards(
                  padding: EdgeInsets.zero,
                  dueToday: todo.where((it) => stateOf(it) == _TodoFilter.dueToday).length,
                  overdue: todo.where((it) => stateOf(it) == _TodoFilter.overdue).length,
                  upcoming: todo.where((it) => stateOf(it) == _TodoFilter.upcoming).length,
                  completed: done.length,
                  selected: _showDone
                      ? TaskStat.completed
                      : switch (_filter) {
                          _TodoFilter.dueToday => TaskStat.dueToday,
                          _TodoFilter.overdue => TaskStat.overdue,
                          _TodoFilter.upcoming => TaskStat.upcoming,
                          _TodoFilter.all => null,
                        },
                  onTap: (s) => setState(() {
                    if (s == TaskStat.completed) {
                      _showDone = !_showDone;
                      _filter = _TodoFilter.all;
                      return;
                    }
                    final f = switch (s) {
                      TaskStat.dueToday => _TodoFilter.dueToday,
                      TaskStat.overdue => _TodoFilter.overdue,
                      _ => _TodoFilter.upcoming,
                    };
                    _filter = !_showDone && _filter == f ? _TodoFilter.all : f;
                    _showDone = false;
                  }),
                ),
                const SizedBox(height: 22),
                // What they can do — read-only (no switches): caretakers
                // record, you plan and decide. Same as Web.
                _CanDoSection(caretaker: caretaker),
                const SizedBox(height: 22),
                // Their work: To do | Completed.
                _WorkTabs(
                  showDone: _showDone,
                  openCount: todo.length,
                  doneCount: done.length,
                  onChanged: (v) => setState(() => _showDone = v),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        key: const Key('detailsGiveTask'),
                        onPressed: () => openAssignExistingTaskSheet(context, caretaker),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.neutral700,
                          backgroundColor: AppColors.white,
                          side: const BorderSide(color: AppColors.neutral200),
                          minimumSize: const Size(0, 40),
                          textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                        icon: const LucideIcon(Lucide.hand, size: 16, color: AppColors.emerald600),
                        label: Text(context.t('assignTaskButton')),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: FilledButton.icon(
                        key: const Key('detailsNewTask'),
                        onPressed: () => openCreateTaskForCaretakerSheet(context, caretaker),
                        style: FilledButton.styleFrom(
                          backgroundColor: AppColors.emerald600,
                          minimumSize: const Size(0, 40),
                          textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                        icon: const LucideIcon(Lucide.plus, size: 16, color: AppColors.white),
                        label: Text(context.t('newTaskButton')),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (!_showDone) ...[
                  if (todo.isNotEmpty) ...[
                    // All / Due today / Overdue / Upcoming — like the Tasks page.
                    SingleChildScrollView(
                      key: const Key('detailsTodoFilters'),
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          for (final (f, labelKey) in [
                            (_TodoFilter.all, 'filterAllTasks'),
                            (_TodoFilter.dueToday, 'filterDueToday'),
                            (_TodoFilter.overdue, 'taskStatOverdue'),
                            (_TodoFilter.upcoming, 'filterUpcoming'),
                          ]) ...[
                            _FilterChip(
                              key: Key('todoFilter-${f.name}'),
                              label: context.t(labelKey),
                              count: f == _TodoFilter.all ? todo.length : todo.where((it) => stateOf(it) == f).length,
                              active: _filter == f,
                              onTap: () => setState(() => _filter = f),
                            ),
                            const SizedBox(width: 6),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  if (shownTodo.isEmpty)
                    _EmptyBox(text: context.t('noActiveTasks'))
                  else
                    for (final it in shownTodo) ...[
                      if (it.task != null)
                        _focusable(
                          it.task!,
                          _OpenTaskCard(
                            task: it.task!,
                            sow: sows.where((s) => s.id == it.task!.sowId).firstOrNull,
                            today: today,
                            notYet: _notYetOf(context, it.task!, breedings, today),
                            needsAssessment: taskNeedsAssessment(it.task!, breedings, today),
                            needsHeatCheck: taskNeedsHeatCheck(it.task!, breedings),
                            onDo: () => _doTask(context, it.task!, breedings, today),
                            onOpenInCare: () => context.push(
                              '/sow-condition',
                              extra: HealthVaccinationLaunch(
                                sowId: it.task!.sowId!,
                                highlightRecordId: it.task!.vaccinationRecordId,
                              ),
                            ),
                            onEdit: () => openEditTaskSheet(context, it.task!),
                            onDelete: () => _deleteTask(context, it.task!.id),
                          ),
                        )
                      else
                        _PenCard(work: it.pen!, today: today, onToggle: () => _togglePen(context, it.pen!)),
                      const SizedBox(height: 8),
                    ],
                ] else ...[
                  if (done.isEmpty)
                    _EmptyBox(text: context.t('noCompletedTasks'))
                  else ...[
                    for (final it in shownDone) ...[
                      if (it.task != null)
                        _focusable(
                          it.task!,
                          _DoneTaskCard(
                            task: it.task!,
                            sow: sows.where((s) => s.id == it.task!.sowId).firstOrNull,
                            onReopen: () => _toggleDone(context, it.task!),
                            onDelete: () => _deleteTask(context, it.task!.id),
                          ),
                        )
                      else
                        _PenCard(work: it.pen!, today: today, onToggle: () => _togglePen(context, it.pen!)),
                      const SizedBox(height: 8),
                    ],
                    if (done.length > _historyShown)
                      TextButton(
                        key: const Key('detailsHistoryToggle'),
                        onPressed: () => setState(() => _allHistory = !_allHistory),
                        style: TextButton.styleFrom(foregroundColor: AppColors.emerald700),
                        child: Text(
                          _allHistory
                              ? context.t('showLess')
                              : context.t('ctShowOlder', {'n': done.length - _historyShown}),
                        ),
                      ),
                  ],
                ],
              ],
            ),
            ),
          ),
        ],
      ),
    );
  }

  /// How many finished items show before "Show N older".
  static const _historyShown = 5;

  /// Not yet: the line that says from when it can be done — or null.
  String? _notYetOf(BuildContext context, Task task, List<Breeding>? breedings, String today) {
    if (task.isHeatCheck && task.sowId != null) {
      return task.dueDate.compareTo(today) > 0
          ? context.t('heatCalRecordFrom', {'date': context.fmtDate(task.dueDate)})
          : null;
    }
    final plan = task.vaccinationRecord;
    if (plan == null) return null;
    // Her cycle's farrowing day (actual once she farrowed, else expected).
    final hers = [
      for (final b in breedings ?? const <Breeding>[])
        if (b.sowId == task.sowId) b,
    ]..sort((a, b) => b.breedingDate.compareTo(a.breedingDate));
    final latest = hers.firstOrNull;
    final ref = latest == null
        ? null
        : latest.completed && latest.farrowingDate != null
            ? latest.farrowingDate
            : latest.expectedFarrowingDate;
    final from = completableFromOf(
      type: plan.type,
      timingKey: plan.timingKey,
      scheduledDate: plan.scheduledDate,
      refDate: ref,
      name: plan.name,
    );
    return from != null && from.compareTo(today) > 0
        ? context.t('vaxCompletableFromLabel', {'date': context.fmtDate(from)})
        : null;
  }

  /// Mark done — or, for a Health Assessment task, her assessment; for a
  /// Heat Check task, her heat check. Both open over this screen, so ← comes
  /// back here (to the caretaker).
  Future<void> _doTask(BuildContext context, Task task, List<Breeding>? breedings, String today) async {
    if (taskNeedsAssessment(task, breedings, today) && task.sowId != null) {
      await context.push('/sow-condition', extra: HealthTaskLaunch(sowId: task.sowId!, taskId: task.id));
      return;
    }
    if (taskNeedsHeatCheck(task, breedings) && task.sowId != null) {
      final tasks = context.read<TaskController>();
      await Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => HeatTaskScreen.forTask(task: task, caretaker: false)),
      );
      await tasks.loadCaretakerManagement(silent: true);
      return;
    }
    await _toggleDone(context, task);
  }

  /// Mark a pen cleaning / pen move done — or undo it.
  Future<void> _togglePen(BuildContext context, PlanWork work) async {
    final plans = context.read<VaccinationController?>();
    if (plans == null) return;
    try {
      if (work.record.completed) {
        await plans.undo(work.record);
      } else {
        await plans.complete(work.record);
      }
      if (!context.mounted) return;
      showSnack(context, context.tRead(work.record.completed ? 'recordUndone' : 'recordMarkedDone'));
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// Remove — what happens, then type their name to confirm (same as Web).
  Future<void> _remove(BuildContext context, Caretaker caretaker, {required int openTasks, required int farrowings}) async {
    final confirmed = await showDialog<bool>(
      context: context,
      animationStyle: dialogAnimation,
      barrierColor: Colors.black.withValues(alpha: 0.6),
      builder: (_) => _RemoveDialog(caretaker: caretaker, openTasks: openTasks, farrowings: farrowings),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await context.read<CaretakerController>().remove(caretaker.id);
      if (!context.mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('caretakerRemovedMessage'));
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _toggleDone(BuildContext context, Task task) async {
    try {
      final updated = await context.read<TaskController>().toggleCompletion(
        task,
      );
      if (!context.mounted) return;
      showSnack(
        context,
        // Same confirmation copy as the Calendar's own Mark Done / Undo.
        context.tRead(
          updated.completed ? 'taskMarkedDone' : 'taskMarkedIncomplete',
        ),
      );
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _deleteTask(BuildContext context, String id) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteTaskTitle'),
      message: context.tRead('deleteTaskWarning'),
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !context.mounted) return;
    try {
      await context.read<TaskController>().deleteTask(id);
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }
}


class _CanDoSection extends StatelessWidget {
  const _CanDoSection({required this.caretaker});

  final Caretaker caretaker;

  static const _keys = [
    'ctCanDoTasks',
    'ctCanMarkCare',
    'ctCanCheckHealth',
    'ctCanRecordHeat',
    'ctCanFarrow',
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      key: const Key('caretakerCanDo'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          context.t('ctCanTitle', {'name': caretaker.name}),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w700,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.neutral100),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final key in _keys)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(top: 1),
                        child: LucideIcon(Lucide.circleCheck, size: 16, color: AppColors.emerald600),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          context.t(key),
                          style: const TextStyle(fontSize: 13, color: AppColors.neutral800),
                        ),
                      ),
                    ],
                  ),
                ),
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Divider(height: 1, color: AppColors.neutral100),
              ),
              Text(
                context.t('ctOnlyOwner'),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ],
          ),
        ),
      ],
    );
  }
}


enum _TodoFilter { all, dueToday, overdue, upcoming }

/// One row of To do / Completed: a task, or a pen job.
class _Item {
  const _Item({required this.date, this.task, this.pen});

  final String date;
  final Task? task;
  final PlanWork? pen;
}

/// Who this is, always in view: ←, avatar, name + status pill, email ·
/// joined, and Remove — on the soft green band (same as Web).
class _Header extends StatelessWidget {
  const _Header({required this.caretaker, required this.counts, required this.onRemove});

  final Caretaker caretaker;
  final CaretakerCounts counts;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(colors: [Color(0xCCECFDF5), Color(0x4DECFDF5), AppColors.white]),
        border: Border(bottom: BorderSide(color: Color(0x99D1FAE5))),
      ),
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(4, 8, 12, 12),
          child: Row(
            children: [
              IconButton(
                key: const Key('caretakerDetailsBack'),
                onPressed: () => Navigator.of(context).maybePop(),
                icon: const LucideIcon(Lucide.arrowLeft, size: 20, color: AppColors.neutral600),
                tooltip: context.t('back'),
              ),
              CaretakerAvatar(name: caretaker.name, size: 44),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      caretaker.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      [
                        caretaker.loginEmail ?? caretaker.email,
                        if (caretaker.joinedAt != null)
                          context.t('joinedLabel', {
                            'date': DateFormat('MMM d, yyyy').format(caretaker.joinedAt!.toLocal()),
                          }),
                      ].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                    ),
                    if (caretaker.phone != null) ...[
                      const SizedBox(height: 2),
                      Row(
                        key: const Key('detailsPhone'),
                        children: [
                          const LucideIcon(Lucide.phone, size: 12, color: AppColors.emerald700),
                          const SizedBox(width: 4),
                          Flexible(
                            child: SelectableText(
                              caretaker.phone!,
                              maxLines: 1,
                              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.emerald700),
                            ),
                          ),
                        ],
                      ),
                    ],
                    // Verified: "Forgot password" reaches them.
                    if (caretaker.emailVerified != null) ...[
                      const SizedBox(height: 3),
                      Container(
                        key: const Key('detailsEmailVerified'),
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                        decoration: BoxDecoration(
                          color: caretaker.emailVerified! ? AppColors.emerald50 : AppColors.amber50,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          context.t(caretaker.emailVerified! ? 'ctEmailVerified' : 'ctEmailNotVerified'),
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: caretaker.emailVerified! ? AppColors.emerald700 : AppColors.amber800,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              // Forgot password: the same reset email they'd get themselves.
              if (caretaker.loginEmail != null)
                IconButton(
                  key: const Key('detailsSendReset'),
                  onPressed: () => _sendResetLink(context, caretaker.loginEmail!),
                  tooltip: context.t('ctSendResetLink'),
                  icon: const LucideIcon(Lucide.keyRound, size: 20, color: AppColors.emerald700),
                ),
              const SizedBox(width: 4),
              OutlinedButton.icon(
                key: const Key('detailsRemove'),
                onPressed: onRemove,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.red600,
                  backgroundColor: AppColors.white,
                  side: const BorderSide(color: AppColors.red200),
                  minimumSize: const Size(0, 36),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
                icon: const LucideIcon(Lucide.userMinus, size: 16, color: AppColors.red600),
                label: Text(context.t('removeButton')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// To do (n) | Completed (n) — the same switch as Web.
class _WorkTabs extends StatelessWidget {
  const _WorkTabs({required this.showDone, required this.openCount, required this.doneCount, required this.onChanged});

  final bool showDone;
  final int openCount;
  final int doneCount;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget tab(bool done, String label, int count) {
      final on = showDone == done;
      return Expanded(
        child: GestureDetector(
          key: Key(done ? 'detailsTab-history' : 'detailsTab-open'),
          behavior: HitTestBehavior.opaque,
          onTap: () => onChanged(done),
          child: Container(
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(vertical: 8),
            decoration: BoxDecoration(
              color: on ? AppColors.white : Colors.transparent,
              borderRadius: BorderRadius.circular(8),
              boxShadow: on ? const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))] : null,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: on ? AppColors.neutral900 : AppColors.neutral500,
                  ),
                ),
                const SizedBox(width: 6),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                  decoration: BoxDecoration(
                    color: on ? AppColors.emerald50 : AppColors.neutral200,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    '$count',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: on ? AppColors.emerald700 : AppColors.neutral500,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(10)),
      child: Row(
        children: [
          tab(false, context.t('ctTabToDo'), openCount),
          tab(true, context.t('taskStatCompleted'), doneCount),
        ],
      ),
    );
  }
}

/// One To do filter chip (green when picked), with its count.
class _FilterChip extends StatelessWidget {
  const _FilterChip({super.key, required this.label, required this.count, required this.active, required this.onTap});

  final String label;
  final int count;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: active ? AppColors.emerald600 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: active ? AppColors.emerald600 : AppColors.neutral200),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: active ? FontWeight.w600 : FontWeight.w500,
                color: active ? AppColors.white : AppColors.neutral600,
              ),
            ),
            const SizedBox(width: 6),
            Text(
              '$count',
              style: TextStyle(fontSize: 12, color: active ? AppColors.emerald100 : AppColors.neutral400),
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyBox extends StatelessWidget {
  const _EmptyBox({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      alignment: Alignment.center,
      child: Text(text, style: const TextStyle(fontSize: 13, color: AppColors.neutral400)),
    );
  }
}

/// A small icon button on a task card (edit / delete).
class _IconBtn extends StatelessWidget {
  const _IconBtn({super.key, required this.icon, required this.color, required this.tooltip, required this.onTap});

  final LucideGlyph icon;
  final Color color;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Padding(padding: const EdgeInsets.all(6), child: LucideIcon(icon, size: 15, color: color)),
      ),
    );
  }
}

/// One open task — the Tasks page's pieces: title + status pill, edit /
/// delete, kind + sow, "can be done from …", date · time, then one clear
/// action (Mark done / Do Assessment / Do Heat Check) and "Open in Care".
class _OpenTaskCard extends StatelessWidget {
  const _OpenTaskCard({
    required this.task,
    required this.sow,
    required this.today,
    required this.notYet,
    required this.needsAssessment,
    required this.needsHeatCheck,
    required this.onDo,
    required this.onOpenInCare,
    required this.onEdit,
    required this.onDelete,
  });

  final Task task;
  final Sow? sow;
  final String today;
  final String? notYet;
  final bool needsAssessment;
  final bool needsHeatCheck;
  final VoidCallback onDo;
  final VoidCallback onOpenInCare;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final late = task.dueDate.compareTo(today) < 0;
    final status = late
        ? CardStatus.overdue
        : task.dueDate == today
            ? CardStatus.dueToday
            : CardStatus.upcoming;
    final locked = notYet != null;
    final dateColor = late ? AppColors.red600 : AppColors.neutral500;
    return Container(
      key: Key('openTask-${task.id}'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: late ? AppColors.red200 : AppColors.neutral200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: locked ? null : onDo,
            customBorder: const CircleBorder(),
            child: Padding(
              padding: const EdgeInsets.only(top: 1),
              child: LucideIcon(
                Lucide.circle,
                size: 20,
                color: locked ? AppColors.neutral200 : AppColors.neutral300,
              ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        task.title,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral900),
                      ),
                    ),
                    StatusPill(status: status),
                    _IconBtn(
                      key: Key('taskEdit-${task.id}'),
                      icon: Lucide.squarePen,
                      color: AppColors.neutral500,
                      tooltip: context.t('editButton'),
                      onTap: onEdit,
                    ),
                    _IconBtn(
                      key: Key('taskDelete-${task.id}'),
                      icon: Lucide.trash2,
                      color: AppColors.red500,
                      tooltip: context.t('delete'),
                      onTap: onDelete,
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    KindChip(category: task.category),
                    if (sow != null) SowTag(label: sow!.tagId),
                  ],
                ),
                if (notYet != null) ...[
                  const SizedBox(height: 6),
                  Row(
                    key: Key('notYet-${task.id}'),
                    children: [
                      const LucideIcon(Lucide.lock, size: 12, color: AppColors.neutral400),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(notYet!, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 8),
                Row(
                  children: [
                    LucideIcon(Lucide.calendarDays, size: 14, color: dateColor),
                    const SizedBox(width: 4),
                    Text(context.fmtDate(task.dueDate), style: TextStyle(fontSize: 12, color: dateColor)),
                    if (task.dueTime.isNotEmpty) ...[
                      Text('  ·  ', style: TextStyle(fontSize: 12, color: dateColor)),
                      LucideIcon(Lucide.clock, size: 14, color: dateColor),
                      const SizedBox(width: 4),
                      Text(formatTimeString12h(task.dueTime), style: TextStyle(fontSize: 12, color: dateColor)),
                    ],
                  ],
                ),
                CardFooter(
                  action: FooterButton(
                    key: Key('taskDo-${task.id}'),
                    icon: needsAssessment
                        ? Lucide.stethoscope
                        : needsHeatCheck
                            ? Lucide.clipboardCheck
                            : Lucide.circleCheck,
                    label: context.t(
                      needsAssessment
                          ? 'doAssessmentButton'
                          : needsHeatCheck
                              ? 'doHeatCheckButton'
                              : 'markDone',
                    ),
                    onPressed: locked && !needsAssessment ? null : onDo,
                  ),
                  link: !needsAssessment && !needsHeatCheck && task.isVaccinationRecordTask && task.sowId != null
                      ? FooterLink(label: context.t('openInVaxCare'), onTap: onOpenInCare)
                      : null,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// One finished task — the To do card, faded: Completed pill, kind and sow,
/// who did it (on a soft background) with the day and time; Undo (tasks you
/// finished) and Delete.
class _DoneTaskCard extends StatelessWidget {
  const _DoneTaskCard({required this.task, required this.sow, required this.onReopen, required this.onDelete});

  final Task task;
  final Sow? sow;
  final VoidCallback onReopen;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    // completedByRole is resolved by the server from who actually ticked it.
    final byOwner = task.completedByRole == 'owner';
    final who = byOwner
        ? context.t('ctCompletedByYou', {'you': context.t('ctYouWord')})
        : task.completedByName != null
            ? context.t('completedByNameLabel', {'name': task.completedByName!})
            : context.t('completedByCaretakerLabel');
    final at = task.completedAt == null
        ? null
        : DateFormat('MMM d, h:mm a').format(DateTime.parse(task.completedAt!).toLocal());
    return Container(
      key: Key('doneTask-${task.id}'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: LucideIcon(Lucide.circleCheck, size: 20, color: AppColors.emerald500),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        task.title,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral500),
                      ),
                    ),
                    const StatusPill(status: CardStatus.completed),
                  ],
                ),
                const SizedBox(height: 6),
                Opacity(
                  opacity: 0.75,
                  child: Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    children: [
                      KindChip(category: task.category),
                      if (sow != null) SowTag(label: sow!.tagId),
                    ],
                  ),
                ),
                // Their note on it ("Task done · Add a note").
                if ((task.completionNotes ?? '').trim().isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Container(
                    key: Key('doneNote-${task.id}'),
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AppColors.emerald100),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Padding(
                          padding: EdgeInsets.only(top: 2),
                          child: LucideIcon(Lucide.stickyNote, size: 14, color: AppColors.emerald600),
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            task.completionNotes!.trim(),
                            style: const TextStyle(fontSize: 13, color: AppColors.neutral700),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                const SizedBox(height: 8),
                Row(
                  children: [
                    Flexible(
                      child: Container(
                        key: Key('doneBy-${task.id}'),
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: byOwner ? AppColors.emerald50 : AppColors.blue50,
                          borderRadius: BorderRadius.circular(6),
                          border: Border.all(color: byOwner ? AppColors.emerald200 : AppColors.blue200),
                        ),
                        child: Text(
                          who,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: byOwner ? AppColors.emerald700 : AppColors.blue700,
                          ),
                        ),
                      ),
                    ),
                    if (at != null) ...[
                      const SizedBox(width: 6),
                      const LucideIcon(Lucide.clock, size: 12, color: AppColors.neutral400),
                      const SizedBox(width: 3),
                      Text(at, style: const TextStyle(fontSize: 12, color: AppColors.neutral400)),
                    ],
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    if (byOwner) ...[
                      _SmallTextButton(
                        key: Key('historyUndo-${task.id}'),
                        icon: Lucide.rotateCcw,
                        label: context.t('reopenTaskButton'),
                        color: AppColors.blue700,
                        border: AppColors.blue200,
                        background: AppColors.blue50,
                        onTap: onReopen,
                      ),
                      const SizedBox(width: 6),
                    ],
                    _SmallTextButton(
                      key: Key('historyDelete-${task.id}'),
                      icon: Lucide.trash2,
                      label: context.t('delete'),
                      color: AppColors.red600,
                      border: AppColors.red200,
                      background: AppColors.white,
                      onTap: onDelete,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Undo (blue) / Delete (red) — small, with a word, like Web.
class _SmallTextButton extends StatelessWidget {
  const _SmallTextButton({
    super.key,
    required this.icon,
    required this.label,
    required this.color,
    required this.border,
    required this.background,
    required this.onTap,
  });

  final LucideGlyph icon;
  final String label;
  final Color color;
  final Color border;
  final Color background;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            LucideIcon(icon, size: 12, color: color),
            const SizedBox(width: 4),
            Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color)),
          ],
        ),
      ),
    );
  }
}

/// A pen cleaning / pen move of a sow they farrow: her tag, its day, and
/// Mark as cleaned / moved (Undo once done).
class _PenCard extends StatelessWidget {
  const _PenCard({required this.work, required this.today, required this.onToggle});

  final PlanWork work;
  final String today;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    final r = work.record;
    final done = work.state == WorkState.completed;
    final cleaning = isPenCleaning(type: r.type, timingKey: r.timingKey, name: r.name);
    final late = work.state == WorkState.overdue;
    final status = switch (work.state) {
      WorkState.overdue => CardStatus.overdue,
      WorkState.dueToday => CardStatus.dueToday,
      WorkState.completed => CardStatus.completed,
      _ => CardStatus.upcoming,
    };
    final locked = !done && work.notBefore != null;
    return Container(
      key: Key('penWork-${r.id}'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: done ? AppColors.neutral50 : AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: late ? AppColors.red200 : AppColors.neutral200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LucideIcon(
            done ? Lucide.circleCheck : (cleaning ? Lucide.droplets : Lucide.fence),
            size: 20,
            color: done ? AppColors.emerald500 : AppColors.blue500,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        r.name,
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w500,
                          color: done ? AppColors.neutral500 : AppColors.neutral900,
                        ),
                      ),
                    ),
                    StatusPill(status: status),
                  ],
                ),
                const SizedBox(height: 6),
                SowTag(label: work.sow.tagId),
                if (locked) ...[
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      const LucideIcon(Lucide.lock, size: 12, color: AppColors.neutral400),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          context.t('vaxCompletableFromLabel', {'date': context.fmtDate(work.notBefore)}),
                          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 8),
                Row(
                  children: [
                    LucideIcon(Lucide.calendarDays, size: 14, color: late ? AppColors.red600 : AppColors.neutral500),
                    const SizedBox(width: 4),
                    Text(
                      context.fmtDate(work.date),
                      style: TextStyle(fontSize: 12, color: late ? AppColors.red600 : AppColors.neutral500),
                    ),
                  ],
                ),
                CardFooter(
                  action: done
                      ? _SmallTextButton(
                          icon: Lucide.rotateCcw,
                          label: context.t('reopenTaskButton'),
                          color: AppColors.blue700,
                          border: AppColors.blue200,
                          background: AppColors.blue50,
                          onTap: onToggle,
                        )
                      : FooterButton(
                          icon: Lucide.circleCheck,
                          label: context.t(cleaning ? 'penCleanMark' : 'penTransferMarkMoved'),
                          onPressed: locked ? null : onToggle,
                        ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Remove {name}? — what happens (access ends, their open tasks and the
/// farrowings you gave them come back to you, can't be undone), then type
/// their name to confirm. Same as Web.
class _RemoveDialog extends StatefulWidget {
  const _RemoveDialog({required this.caretaker, required this.openTasks, required this.farrowings});

  final Caretaker caretaker;
  final int openTasks;
  final int farrowings;

  @override
  State<_RemoveDialog> createState() => _RemoveDialogState();
}

class _RemoveDialogState extends State<_RemoveDialog> {
  String _typed = '';

  @override
  Widget build(BuildContext context) {
    final name = widget.caretaker.name;
    final ok = _typed.trim().toLowerCase() == name.trim().toLowerCase();
    Widget point(LucideGlyph icon, String text) => Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 1),
                child: LucideIcon(icon, size: 15, color: AppColors.neutral500),
              ),
              const SizedBox(width: 8),
              Expanded(child: Text(text, style: const TextStyle(fontSize: 13, color: AppColors.neutral700))),
            ],
          ),
        );
    return Dialog(
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          key: const Key('removeCaretakerDialog'),
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 44,
              height: 44,
              alignment: Alignment.center,
              decoration: const BoxDecoration(color: AppColors.red100, shape: BoxShape.circle),
              child: const LucideIcon(Lucide.userMinus, size: 20, color: AppColors.red600),
            ),
            const SizedBox(height: 12),
            Text(
              context.t('ctRemoveTitle', {'name': name}),
              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.neutral900),
            ),
            const SizedBox(height: 12),
            point(Lucide.lock, context.t('ctRemoveAccess')),
            point(Lucide.clipboardList, context.t('ctRemoveTasksBack', {'n': widget.openTasks})),
            point(Lucide.baby, context.t('ctRemoveSowsFree', {'n': widget.farrowings})),
            point(Lucide.logOut, context.t('ctRemoveSignedOut')),
            Text(
              context.t('ctRemoveReinviteHint'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            const SizedBox(height: 8),
            Text(
              context.t('ctRemoveCantUndo'),
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.red700),
            ),
            const SizedBox(height: 12),
            Text(
              context.t('ctRemoveTypeName', {'name': name}),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral700),
            ),
            const SizedBox(height: 6),
            TextField(
              key: const Key('removeCaretakerName'),
              autofocus: true,
              onChanged: (v) => setState(() => _typed = v),
              decoration: InputDecoration(isDense: true, hintText: name),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton(
                    key: const Key('removeCaretakerConfirm'),
                    onPressed: ok ? () => Navigator.of(context).pop(true) : null,
                    style: FilledButton.styleFrom(backgroundColor: AppColors.red600),
                    child: Text(context.t('ctRemoveCaretaker')),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// "Send reset link" (once a minute at most): the same password reset email
/// the caretaker would get from "Forgot password".
DateTime? _lastResetSent;
Future<void> _sendResetLink(BuildContext context, String email) async {
  final now = DateTime.now();
  if (_lastResetSent != null && now.difference(_lastResetSent!) < const Duration(minutes: 1)) {
    showSnack(context, context.tRead('verifyEmailTooSoon'), isError: true);
    return;
  }
  _lastResetSent = now;
  try {
    await context.read<AuthController>().sendPasswordResetEmail(email);
    if (context.mounted) showSnack(context, context.tRead('ctResetLinkSent', {'email': email}));
  } catch (error) {
    _lastResetSent = null;
    if (context.mounted) showSnack(context, describeError(error), isError: true);
  }
}

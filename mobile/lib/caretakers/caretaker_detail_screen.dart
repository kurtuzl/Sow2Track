import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/task_categories.dart';
import '../core/task_sow_eligibility.dart';
import '../i18n/t.dart';
import '../models/caretaker.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/breeding_controller.dart';
import '../state/caretaker_controller.dart';
import '../state/sow_controller.dart';
import '../state/task_controller.dart';
import '../tasks/sheets/edit_task_sheet.dart';
import 'sheets/assign_existing_task_sheet.dart';
import 'sheets/assign_sows_sheet.dart';
import 'sheets/create_task_for_caretaker_sheet.dart';
import '../tasks/widgets/vax_plan_task.dart';

import 'package:go_router/go_router.dart';

import '../models/notification.dart';
import 'widgets/assigned_sows_tabs.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/health_icon.dart';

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
  });

  final String caretakerId;

  /// Set when opened from a task notification: that task (active or in
  /// Task History) is scrolled into view and briefly highlighted, the same
  /// way the Tasks screen does it; a task that's gone gets the usual message.
  final String? focusTaskId;

  @override
  State<CaretakerDetailScreen> createState() => _CaretakerDetailScreenState();
}

class _CaretakerDetailScreenState extends State<CaretakerDetailScreen> {
  String? _highlightedTaskId;
  final GlobalKey _highlightedTaskKey = GlobalKey();
  Timer? _highlightTimer;
  bool _focusApplied = false;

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
      setState(() => _highlightedTaskId = id);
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
        child: child,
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
    final breedings = breedingC != null && breedingC.initialised
        ? breedingC.breedings
        : null;
    final taskController = context.watch<TaskController>();
    final tasks = taskController.caretakerManagementTasks;

    final assignedSows = sows
        .where((s) => !s.archived && s.assignedTo == caretaker.id)
        .toList();
    final caretakerTasks = tasks
        .where((t) => t.assignedTo == caretaker.id)
        .toList();
    final activeTasks = caretakerTasks.where((t) => !t.completed).toList();
    final completedTasks = caretakerTasks.where((t) => t.completed).toList()
      ..sort((a, b) => compareByCompletedAtDesc(a.completedAt, b.completedAt));
    _maybeApplyFocus(taskController, caretakerTasks);

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(
        title: Text(caretaker.name),
        actions: [
          IconButton(
            onPressed: () => _remove(context, caretaker),
            icon: const LucideIcon(
              Lucide.userMinus,
              color: AppColors.red600,
            ),
            tooltip: context.t('removeCaretaker'),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _ProfileCard(caretaker: caretaker),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: _StatCard(
                  value: '${assignedSows.length}',
                  label: context.t('assignedSowsLabel'),
                  background: AppColors.neutral100,
                  valueColor: AppColors.neutral900,
                  labelColor: AppColors.neutral500,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _StatCard(
                  value: '${activeTasks.length}',
                  label: context.t('activeTasksLabel'),
                  background: AppColors.amber50,
                  valueColor: AppColors.amber700,
                  labelColor: AppColors.amber600,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _StatCard(
                  value: '${completedTasks.length}',
                  label: context.t('completedTasksLabel'),
                  background: AppColors.emerald50,
                  valueColor: AppColors.emerald700,
                  labelColor: AppColors.emerald600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),

          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                context.t('assignedSowsLabel'),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.neutral700,
                ),
              ),
              TextButton.icon(
                onPressed: () => openAssignSowsSheet(context, caretaker),
                icon: const LucideIcon(Lucide.pencil, size: 14),
                label: Text(context.t('assignSowButton')),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (assignedSows.isEmpty)
            _EmptyBox(text: context.t('noSowsAssignedTitle'))
          else
            // In Gestation / Awaiting Check / After Farrowing / Open — same
            // groups as Sows & Boars.
            AssignedSowsTabs(sows: assignedSows),

          const SizedBox(height: 20),
          // Phase 3 (Caretaker Access redesign) — VIEW/ASSIGNED/PERMISSION/
          // MANAGEMENT stay separate concepts: sow assignment (above) never
          // implies Farrowing permission, and this section never
          // assigns/unassigns a sow.
          _ResponsibilitiesSection(caretaker: caretaker),

          const SizedBox(height: 20),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                context.t('activeTasksCountHeader', {'n': activeTasks.length}),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.neutral700,
                ),
              ),
              Row(
                children: [
                  TextButton.icon(
                    onPressed: () =>
                        openAssignExistingTaskSheet(context, caretaker),
                    icon: const LucideIcon(Lucide.clipboardList, size: 14),
                    label: Text(context.t('assignTaskButton')),
                  ),
                  TextButton.icon(
                    onPressed: () =>
                        openCreateTaskForCaretakerSheet(context, caretaker),
                    icon: const LucideIcon(Lucide.plus, size: 14),
                    label: Text(context.t('newTaskButton')),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (activeTasks.isEmpty)
            _EmptyBox(text: context.t('noActiveTasksMessage'))
          else
            for (final task in activeTasks) ...[
              _focusable(
                task,
                _ActiveTaskTile(
                  task: task,
                  sows: sows,
                  needsAssessment: taskNeedsAssessment(
                    task,
                    breedings,
                    todayString(),
                  ),
                  needsHeatCheck: taskNeedsHeatCheck(task, breedings),
                  // A Health Assessment task is completed by doing the
                  // sow's assessment — never a tick (unless she can't be
                  // assessed any more); a Heat Check task by recording the
                  // check (Home → Awaiting Confirmation).
                  onMarkDone:
                      taskNeedsAssessment(task, breedings, todayString())
                      ? () => context.push(
                          '/sow-condition',
                          extra: HealthTaskLaunch(
                            sowId: task.sowId!,
                            taskId: task.id,
                          ),
                        )
                      : taskNeedsHeatCheck(task, breedings)
                      ? () => context.go('/')
                      : () => _toggleDone(context, task),
                  onEdit: () => openEditTaskSheet(context, task),
                  onDelete: () => _deleteTask(context, task.id),
                ),
              ),
              const SizedBox(height: 8),
            ],

          const SizedBox(height: 12),
          Text(
            context.t('taskHistoryCountHeader', {'n': completedTasks.length}),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 8),
          if (completedTasks.isEmpty)
            _EmptyBox(text: context.t('noCompletedTasks'))
          else
            for (final task in completedTasks) ...[
              _focusable(
                task,
                _CompletedTaskTile(
                  task: task,
                  sows: sows,
                  onReopen: () => _toggleDone(context, task),
                  onDelete: () => _deleteTask(context, task.id),
                ),
              ),
              const SizedBox(height: 8),
            ],
        ],
      ),
    );
  }

  Future<void> _remove(BuildContext context, Caretaker caretaker) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.userMinus,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('removeCaretakerTitle'),
      message: context.tRead('removeCaretakerWarning', {
        'email': caretaker.email,
      }),
      confirmLabel: context.tRead('removeCaretaker'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !context.mounted) return;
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

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.caretaker});

  final Caretaker caretaker;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.emerald100),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: AppColors.emerald100,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.emerald200, width: 2),
            ),
            alignment: Alignment.center,
            child: Text(
              caretaker.name.isNotEmpty ? caretaker.name[0].toUpperCase() : '?',
              style: const TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w700,
                color: AppColors.emerald700,
              ),
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  caretaker.name,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  caretaker.email,
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.neutral600,
                  ),
                ),
                const SizedBox(height: 4),
                // What they can do, at a glance (the switches below change it).
                Text(
                  [
                    context.t('rulesChecksHealth'),
                    context.t('rulesMarksCare'),
                    context.t('rulesPlansCare', {
                      'state': context.t(
                        caretaker.canManageCare ? 'rulesOn' : 'rulesOff',
                      ),
                    }),
                    context.t('rulesDecidesPregnancy', {
                      'state': context.t(
                        caretaker.canDecidePregnancy ? 'rulesOn' : 'rulesOff',
                      ),
                    }),
                  ].join(' · '),
                  key: const Key('caretakerRulesSummary'),
                  style: const TextStyle(
                    fontSize: 12,
                    height: 1.4,
                    color: AppColors.neutral500,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.emerald100,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        context.t('activeChip'),
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppColors.emerald700,
                        ),
                      ),
                    ),
                    if (caretaker.joinedAt != null)
                      Text(
                        context.t('joinedOnLabel', {
                          'date': DateFormat('MM/dd/yyyy')
                              .format(caretaker.joinedAt!.toLocal()),
                        }),
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.neutral500,
                        ),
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

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.value,
    required this.label,
    required this.background,
    required this.valueColor,
    required this.labelColor,
  });

  final String value;
  final String label;
  final Color background;
  final Color valueColor;
  final Color labelColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w700,
              color: valueColor,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: TextStyle(fontSize: 11, color: labelColor),
            textAlign: TextAlign.center,
          ),
        ],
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
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
      ),
      alignment: Alignment.center,
      child: Text(
        text,
        style: const TextStyle(fontSize: 13, color: AppColors.neutral400),
      ),
    );
  }
}

/// Responsibilities — read-only. Sow Assignment is the single rule:
/// assigning a sow makes this caretaker responsible for monitoring its
/// gestation and recording its farrowing (there is no separate Farrowing
/// Permission toggle anymore). Tasks are assigned independently. Same
/// content as Web's CaretakerDetailModal panel.
class _ResponsibilitiesSection extends StatelessWidget {
  const _ResponsibilitiesSection({required this.caretaker});

  final Caretaker caretaker;

  @override
  Widget build(BuildContext context) {
    Widget row(String labelKey, String helpKey) => Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                context.t(labelKey),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                context.t(helpKey),
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.neutral500,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            context.t('assignedSowsScopeLabel'),
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: AppColors.emerald700,
            ),
          ),
        ),
      ],
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          context.t('responsibilitiesLabel'),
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
              Text(
                context.t('responsibilitiesIntro'),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral600,
                ),
              ),
              const SizedBox(height: 10),
              row(
                'gestationResponsibilityLabel',
                'gestationResponsibilityHelpText',
              ),
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Divider(height: 1, color: AppColors.neutral100),
              ),
              row(
                'farrowingResponsibilityLabel',
                'farrowingResponsibilityHelpText',
              ),
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Divider(height: 1, color: AppColors.neutral100),
              ),
              // Care Planning — the one Owner switch: lets this caretaker
              // also plan, change and remove care for their sows (e.g.
              // while the Owner is away).
              _CarePlanningSwitch(caretaker: caretaker),
              const SizedBox(height: 12),
              // Decide Pregnancy — Confirm Pregnant / Unsuccessful on their
              // own sows (off by default; they always record heat checks).
              _DecidePregnancySwitch(caretaker: caretaker),
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Divider(height: 1, color: AppColors.neutral100),
              ),
              Text(
                context.t('tasksIndependentNote'),
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.neutral400,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _CarePlanningSwitch extends StatefulWidget {
  const _CarePlanningSwitch({required this.caretaker});

  final Caretaker caretaker;

  @override
  State<_CarePlanningSwitch> createState() => _CarePlanningSwitchState();
}

class _CarePlanningSwitchState extends State<_CarePlanningSwitch> {
  /// Shown flipped while saving; otherwise the caretaker's saved value.
  bool? _pending;

  Future<void> _toggle(bool next) async {
    setState(() => _pending = next);
    try {
      await context.read<CaretakerController>().setCarePermission(
        widget.caretaker.id,
        next,
      );
      if (!mounted) return;
      showSnack(
        context,
        context.tRead(next ? 'carePlanningOnToast' : 'carePlanningOffToast', {
          'name': widget.caretaker.name,
        }),
      );
    } catch (error) {
      if (!mounted) return;
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead('carePlanningSaveError') : message,
        isError: true,
      );
    } finally {
      if (mounted) setState(() => _pending = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final on = _pending ?? widget.caretaker.canManageCare;
    final active = widget.caretaker.status == CaretakerStatus.active;
    return Row(
      key: const Key('carePlanningRow'),
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                context.t('carePlanningLabel'),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                context.t(on ? 'carePlanningOnHelp' : 'carePlanningOffHelp'),
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.neutral500,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        Switch(
          key: const Key('carePlanningSwitch'),
          value: on,
          activeTrackColor: AppColors.emerald600,
          onChanged: _pending != null || !active ? null : _toggle,
        ),
      ],
    );
  }
}

class _DecidePregnancySwitch extends StatefulWidget {
  const _DecidePregnancySwitch({required this.caretaker});

  final Caretaker caretaker;

  @override
  State<_DecidePregnancySwitch> createState() => _DecidePregnancySwitchState();
}

class _DecidePregnancySwitchState extends State<_DecidePregnancySwitch> {
  /// Shown flipped while saving; otherwise the caretaker's saved value.
  bool? _pending;

  Future<void> _toggle(bool next) async {
    setState(() => _pending = next);
    try {
      await context.read<CaretakerController>().setPregnancyPermission(
        widget.caretaker.id,
        next,
      );
      if (!mounted) return;
      showSnack(
        context,
        context.tRead(
          next ? 'decidePregnancyOnToast' : 'decidePregnancyOffToast',
          {'name': widget.caretaker.name},
        ),
      );
    } catch (error) {
      if (!mounted) return;
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead('decidePregnancySaveError') : message,
        isError: true,
      );
    } finally {
      if (mounted) setState(() => _pending = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final on = _pending ?? widget.caretaker.canDecidePregnancy;
    final active = widget.caretaker.status == CaretakerStatus.active;
    return Row(
      key: const Key('decidePregnancyRow'),
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                context.t('decidePregnancyLabel'),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                context.t(
                  on ? 'decidePregnancyOnHelp' : 'decidePregnancyOffHelp',
                ),
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.neutral500,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        Switch(
          key: const Key('decidePregnancySwitch'),
          value: on,
          activeTrackColor: AppColors.emerald600,
          onChanged: _pending != null || !active ? null : _toggle,
        ),
      ],
    );
  }
}

class _ActiveTaskTile extends StatelessWidget {
  const _ActiveTaskTile({
    required this.task,
    required this.sows,
    required this.onMarkDone,
    required this.onEdit,
    required this.onDelete,
    this.needsAssessment = false,
    this.needsHeatCheck = false,
  });

  final Task task;
  final List<Sow> sows;
  final VoidCallback onMarkDone;

  /// A Heat Check task while her check is open: "Do Heat Check".
  final bool needsHeatCheck;

  /// A Health Assessment task whose sow can still be assessed: "Do
  /// Assessment" instead of Mark Done.
  final bool needsAssessment;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    Sow? relatedSow;
    for (final s in sows) {
      if (s.id == task.sowId) {
        relatedSow = s;
        break;
      }
    }
    final due = DateTime.tryParse(task.dueDate);
    final today = DateTime.now();
    final overdue =
        due != null &&
        DateTime(
          due.year,
          due.month,
          due.day,
        ).isBefore(DateTime(today.year, today.month, today.day));
    final cfg = categoryConfig(task.category);
    final dueTimeSuffix = task.dueTime.isNotEmpty
        ? context.t('atTime', {'time': formatTimeString12h(task.dueTime)})
        : '';
    final formattedDueDate = due != null
        ? DateFormat('MM/dd/yyyy').format(due)
        : task.dueDate;
    final dueLine =
        (overdue ? context.t('overduePrefix') : '') +
        formattedDueDate +
        dueTimeSuffix;

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: overdue ? AppColors.red50 : AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: overdue ? AppColors.red200 : AppColors.neutral100,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const LucideIcon(
                Lucide.circle,
                size: 18,
                color: AppColors.neutral300,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      task.title,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    // A task for a planned vaccine / medicine / practice.
                    if (task.vaccinationRecord != null) ...[
                      const SizedBox(height: 4),
                      VaxPlanTaskChip(plan: task.vaccinationRecord!),
                    ],
                    if (task.description.trim().isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        task.description,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: cfg.background,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: cfg.border),
                          ),
                          child: Text(
                            context.t(cfg.labelKey),
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: cfg.foreground,
                            ),
                          ),
                        ),
                        if (relatedSow != null)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.pink50,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: AppColors.pink100),
                            ),
                            child: Text(
                              relatedSow.tagId,
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: AppColors.pink700,
                              ),
                            ),
                          ),
                        // Every task here is assigned to this caretaker; one
                        // they created themselves (createdByRole, from
                        // createdBy — never from assignedTo) says so.
                        if (task.createdByCaretaker)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.blue50,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              context.t('createdByLabel', {
                                'name':
                                    task.createdByName ??
                                    context.t('caretakerRoleWord'),
                              }),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: AppColors.blue700,
                              ),
                            ),
                          ),
                        Text(
                          dueLine,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: overdue
                                ? FontWeight.w600
                                : FontWeight.normal,
                            color: overdue
                                ? AppColors.red600
                                : AppColors.neutral400,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          const Divider(height: 1, color: AppColors.neutral100),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              _CompactTaskActionButton(
                onPressed: onMarkDone,
                icon: needsAssessment
                    ? healthGlyph
                    : needsHeatCheck
                    ? Lucide.clipboardCheck
                    : Lucide.circleCheck,
                label: context.t(
                  needsAssessment
                      ? 'doAssessmentButton'
                      : needsHeatCheck
                      ? 'doHeatCheckButton'
                      : 'markDoneButton',
                ),
                color: AppColors.emerald700,
                background: AppColors.emerald50,
              ),
              const SizedBox(width: 8),
              _CompactTaskActionButton(
                onPressed: onEdit,
                icon: Lucide.pencil,
                label: context.t('editButton'),
                color: AppColors.blue700,
                background: AppColors.blue50,
              ),
              const SizedBox(width: 8),
              _CompactTaskActionButton(
                onPressed: onDelete,
                icon: Lucide.trash2,
                label: context.t('delete'),
                color: AppColors.red700,
                background: AppColors.red50,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CompletedTaskTile extends StatelessWidget {
  const _CompletedTaskTile({
    required this.task,
    required this.sows,
    required this.onReopen,
    required this.onDelete,
  });

  final Task task;
  final List<Sow> sows;

  /// Only called when [task] was completed by the Owner (`byOwner` below) —
  /// this view never shows an Undo action for a Caretaker-completed task,
  /// since the Owner is never the one who may reopen it.
  final VoidCallback onReopen;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    Sow? relatedSow;
    for (final s in sows) {
      if (s.id == task.sowId) {
        relatedSow = s;
        break;
      }
    }
    // Never infers the completer from ownerUid/assignedTo — completedByRole/
    // completedByName are resolved server-side from the task's actual
    // completedBy (or ownerId when null). Every task in this screen is, by
    // definition, assigned to this caretaker, so completedByRole == 'owner'
    // here always means the Owner completed a task that belongs to them —
    // worth calling out explicitly rather than the generic "Completed by
    // Owner" wording used elsewhere.
    final byOwner = task.completedByRole == 'owner';
    final label = byOwner
        ? context.t('completedByYouCaretakerTaskLabel')
        : (task.completedByName != null
              ? context.t('completedByNameLabel', {
                  'name': task.completedByName!,
                })
              : context.t('completedByCaretakerLabel'));

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LucideIcon(Lucide.circleCheck, size: 18, color: AppColors.emerald500),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  task.title,
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.neutral500,
                    decoration: TextDecoration.lineThrough,
                  ),
                ),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    if (relatedSow != null)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.pink50,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AppColors.pink100),
                        ),
                        child: Text(
                          relatedSow.tagId,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: AppColors.pink700,
                          ),
                        ),
                      ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: byOwner ? AppColors.blue50 : AppColors.emerald50,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        label,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: byOwner
                              ? AppColors.blue700
                              : AppColors.emerald700,
                        ),
                      ),
                    ),
                    if (task.completedAt != null)
                      Text(
                        DateFormat('MM/dd/yyyy')
                            .format(DateTime.parse(task.completedAt!)),
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.neutral400,
                        ),
                      ),
                  ],
                ),
                if (task.completionNotes != null &&
                    task.completionNotes!.trim().isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('completionNotesLabel'),
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: AppColors.neutral500,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          task.completionNotes!,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.neutral700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (byOwner)
                _CompactTaskActionButton(
                  onPressed: onReopen,
                  icon: Lucide.rotateCcw,
                  label: context.t('reopenTaskButton'),
                  color: AppColors.amber700,
                  background: AppColors.amber50,
                ),
              _CompactTaskActionButton(
                onPressed: onDelete,
                icon: Lucide.trash2,
                label: context.t('delete'),
                color: AppColors.red700,
                background: AppColors.red50,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// A per-task action (Done/Edit/Delete) as a compact icon+label pill rather
/// than an icon-only button — clarity over saving a few pixels. Kept tight
/// (small text, minimal padding, shrink-wrapped tap target) since these stack
/// vertically beside a narrow task card and must not become full-width.
class _CompactTaskActionButton extends StatelessWidget {
  const _CompactTaskActionButton({
    required this.onPressed,
    required this.icon,
    required this.label,
    required this.color,
    required this.background,
  });

  final VoidCallback onPressed;
  final LucideGlyph icon;
  final String label;
  final Color color;
  final Color background;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: background,
      borderRadius: BorderRadius.circular(8),
      child: InkWell(
        onTap: onPressed,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              LucideIcon(icon, size: 14, color: color),
              const SizedBox(width: 4),
              Text(
                label,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

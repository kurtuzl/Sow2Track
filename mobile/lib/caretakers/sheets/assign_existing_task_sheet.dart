import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/task_categories.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/sow_stage_chip.dart';
import '../../state/breeding_controller.dart';
import '../../state/task_controller.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/highlight_frame.dart';
import '../../shared/widgets/form_notes.dart';

/// Assigns one or more already-existing, unassigned tasks to [caretaker] by
/// PATCHing each task's `assignedTo`. Only tasks that are both unassigned
/// (`assignedTo == null`) and not yet completed are offered — a completed or
/// already-assigned task never appears here.
Future<void> openAssignExistingTaskSheet(
  BuildContext context,
  Caretaker caretaker,
) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('assignExistingTaskTitle', {'email': caretaker.email}),
    child: _AssignExistingTaskForm(caretaker: caretaker),
  );
}

class _AssignExistingTaskForm extends StatefulWidget {
  const _AssignExistingTaskForm({required this.caretaker});

  final Caretaker caretaker;

  @override
  State<_AssignExistingTaskForm> createState() =>
      _AssignExistingTaskFormState();
}

class _AssignExistingTaskFormState extends State<_AssignExistingTaskForm> {
  final Set<String> _selected = {};
  bool _saving = false;

  /// Pressed with nothing picked: said in red above the button.
  bool _nonePicked = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<TaskController>();
      if (!c.initialised) c.load();
    });
  }

  List<Task> _assignable(TaskController c) =>
      c.tasks.where((t) => t.assignedTo == null && !t.completed).toList();

  Future<void> _submit(List<Task> assignable) async {
    if (_selected.isEmpty) {
      setState(() => _nonePicked = true);
      return;
    }
    setState(() => _saving = true);
    try {
      final controller = context.read<TaskController>();
      for (final id in _selected) {
        await controller.assignTask(id, widget.caretaker.id);
      }
      if (!mounted) return;
      Navigator.of(context).pop();
      JustDone.mark(_selected.map(JustDone.task), context.tRead('flashAssigned'));
      showSnack(
        context,
        _selected.length > 1
            ? context.tRead('tasksAssignedMessage', {'n': _selected.length})
            : context.tRead('taskAssignedMessage'),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<TaskController>();

    if (!c.initialised && c.status == TaskLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 32),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    final assignable = _assignable(c);
    if (assignable.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 32),
        child: Column(
          children: [
            const LucideIcon(Lucide.circleCheck,
                size: 48, color: AppColors.neutral300),
            const SizedBox(height: 12),
            Text(
              context.t('noAssignableTasksTitle'),
              style: const TextStyle(
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              context.t('noAssignableTasksDesc'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ],
        ),
      );
    }

    // Each task's sow and her stage (In Gestation / Lactating / Open).
    final breedingC = context.watch<BreedingController>();
    String? sowLine(Task task) {
      final sow = c.sowById(task.sowId);
      if (sow == null) return null;
      if (!breedingC.initialised) return sow.tagId;
      final stage = sowStageOf([
        for (final b in breedingC.breedings)
          if (b.sowId == sow.id) b,
      ], todayString());
      return '${sow.tagId} · ${context.t(sowStageLabelKey(stage))}';
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('giveTasksHint'),
          key: const Key('giveTasksHint'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 8),
        for (final task in assignable)
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: _selected.contains(task.id),
            onChanged: _saving
                ? null
                : (checked) => setState(() {
                      if (checked ?? false) {
                        _selected.add(task.id);
                      } else {
                        _selected.remove(task.id);
                      }
                    }),
            title: Text(
              task.title,
              style: const TextStyle(
                fontWeight: FontWeight.w500,
                color: AppColors.neutral900,
              ),
            ),
            subtitle: Text(
              [
                context.fmtDate(task.dueDate),
                context.t(categoryConfig(task.category).labelKey),
                ?sowLine(task),
              ].join(' · '),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ),
        const SizedBox(height: 16),
        if (_nonePicked && _selected.isEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: FieldError(context.t('pickAtLeastOneTask')),
          ),
        PrimaryButton(
          label: _selected.length > 1
              ? context.t('assignSelectedTasks', {'n': _selected.length})
              : context.t('assignSelectedTask'),
          loading: _saving,
          onPressed: () => _submit(assignable),
        ),
      ],
    );
  }
}

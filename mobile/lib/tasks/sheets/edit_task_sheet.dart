import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../state/task_controller.dart';
import '../widgets/task_form_fields.dart';
import '../widgets/vax_plan_task.dart';
import 'sow_task_edit_sheet.dart';
import '../../shared/widgets/form_notes.dart';
import '../../shared/widgets/highlight_frame.dart';

/// Figma Make `EditTaskModal` → `PATCH /api/tasks/:id`. Same fields as Create,
/// but a single Related Sow dropdown (an edit applies to one task record).
Future<void> openEditTaskSheet(BuildContext context, Task task) {
  // A Heat Check / Health Assessment task: a simple form (who, when, a note,
  // its name — the sow and kind of task stay).
  if ((task.isHeatCheck || task.isHealthAssessment) && task.sowId != null) {
    return showAppBottomSheet<void>(
      context,
      title: context.tRead(task.isHeatCheck ? 'editHeatTaskTitle' : 'editHealthTaskTitle'),
      child: SowTaskEditForm(task: task),
    );
  }
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('editTaskModalTitle'),
    child: _EditTaskForm(task: task),
  );
}

class _EditTaskForm extends StatefulWidget {
  const _EditTaskForm({required this.task});

  final Task task;

  @override
  State<_EditTaskForm> createState() => _EditTaskFormState();
}

class _EditTaskFormState extends State<_EditTaskForm> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _title =
      TextEditingController(text: widget.task.title);
  late final TextEditingController _description =
      TextEditingController(text: widget.task.description);

  late final TaskCategory _category = widget.task.category;

  /// A task made for a planned vaccine / medicine / practice: its sow,
  /// category and due date come from the plan (the server enforces it).
  bool get _forPlan => widget.task.isVaccinationRecordTask;
  late String? _sowId = widget.task.sowId;
  late String? _assignedTo = widget.task.assignedTo;
  late String _dueDate = widget.task.dueDate;
  late String _dueTime =
      widget.task.dueTime.isEmpty ? '09:00' : widget.task.dueTime;
  bool _saving = false;

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;

  /// A changed date / time: not today at a time that has already passed.
  bool get _pastTime =>
      (_dueDate != widget.task.dueDate || _dueTime != (widget.task.dueTime.isEmpty ? '09:00' : widget.task.dueTime)) &&
      isPastTimeToday(_dueDate, _dueTime);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
    });
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _tried = true);
    if (!_formKey.currentState!.validate()) {
      goToFirstProblem(context);
      return;
    }
    setState(() => _saving = true);
    try {
      await context.read<TaskController>().updateTask(
            widget.task.id,
            title: _title.text.trim(),
            dueDate: _dueDate,
            dueTime: _dueTime,
            category: _category,
            description: _description.text,
            sowId: _sowId,
            assignedTo: _assignedTo,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('taskUpdatedSuccess'));
      JustDone.mark([JustDone.task(widget.task.id)], context.tRead('flashUpdated'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sows = context.watch<TaskController>().activeSows;
    final caretakers = context.watch<CaretakerController>().caretakers;

    return Form(
      key: _formKey,
      // After Save: each red message goes as soon as it is fixed.
      autovalidateMode: _tried ? AutovalidateMode.always : AutovalidateMode.disabled,
      // Early warnings: re-checked as you type.
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_forPlan && widget.task.vaccinationRecord != null) ...[
            Align(
              alignment: Alignment.centerLeft,
              child: VaxPlanTaskChip(plan: widget.task.vaccinationRecord!),
            ),
            const SizedBox(height: 4),
            Text(
              context.t('vaxTaskEditLocked'),
              key: const Key('vaxTaskEditLocked'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            const SizedBox(height: 12),
          ],
          TaskFormLabel(context.t('taskTitleLabel')),
          const SizedBox(height: 6),
          TextFormField(
            controller: _title,
            enabled: !_saving,
            textInputAction: TextInputAction.next,
            decoration: InputDecoration(
                hintText: context.t('farmTaskTitlePlaceholder')),
            validator: (v) => (v == null || v.trim().isEmpty)
                ? context.tRead('taskTitleRequired')
                : null,
          ),
          const SizedBox(height: 16),
          TaskFormLabel(context.t('noteOptional')),
          const SizedBox(height: 6),
          TextFormField(
            controller: _description,
            enabled: !_saving,
            maxLines: 3,
            decoration: InputDecoration(
              hintText: context.t('taskDescriptionPlaceholder'),
            ),
          ),
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _forPlan
                    ? PlanDueDate(label: context.t('dueDate'), date: _dueDate)
                    : DateField(
                        label: context.t('dueDate'),
                        value: _dueDate,
                        enabled: !_saving,
                        minDate: todayString(),
                        onChanged: (v) => setState(() => _dueDate = v),
                      ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: TimeField(
                  label: context.t('dueTimeLabel'),
                  value: _dueTime,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueTime = v),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          // A task keeps its kind — no category picker.
          TaskFormLabel(context.t('relatedSowLabel'), optional: true),
          const SizedBox(height: 6),
          SowSingleSelect(
            sows: sows,
            value: _sowId,
            enabled: !_saving && !_forPlan,
            stageOf: (id) {
              final b = context.read<BreedingController>();
              return b.initialised
                  ? sowStageOf([
                      for (final x in b.breedings)
                        if (x.sowId == id) x,
                    ], todayString())
                  : null;
            },
            onChanged: (v) => setState(() => _sowId = v),
          ),
          const SizedBox(height: 16),
          TaskFormLabel(context.t('assignTo')),
          const SizedBox(height: 6),
          CaretakerAssigneeDropdown(
            caretakers: caretakers,
            value: _assignedTo,
            enabled: !_saving,
            onChanged: (v) => setState(() => _assignedTo = v),
          ),
          const SizedBox(height: 24),
          if (_dueDate != widget.task.dueDate && _dueDate.compareTo(todayString()) < 0) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastDue'), tone: NoteTone.error, text: context.t('dueDateFromToday')),
          ],
          if (_pastTime) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastTime'), tone: NoteTone.error, text: context.t('pickLaterTime')),
          ],
          StillNeeded(tried: _tried, items: [if (_title.text.trim().isEmpty) context.t('taskTitleLabel')]),
          PrimaryButton(
            label: context.t('updateTask'),
            loading: _saving,
            onPressed: (_dueDate != widget.task.dueDate && _dueDate.compareTo(todayString()) < 0) ||
                    _pastTime
                ? null
                : _submit,
          ),
        ],
      ),
    );
  }
}

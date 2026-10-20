import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/date_utils.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/task.dart';
import '../../../shared/widgets/app_bottom_sheet.dart';
import '../../../shared/widgets/date_field.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/snack.dart';
import '../../../shared/widgets/time_field.dart';
import '../../../state/my_task_controller.dart';
import '../../../tasks/widgets/task_form_fields.dart';
import '../../../shared/widgets/form_notes.dart';

/// The Caretaker's own "Edit Task" sheet — `PATCH /api/tasks/mine/:id`.
/// Mirrors Owner's `edit_task_sheet.dart` but with NO assignee dropdown at
/// all: the backend rejects any `assignedTo` on this route entirely (a
/// Caretaker's own task always stays assigned to themselves), and the
/// "Related Sow" picker is limited to the caller's own assigned sows
/// (`MyTaskController.sows`), matching the server-side sow-ownership check.
/// Only ever opened for a task this Caretaker actually created — the caller
/// (`CaretakerTasksScreen`) gates the Edit button on `task.createdBy`.
Future<void> openEditMyTaskSheet(BuildContext context, Task task) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('editTaskModalTitle'),
    child: _EditMyTaskForm(task: task),
  );
}

class _EditMyTaskForm extends StatefulWidget {
  const _EditMyTaskForm({required this.task});

  final Task task;

  @override
  State<_EditMyTaskForm> createState() => _EditMyTaskFormState();
}

class _EditMyTaskFormState extends State<_EditMyTaskForm> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _title =
      TextEditingController(text: widget.task.title);
  late final TextEditingController _description =
      TextEditingController(text: widget.task.description);

  // A task keeps its kind (a farm task stays a Farm Task).
  late final TaskCategory _category = widget.task.category;
  late String? _sowId = widget.task.sowId;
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
      await context.read<MyTaskController>().update(
            widget.task.id,
            title: _title.text.trim(),
            dueDate: _dueDate,
            dueTime: _dueTime,
            category: _category,
            description: _description.text,
            sowId: _sowId,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('taskUpdatedSuccess'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sows = context.watch<MyTaskController>().sows;

    return Form(
      key: _formKey,
      // After Save: each red message goes as soon as it is fixed.
      autovalidateMode: _tried ? AutovalidateMode.always : AutovalidateMode.disabled,
      // Early warnings: re-checked as you type.
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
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
                child: DateField(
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
          TaskFormLabel(context.t('relatedSowLabel'), optional: true),
          const SizedBox(height: 6),
          SowSingleSelect(
            sows: sows,
            value: _sowId,
            enabled: !_saving,
            onChanged: (v) => setState(() => _sowId = v),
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

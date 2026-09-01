import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/task_controller.dart';
import '../widgets/task_form_fields.dart';

/// Figma Make `CreateTaskModal` → one `POST /api/tasks` per selected sow (or a
/// single unassigned task when none are selected).
Future<void> openCreateTaskSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: 'Create Task',
    child: const _CreateTaskForm(),
  );
}

class _CreateTaskForm extends StatefulWidget {
  const _CreateTaskForm();

  @override
  State<_CreateTaskForm> createState() => _CreateTaskFormState();
}

class _CreateTaskFormState extends State<_CreateTaskForm> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();

  TaskCategory _category = TaskCategory.general;
  List<String> _sowIds = const [];
  String _dueDate = todayString();
  String _dueTime = '09:00';
  bool _saving = false;

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      final count = await context.read<TaskController>().createTasks(
            title: _title.text.trim(),
            dueDate: _dueDate,
            dueTime: _dueTime,
            category: _category,
            description: _description.text,
            sowIds: _sowIds,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        count > 1 ? '$count tasks created successfully' : 'Task created successfully',
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sows = context.watch<TaskController>().activeSows;

    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const TaskFormLabel('Task Title'),
          const SizedBox(height: 6),
          TextFormField(
            controller: _title,
            enabled: !_saving,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(hintText: 'Enter task title'),
            validator: (v) =>
                (v == null || v.trim().isEmpty) ? 'Enter a task title.' : null,
          ),
          const SizedBox(height: 16),
          const TaskFormLabel('Category'),
          const SizedBox(height: 6),
          TaskCategoryDropdown(
            value: _category,
            enabled: !_saving,
            onChanged: (v) => setState(() => _category = v),
          ),
          const SizedBox(height: 16),
          const TaskFormLabel('Related Sows', optional: true),
          const SizedBox(height: 6),
          SowMultiSelect(
            sows: sows,
            selectedIds: _sowIds,
            enabled: !_saving,
            onChanged: (ids) => setState(() => _sowIds = ids),
          ),
          const SizedBox(height: 16),
          const TaskFormLabel('Description', optional: true),
          const SizedBox(height: 6),
          TextFormField(
            controller: _description,
            enabled: !_saving,
            maxLines: 3,
            decoration: const InputDecoration(hintText: 'Add more details...'),
          ),
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: DateField(
                  label: 'Due Date',
                  value: _dueDate,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueDate = v),
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: TimeField(
                  label: 'Time',
                  value: _dueTime,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueTime = v),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: _sowIds.length > 1
                ? 'Create ${_sowIds.length} Tasks'
                : 'Create Task',
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/errors.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/task_controller.dart';
import '../widgets/task_form_fields.dart';

/// Figma Make `EditTaskModal` → `PATCH /api/tasks/:id`. Same fields as Create,
/// but a single Related Sow dropdown (an edit applies to one task record).
Future<void> openEditTaskSheet(BuildContext context, Task task) {
  return showAppBottomSheet<void>(
    context,
    title: 'Edit Task',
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

  late TaskCategory _category = widget.task.category;
  late String? _sowId = widget.task.sowId;
  late String _dueDate = widget.task.dueDate;
  late String _dueTime =
      widget.task.dueTime.isEmpty ? '09:00' : widget.task.dueTime;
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
      await context.read<TaskController>().updateTask(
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
      showSnack(context, 'Task updated successfully');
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
            decoration:
                const InputDecoration(hintText: 'e.g., Clean farrowing pens'),
            validator: (v) =>
                (v == null || v.trim().isEmpty) ? 'Enter a task title.' : null,
          ),
          const SizedBox(height: 16),
          const TaskFormLabel('Description', optional: true),
          const SizedBox(height: 6),
          TextFormField(
            controller: _description,
            enabled: !_saving,
            maxLines: 3,
            decoration: const InputDecoration(
              hintText: 'Additional details about this task...',
            ),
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
                  label: 'Due Time',
                  value: _dueTime,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueTime = v),
                ),
              ),
            ],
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
          const TaskFormLabel('Related Sow', optional: true),
          const SizedBox(height: 6),
          SowSingleSelect(
            sows: sows,
            value: _sowId,
            enabled: !_saving,
            onChanged: (v) => setState(() => _sowId = v),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: 'Update Task',
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

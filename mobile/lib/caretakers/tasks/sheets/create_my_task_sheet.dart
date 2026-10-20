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

/// The Caretaker's own "Create Task" sheet — visually mirrors Owner's
/// `CreateTaskModal`/`create_task_sheet.dart` but with NO assignee picker at
/// all: the backend's `POST /api/tasks/mine` always forces `assignedTo`/
/// `createdBy` to the caller's own identity server-side, so there is nothing
/// for this form to even offer. The "Related Sow" picker is limited to the
/// caller's own assigned sows (`MyTaskController.sows`, from the
/// Caretaker-safe `MyHomeApi.mySows()`), matching the server-side sow-
/// ownership check `createMyTask` enforces.
Future<Task?> openCreateMyTaskSheet(BuildContext context) {
  return showAppBottomSheet<Task?>(
    context,
    title: context.tRead('createTask'),
    child: const _CreateMyTaskForm(),
  );
}

class _CreateMyTaskForm extends StatefulWidget {
  const _CreateMyTaskForm();

  @override
  State<_CreateMyTaskForm> createState() => _CreateMyTaskFormState();
}

class _CreateMyTaskFormState extends State<_CreateMyTaskForm> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();

  // Plain tasks only.
  final TaskCategory _category = TaskCategory.general;
  String? _sowId;
  String _dueDate = todayString();
  // 9:00 AM — or, today and that has passed, the next full hour.
  String _dueTime = isPastTimeToday(todayString(), '09:00') ? nextFullHour() : '09:00';
  bool _saving = false;

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;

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
      final created = await context.read<MyTaskController>().create(
            title: _title.text.trim(),
            dueDate: _dueDate,
            dueTime: _dueTime,
            category: _category,
            description: _description.text,
            sowId: _sowId,
          );
      if (!mounted) return;
      Navigator.of(context).pop(created);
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
            decoration: InputDecoration(hintText: context.t('farmTaskTitlePlaceholder')),
            validator: (v) =>
                (v == null || v.trim().isEmpty) ? context.tRead('taskTitleRequired') : null,
          ),
          const SizedBox(height: 16),
          TaskFormLabel(context.t('relatedSowsLabel'), optional: true),
          const SizedBox(height: 6),
          SowSingleSelect(
            sows: sows,
            value: _sowId,
            enabled: !_saving,
            onChanged: (v) => setState(() => _sowId = v),
          ),
          const SizedBox(height: 16),
          TaskFormLabel(context.t('noteOptional')),
          const SizedBox(height: 6),
          TextFormField(
            controller: _description,
            enabled: !_saving,
            maxLines: 3,
            decoration: InputDecoration(hintText: context.t('addMoreDetailsPlaceholder')),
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
                  label: context.t('timeLabel'),
                  value: _dueTime,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueTime = v),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
          if (_dueDate.compareTo(todayString()) < 0) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastDue'), tone: NoteTone.error, text: context.t('dueDateFromToday')),
          ],
          // Today, at a time that has already passed.
          if (isPastTimeToday(_dueDate, _dueTime)) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastTime'), tone: NoteTone.error, text: context.t('pickLaterTime')),
          ],
          StillNeeded(tried: _tried, items: [if (_title.text.trim().isEmpty) context.t('taskTitleLabel')]),
          PrimaryButton(
            label: context.t('createTask'),
            loading: _saving,
            onPressed: (_dueDate.compareTo(todayString()) < 0) ||
                    isPastTimeToday(_dueDate, _dueTime)
                ? null
                : _submit,
          ),
        ],
      ),
    );
  }
}

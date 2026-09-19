import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/task_controller.dart';
import '../../tasks/widgets/task_form_fields.dart';

/// Same fields as the Tasks screen's `CreateTaskModal`, minus caretaker-
/// irrelevant multi-sow selection (a single optional related sow instead) —
/// submits with `assignedTo` pre-set to [caretaker]'s id.
Future<void> openCreateTaskForCaretakerSheet(
  BuildContext context,
  Caretaker caretaker,
) {
  return showAppBottomSheet<void>(
    context,
    title:
        context.tRead('createTaskForCaretakerTitle', {'email': caretaker.email}),
    child: _CreateTaskForCaretakerForm(caretaker: caretaker),
  );
}

class _CreateTaskForCaretakerForm extends StatefulWidget {
  const _CreateTaskForCaretakerForm({required this.caretaker});

  final Caretaker caretaker;

  @override
  State<_CreateTaskForCaretakerForm> createState() =>
      _CreateTaskForCaretakerFormState();
}

class _CreateTaskForCaretakerFormState
    extends State<_CreateTaskForCaretakerForm> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();

  TaskCategory _category = TaskCategory.general;
  String? _sowId;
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
      await context.read<TaskController>().createTasks(
            title: _title.text.trim(),
            dueDate: _dueDate,
            dueTime: _dueTime,
            category: _category,
            description: _description.text,
            sowIds: _sowId == null ? const [] : [_sowId!],
            assignedTo: widget.caretaker.id,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('taskCreatedSuccess'));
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
          TaskFormLabel(context.t('taskTitleLabel')),
          const SizedBox(height: 6),
          TextFormField(
            controller: _title,
            enabled: !_saving,
            textInputAction: TextInputAction.next,
            decoration: InputDecoration(hintText: context.t('taskTitlePlaceholder')),
            validator: (v) => (v == null || v.trim().isEmpty)
                ? context.t('taskTitleRequired')
                : null,
          ),
          const SizedBox(height: 16),
          TaskFormLabel(context.t('categoryLabel')),
          const SizedBox(height: 6),
          TaskCategoryDropdown(
            value: _category,
            enabled: !_saving,
            onChanged: (v) => setState(() => _category = v),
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
          const SizedBox(height: 16),
          TaskFormLabel(context.t('descriptionLabel'), optional: true),
          const SizedBox(height: 6),
          TextFormField(
            controller: _description,
            enabled: !_saving,
            maxLines: 3,
            decoration:
                InputDecoration(hintText: context.t('addMoreDetailsPlaceholder')),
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
          PrimaryButton(
            label: context.t('createTaskForCaretaker'),
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

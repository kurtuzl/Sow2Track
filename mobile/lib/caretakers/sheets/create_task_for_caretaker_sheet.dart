import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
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
  // Health Assessment task (Health Monitoring only, opt-in).
  bool _isHealthAssessment = false;
  String? _healthTaskError;
  bool get _healthAssessment => _isHealthAssessment && _category == TaskCategory.healthMonitoring;

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_healthAssessment) {
      final sows = context.read<TaskController>().activeSows;
      final invalid = healthAssessmentTaskError(sows, _sowId == null ? const <String>[] : [_sowId!], widget.caretaker.id);
      if (invalid != null) {
        setState(() => _healthTaskError = context.tRead(invalid.key, {'sow': invalid.sow}));
        return;
      }
    }
    setState(() {
      _healthTaskError = null;
      _saving = true;
    });
    try {
      await context.read<TaskController>().createTasks(
            title: _title.text.trim(),
            action: _healthAssessment ? Task.healthAssessmentAction : null,
            titleForSow: (sowId) {
              final sows = context.read<TaskController>().activeSows;
              final tag = sows.where((s) => s.id == sowId).map((s) => s.tagId).firstOrNull ?? '';
              return context.tRead('healthTaskDefaultTitle', {'sow': tag});
            },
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
            // A Health Assessment task may leave the title blank — it then
            // defaults to "Health Assessment - <sow tag>".
            validator: (v) => (v == null || v.trim().isEmpty) && !_healthAssessment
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
          HealthAssessmentTaskToggle(
            category: _category,
            value: _isHealthAssessment,
            enabled: !_saving,
            onChanged: (v) => setState(() {
              _isHealthAssessment = v;
              _healthTaskError = null;
            }),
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
          if (_healthTaskError != null) ...[
            const SizedBox(height: 6),
            Text(_healthTaskError!, style: const TextStyle(fontSize: 12, color: AppColors.red600)),
          ],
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

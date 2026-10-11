import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../core/task_categories.dart';
import '../../core/task_sow_eligibility.dart';
import '../../core/vaccination_timeline.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import '../../state/task_controller.dart';
import '../widgets/task_form_fields.dart';

/// Figma Make `CreateTaskModal` → one `POST /api/tasks` per selected sow (or a
/// single unassigned task when none are selected).
Future<void> openCreateTaskSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('createTask'),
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
  String? _assignedTo;
  String _dueDate = todayString();
  String _dueTime = '09:00';
  bool _saving = false;
  // Health Assessment task (Health Monitoring only, opt-in).
  bool _isHealthAssessment = false;
  String? _healthTaskError;
  bool get _healthAssessment => _isHealthAssessment && _category == TaskCategory.healthMonitoring;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
      final b = context.read<BreedingController>();
      if (!b.initialised) b.load();
    });
  }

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
      final invalid = healthAssessmentTaskError(sows, _sowIds, _assignedTo);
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
      final count = await context.read<TaskController>().createTasks(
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
            sowIds: _sowIds,
            assignedTo: _assignedTo,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        count > 1
            ? context.tRead('tasksCreatedSuccess', {'n': count})
            : context.tRead('taskCreatedSuccess'),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// Drops related sows the current category/assignee no longer allows
  /// (Health Monitoring: the caretaker's own In Gestation sows only).
  void _pruneSows(List<Sow> sows) {
    _sowIds = [
      for (final id in _sowIds)
        if (sows.any((s) => s.id == id && taskSowIneligibility(s, _category, _assignedTo) == null)) id,
    ];
  }

  @override
  Widget build(BuildContext context) {
    final sows = context.watch<TaskController>().activeSows;
    final caretakers = context.watch<CaretakerController>().caretakers;
    // Each sow's stage tag (In Gestation / Lactating / Open).
    final breedingC = context.watch<BreedingController>();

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
                ? context.tRead('taskTitleRequired')
                : null,
          ),
          const SizedBox(height: 16),
          TaskFormLabel(context.t('categoryLabel')),
          const SizedBox(height: 6),
          TaskCategoryDropdown(
            value: _category,
            enabled: !_saving,
            // Vaccination, Medication & Practice is only for a caretaker
            // task (Caretaker → New Task).
            categories: ordinaryTaskCategories,
            onChanged: (v) => setState(() {
              _category = v;
              _pruneSows(sows);
            }),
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
          TaskFormLabel(context.t('assignTo'), optional: true),
          const SizedBox(height: 6),
          CaretakerAssigneeDropdown(
            caretakers: caretakers,
            value: _assignedTo,
            enabled: !_saving,
            onChanged: (v) => setState(() {
              _assignedTo = v;
              _pruneSows(sows);
            }),
          ),
          const SizedBox(height: 16),
          TaskFormLabel(context.t('relatedSowsLabel'), optional: true),
          const SizedBox(height: 6),
          SowMultiSelect(
            sows: sows,
            selectedIds: _sowIds,
            enabled: !_saving,
            onChanged: (ids) => setState(() => _sowIds = ids),
            category: _category,
            caretakerId: _assignedTo,
            caretakers: caretakers,
            stageOf: (id) => breedingC.initialised
                ? sowStageOf([
                    for (final b in breedingC.breedings)
                      if (b.sowId == id) b,
                  ], todayString())
                : null,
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
            label: _sowIds.length > 1
                ? context.t('createTasksCount', {'n': _sowIds.length})
                : context.t('createTask'),
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

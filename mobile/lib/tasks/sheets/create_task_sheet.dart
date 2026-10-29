import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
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
import '../widgets/heat_check_task_fields.dart';
import '../widgets/auto_task_name.dart';
import '../widgets/reminder_note.dart';
import '../../services/user_api.dart';
import '../../core/pregnancy_check.dart';
import '../../pregnancy_check/heat_task_title.dart';
import '../../models/breeding.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../shared/widgets/form_notes.dart';
import '../widgets/task_kinds_guide.dart';

/// Figma Make `CreateTaskModal` → one `POST /api/tasks` per selected sow (or a
/// single unassigned task when none are selected).
/// Returns the ids of the tasks made, so the list can outline them.
Future<List<String>> openCreateTaskSheet(BuildContext context) async {
  final created = <String>[];
  await showAppBottomSheet<void>(
    context,
    title: context.tRead('createTask'),
    child: _CreateTaskForm(created: created),
  );
  return created;
}

class _CreateTaskForm extends StatefulWidget {
  const _CreateTaskForm({required this.created});

  /// Filled with each new task's id.
  final List<String> created;

  @override
  State<_CreateTaskForm> createState() => _CreateTaskFormState();
}

class _CreateTaskFormState extends State<_CreateTaskForm> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();

  // Plain tasks only (other kinds are made on their own pages).
  final TaskCategory _category = TaskCategory.general;
  List<String> _sowIds = const [];
  String? _assignedTo;
  String _dueDate = todayString();
  // 9:00 AM — or, today and that has passed, the next full hour.
  String _dueTime = isPastTimeToday(todayString(), '09:00') ? nextFullHour() : '09:00';
  bool _saving = false;

  /// Create was pressed: what's missing shows in red.
  bool _tried = false;
  // Health Assessment task (Health Monitoring only, opt-in).
  // On by default: a Health Monitoring task for a caretaker is usually "check
  // this sow" — turn it off for a plain health task.
  final bool _isHealthAssessment = true;
  String? _healthTaskError;
  bool get _healthAssessment =>
      _isHealthAssessment && _category == TaskCategory.healthMonitoring;
  // Heat Check task(s): sows waiting for their pregnancy check; done by
  // recording the check. No assignee = the Owner's own.
  bool get _heatCheck => _category == TaskCategory.heatCheck;
  // Who checks her: any active caretaker, or null = Me (Owner). The due date
  // follows her window until the Owner changes it.
  String? _heatWho;
  bool _dueTouched = false;
  // Heat shows best in the morning, at feeding — 7:00 AM unless changed.
  bool _timeTouched = false;
  // New heat check tasks start at the farm's Heat Check Time (Settings).
  int? _heatHour;
  String get _effectiveTime =>
      _heatCheck && !_timeTouched ? heatCheckTimeOf(_heatHour) : _dueTime;
  // "Reminder: 15 min before" — the Owner's Task reminder setting.
  int? _taskReminderMinutes;

  Breeding? _waitingBreedingOf(String sowId) {
    final b = context.read<BreedingController>();
    for (final x in b.breedings) {
      if (x.sowId == sowId &&
          !x.completed &&
          x.pregnancyStatus == Breeding.statusPending) {
        return x;
      }
    }
    return null;
  }

  ({int round, String from, String to})? _windowOf(
    String sowId,
    PregnancyCheckController? checks,
  ) {
    final b = _waitingBreedingOf(sowId);
    if (b == null) return null;
    return nextCheckWindow(
      b.breedingDate,
      attemptChecks(checks?.checks ?? const [], b.id, b.breedingDate),
      todayString(),
    );
  }

  /// Her window's first day (not before today).
  String? _heatDueOf(String sowId, PregnancyCheckController? checks) {
    final w = _windowOf(sowId, checks);
    if (w == null) return null;
    final today = todayString();
    return w.from.compareTo(today) > 0 ? w.from : today;
  }

  String _effectiveDue(PregnancyCheckController? checks) {
    if (!_heatCheck || _dueTouched || _sowIds.isEmpty) return _dueDate;
    return _heatDueOf(_sowIds.first, checks) ?? _dueDate;
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
      final b = context.read<BreedingController>();
      if (!b.initialised) b.load();
      _loadPrefs();
    });
  }

  /// Your reminder times (Settings): the reminder line and the heat check time.
  void _loadPrefs() {
    _maybeUserApi(context)
        ?.fetchPreferences()
        .then((p) {
          if (mounted) {
            setState(() {
              _taskReminderMinutes = p.notificationSettings.taskReminderMinutes;
              _heatHour = p.notificationSettings.heatCheckReminderHour;
            });
          }
        })
        .catchError((_) {});
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    super.dispose();
  }

  /// "Change" on the reminder line: Notification Timing, then the new times.
  Future<void> _changeReminderTime() async {
    await openReminderTimingSheet(context);
    if (mounted) _loadPrefs();
  }

  Future<void> _submit() async {
    // Everything that needs fixing turns red at once; the sheet goes to the
    // first.
    setState(() => _tried = true);
    final formOk = _formKey.currentState!.validate();
    final sowError = (_heatCheck || _healthAssessment) && _sowIds.isEmpty
        ? context.tRead(_heatCheck ? 'heatCheckTaskNeedsSow' : 'selectSowError')
        : null;
    if (sowError != null) setState(() => _healthTaskError = sowError);
    if (!formOk || sowError != null) {
      goToFirstProblem(context);
      return;
    }
    if (_healthAssessment) {
      final sows = context.read<TaskController>().activeSows;
      final invalid = healthAssessmentTaskError(sows, _sowIds, _assignedTo);
      if (invalid != null) {
        setState(
          () => _healthTaskError = context.tRead(invalid.key, {
            'sow': invalid.sow,
          }),
        );
        return;
      }
    }
    setState(() {
      _healthTaskError = null;
      _saving = true;
    });
    if (_heatCheck) {
      await _submitHeatChecks();
      return;
    }
    try {
      final count = await context.read<TaskController>().createTasks(
        title: _title.text.trim(),
        action: _heatCheck
            ? Task.heatCheckAction
            : _healthAssessment
            ? Task.healthAssessmentAction
            : null,
        titleForSow: (sowId) {
          final sows = context.read<TaskController>().activeSows;
          final tag =
              sows
                  .where((s) => s.id == sowId)
                  .map((s) => s.tagId)
                  .firstOrNull ??
              '';
          return context.tRead(
            _heatCheck ? 'heatCheckTaskDefaultTitle' : 'healthTaskDefaultTitle',
            {'sow': tag},
          );
        },
        dueDate: _dueDate,
        dueTime: _dueTime,
        category: _category,
        description: _description.text,
        sowIds: _sowIds,
        assignedTo: _assignedTo,
      );
      if (!mounted) return;
      widget.created.addAll(context.read<TaskController>().lastCreatedIds);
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

  /// Heat Check: one task per sow — the caretaker picked (or yourself), due on her
  /// own window's first day unless the Owner picked a date.
  Future<void> _submitHeatChecks() async {
    final tasks = context.read<TaskController>();
    final checks = context.read<PregnancyCheckController?>();
    final sows = tasks.activeSows;
    try {
      for (final sowId in _sowIds) {
        final sow = sows.where((s) => s.id == sowId).firstOrNull;
        await tasks.createTasks(
          title: _title.text.trim().isEmpty
              ? heatTaskTitleForSow(
                  context,
                  sowId,
                  sow?.tagId ?? '',
                  _dueTouched ? _dueDate : (_heatDueOf(sowId, checks) ?? _dueDate),
                )
              : _title.text.trim(),
          action: Task.heatCheckAction,
          dueDate: _dueTouched
              ? _dueDate
              : (_heatDueOf(sowId, checks) ?? _dueDate),
          dueTime: _effectiveTime,
          category: TaskCategory.heatCheck,
          description: _description.text,
          sowIds: [sowId],
          assignedTo: _heatWho,
        );
        widget.created.addAll(tasks.lastCreatedIds);
      }
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        _sowIds.length > 1
            ? context.tRead('tasksCreatedSuccess', {'n': _sowIds.length})
            : context.tRead('taskCreatedSuccess'),
      );
      await checks?.ensureLoaded(force: true);
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// Drops related sows the current category/assignee no longer allows (a
  /// Health Assessment task: the caretaker's own sows that can be assessed).
  void _pruneSows(List<Sow> sows) {
    _sowIds = [
      for (final id in _sowIds)
        if (sows.any(
          (s) =>
              s.id == id &&
              (_heatCheck
                      ? heatCheckSowIneligibility(s, _assignedTo, _stageOf(id))
                      : taskSowIneligibility(
                          s,
                          _healthAssessment,
                          _assignedTo,
                          _stageOf(id),
                        )) ==
                  null,
        ))
          id,
    ];
  }

  /// Her stage from her breedings (null until they load, or when she has
  /// none — then her saved status is used).
  SowStage? _stageOf(String id) {
    final breedingC = context.read<BreedingController>();
    if (!breedingC.initialised) return null;
    final own = [
      for (final b in breedingC.breedings)
        if (b.sowId == id) b,
    ];
    return own.isEmpty ? null : sowStageOf(own, todayString());
  }

  @override
  Widget build(BuildContext context) {
    final sows = context.watch<TaskController>().activeSows;
    final caretakers = context.watch<CaretakerController>().caretakers;
    // Each sow's stage tag (In Gestation / Lactating / Open).
    context.watch<BreedingController>(); // rebuild once stages load
    // Heat Check: her window and any open Heat Check task.
    final heatChecks = _heatCheck
        ? watchPregnancyChecks<PregnancyCheckController>(context)
        : null;

    return Form(
      key: _formKey,
      // After Save: each red message goes as soon as it is fixed.
      autovalidateMode: _tried ? AutovalidateMode.always : AutovalidateMode.disabled,
      // Early warnings: re-checked as you type.
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Vaccine, health, heat-check and farrowing work is assigned on
          // its own page — the guide links there.
          const TaskKindsGuide(),
          if (!_heatCheck && !_healthAssessment) ...[
            const SizedBox(height: 16),
            TaskFormLabel(context.t('taskTitleLabel')),
            const SizedBox(height: 6),
            TextFormField(
              controller: _title,
              enabled: !_saving,
              textInputAction: TextInputAction.next,
              decoration: InputDecoration(
                hintText: context.t('farmTaskTitlePlaceholder'),
              ),
              validator: (v) => (v == null || v.trim().isEmpty)
                  ? context.tRead('taskTitleRequired')
                  : null,
            ),
          ],
          if (_category == TaskCategory.farrowing)
            Container(
              key: const Key('farrowingTaskHelp'),
              margin: const EdgeInsets.only(top: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(color: AppColors.blue50, borderRadius: BorderRadius.circular(10)),
              child: Text(context.t('farrowingTaskHelp'), style: const TextStyle(fontSize: 12, color: AppColors.blue800)),
            ),
          if (_heatCheck)
            Container(
              key: const Key('heatCheckTaskHelp'),
              margin: const EdgeInsets.only(top: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: AppColors.blue50,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                context.t('heatCheckTaskHelp'),
                style: const TextStyle(fontSize: 12, color: AppColors.blue800),
              ),
            ),
          const SizedBox(height: 16),
          if (_heatCheck)
            HeatCheckTaskFields(
              sows: [
                for (final s in sows)
                  if (_stageOf(s.id) == SowStage.awaiting) s,
              ],
              caretakers: caretakers,
              openTasks: heatChecks?.openTasks ?? const [],
              selectedIds: _sowIds,
              enabled: !_saving,
              onChanged: (ids) => setState(() {
                _sowIds = ids;
                _healthTaskError = null;
              }),
              who: _heatWho,
              onWho: (v) => setState(() => _heatWho = v),
              windowHint: _sowIds.length == 1
                  ? _windowOf(_sowIds.first, heatChecks)
                  : null,
              dayOf: (id) {
                final b = _waitingBreedingOf(id);
                return b == null
                    ? null
                    : checkDayOf(b.breedingDate, todayString());
              },
              error: _healthTaskError,
            ),
          if (!_heatCheck) ...[
            TaskFormLabel(context.t('assignTo')),
            const SizedBox(height: 6),
            CaretakerAssigneeDropdown(
              caretakers: caretakers,
              value: _assignedTo,
              enabled: !_saving,
              onChanged: (v) => setState(() {
                _assignedTo = v;
                _pruneSows(sows);
                // An old "assign it to …" message no longer applies.
                _healthTaskError = null;
              }),
            ),
            const SizedBox(height: 16),
            // Required for a Health Assessment task.
            TaskFormLabel(
              context.t('relatedSowsLabel'),
              optional: !_healthAssessment,
            ),
            const SizedBox(height: 6),
            SowMultiSelect(
              sows: sows,
              selectedIds: _sowIds,
              enabled: !_saving,
              onChanged: (ids) => setState(() => _sowIds = ids),
              healthAssessment: _healthAssessment,
              heatCheck: _heatCheck,
              caretakerId: _assignedTo,
              caretakers: caretakers,
              stageOf: _stageOf,
            ),
            if (_healthTaskError != null) ...[
              const SizedBox(height: 6),
              ProblemSpot(
                on: true,
                child: Text(
                  _healthTaskError!,
                  style: const TextStyle(fontSize: 12, color: AppColors.red600),
                ),
              ),
            ],
          ],
          // Heat Check: "When?" only once a sow is picked.
          if (!_heatCheck || _sowIds.isNotEmpty) ...[
            const SizedBox(height: 16),
            TaskFormLabel(context.t('heatWhenLabel')),
            const SizedBox(height: 6),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: DateField(
                    label: context.t('dueDate'),
                    value: _effectiveDue(heatChecks),
                    enabled: !_saving,
                    minDate: todayString(),
                    onChanged: (v) => setState(() {
                      _dueDate = v;
                      _dueTouched = true;
                    }),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: TimeField(
                    label: context.t('timeLabel'),
                    value: _effectiveTime,
                    enabled: !_saving,
                    onChanged: (v) => setState(() {
                      _dueTime = v;
                      _timeTouched = true;
                    }),
                  ),
                ),
              ],
            ),
          ],
          if (_heatCheck && _sowIds.isNotEmpty) ...[
            const SizedBox(height: 6),
            Builder(
              builder: (context) {
                final window = _windowOf(_sowIds.first, heatChecks);
                final due = _effectiveDue(heatChecks);
                final outside =
                    window != null &&
                    (due.compareTo(window.from) < 0 ||
                        due.compareTo(window.to) > 0);
                String short(String d) =>
                    context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
                // Who gets the reminder, and when, in plain words.
                final caretaker = caretakers
                    .where((c) => c.id == _heatWho)
                    .firstOrNull;
                String? reminder;
                if (caretaker != null) {
                  reminder = context.t('remindCaretakerBefore', {
                    'name': caretaker.name,
                    'time': formatTimeString12h(_effectiveTime),
                  });
                } else if (_taskReminderMinutes != null) {
                  final parts = _effectiveTime
                      .split(':')
                      .map(int.parse)
                      .toList();
                  final at = DateTime(
                    2000,
                    1,
                    1,
                    parts[0],
                    parts[1],
                  ).subtract(Duration(minutes: _taskReminderMinutes!));
                  reminder = context.t('remindYouAt', {
                    'time': formatTimeString12h(
                      '${at.hour.toString().padLeft(2, '0')}:${at.minute.toString().padLeft(2, '0')}',
                    ),
                  });
                }
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (outside)
                      Text(
                        context.t('heatOutsideWindow', {
                          'from': short(window.from),
                          'to': short(window.to),
                        }),
                        key: const Key('heatOutsideWindow'),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.amber700,
                        ),
                      ),
                    if (reminder != null)
                      ReminderNote(
                        text: reminder,
                        onChange: _changeReminderTime,
                      ),
                  ],
                );
              },
            ),
          ],
          const SizedBox(height: 16),
          TaskFormLabel(context.t('noteOptional')),
          const SizedBox(height: 6),
          TextFormField(
            controller: _description,
            enabled: !_saving,
            maxLines: _heatCheck ? 2 : 3,
            decoration: InputDecoration(
              hintText: context.t(
                _heatCheck ? 'notePlaceholder' : 'addMoreDetailsPlaceholder',
              ),
            ),
          ),
          if (_heatCheck || _healthAssessment) ...[
            const SizedBox(height: 12),
            AutoTaskName(
              autoName:
                  context.t(
                    _heatCheck
                        ? 'heatCheckTaskDefaultTitle'
                        : 'healthTaskDefaultTitle',
                    {
                      'sow':
                          sows
                              .where(
                                (s) =>
                                    _sowIds.isNotEmpty && s.id == _sowIds.first,
                              )
                              .map((s) => s.tagId)
                              .firstOrNull ??
                          '…',
                    },
                  ) +
                  (_sowIds.length > 1 ? ' …' : ''),
              controller: _title,
              enabled: !_saving,
            ),
          ],
          const SizedBox(height: 24),
          // Early warnings (before Create): a picked sow that can't get this
          // task, a past date, what's still needed.
          if (_healthAssessment && _sowIds.isNotEmpty)
            if (healthAssessmentTaskError(context.read<TaskController>().activeSows, _sowIds, _assignedTo)
                case final invalid?) ...[
              FieldNote(
                key: const Key('taskSowError'),
                tone: NoteTone.error,
                text: context.t(invalid.key, {'sow': invalid.sow}),
              ),
              const SizedBox(height: 8),
            ],
          if (_effectiveDue(heatChecks).compareTo(todayString()) < 0) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastDue'), tone: NoteTone.error, text: context.t('dueDateFromToday')),
          ],
          // Today, at a time that has already passed.
          if (isPastTimeToday(_effectiveDue(heatChecks), _effectiveTime)) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastTime'), tone: NoteTone.error, text: context.t('pickLaterTime')),
          ],
          StillNeeded(tried: _tried, items: [
            if (!_healthAssessment && !_heatCheck && _title.text.trim().isEmpty) context.t('taskTitleLabel'),
            if ((_healthAssessment || _heatCheck) && _sowIds.isEmpty) context.t('sow'),
          ]),
          PrimaryButton(
            label: _sowIds.length > 1
                ? context.t('createTasksCount', {'n': _sowIds.length})
                : context.t('createTask'),
            loading: _saving,
            // Missing fields turn red on Create; a past date/time says why
            // right away.
            onPressed: _effectiveDue(heatChecks).compareTo(todayString()) < 0 ||
                    isPastTimeToday(_effectiveDue(heatChecks), _effectiveTime)
                ? null
                : _submit,
          ),
        ],
      ),
    );
  }
}

UserApi? _maybeUserApi(BuildContext context) {
  try {
    return context.read<UserApi>();
  } on ProviderNotFoundException {
    return null;
  }
}

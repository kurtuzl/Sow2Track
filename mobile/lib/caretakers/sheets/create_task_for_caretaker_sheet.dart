import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/task_sow_eligibility.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/breeding_controller.dart';
import '../../core/pregnancy_check.dart';
import '../../pregnancy_check/heat_task_title.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../models/breeding.dart';
import '../../state/task_controller.dart';
import '../../core/vaccination_timeline.dart';
import '../../tasks/widgets/task_form_fields.dart';
import '../../tasks/widgets/vax_plan_task.dart';
import '../../tasks/widgets/auto_task_name.dart';
import '../../shared/widgets/form_notes.dart';
import '../../tasks/widgets/task_kinds_guide.dart';
import '../../shared/widgets/highlight_frame.dart';

/// Same fields as the Tasks screen's `CreateTaskModal`, minus caretaker-
/// irrelevant multi-sow selection (a single optional related sow instead) —
/// submits with `assignedTo` pre-set to [caretaker]'s id.
///
/// [plan]: opened from a plan's "Assign to caretaker" — a task for that plan
/// and its sow. [healthSow]: opened from a sow's "Assign" on the Health page
/// — a Health Assessment task for her. Neither: a plain task (other kinds
/// are made on their own pages).
Future<void> openCreateTaskForCaretakerSheet(
  BuildContext context,
  Caretaker caretaker, {
  VaccinationRecord? plan,
  Sow? healthSow,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('createTaskForCaretakerTitle', {
      'name': caretaker.name,
    }),
    child: _CreateTaskForCaretakerForm(caretaker: caretaker, plan: plan, healthSow: healthSow),
  );
}

/// "Give to caretaker" on a plan (Vaccination & Care): one sheet — who
/// (the shared "Who will do it?" list; one caretaker is picked already, with
/// several nobody until you choose) and the task for that plan. Same as Web.
Future<void> openGiveCareSheet(
  BuildContext context, {
  required List<Caretaker> caretakers,
  required VaccinationRecord plan,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('heatWhoChoose'),
    child: _CreateTaskForCaretakerForm(chooseFrom: caretakers, plan: plan),
  );
}

class _CreateTaskForCaretakerForm extends StatefulWidget {
  const _CreateTaskForCaretakerForm({this.caretaker, this.chooseFrom, this.plan, this.healthSow});

  /// The caretaker it's for (from their card) — or, with [chooseFrom], none:
  /// "Who will do it?" is picked in the sheet.
  final Caretaker? caretaker;
  final List<Caretaker>? chooseFrom;
  final VaccinationRecord? plan;
  final Sow? healthSow;

  @override
  State<_CreateTaskForCaretakerForm> createState() =>
      _CreateTaskForCaretakerFormState();
}

class _CreateTaskForCaretakerFormState
    extends State<_CreateTaskForCaretakerForm> {
  final _formKey = GlobalKey<FormState>();
  late String? _pickedId = widget.chooseFrom != null && widget.chooseFrom!.length == 1
      ? widget.chooseFrom!.first.id
      : null;

  /// Who gets it: the card's caretaker, or the one picked here (none yet).
  Caretaker? get _caretaker => widget.chooseFrom == null
      ? widget.caretaker
      : widget.chooseFrom!.where((c) => c.id == _pickedId).firstOrNull;
  String get _caretakerId => _caretaker?.id ?? '';
  String get _caretakerName => _caretaker?.name ?? '';
  final _title = TextEditingController();
  final _description = TextEditingController();

  TaskCategory _category = TaskCategory.general;
  String? _sowId;
  // A plain task: any sows of the farm — one task per sow (none = one task).
  List<String> _sowIds = const [];
  String _dueDate = todayString();
  // 9:00 AM — or, today and that has passed, the next full hour.
  String _dueTime = isPastTimeToday(todayString(), '09:00') ? nextFullHour() : '09:00';
  bool _saving = false;
  // Health Assessment task (Health Monitoring only, opt-in).
  // On by default: a Health Monitoring task for a caretaker is usually "check
  // this sow" — turn it off for a plain health task.
  final bool _isHealthAssessment = true;
  String? _healthTaskError;
  bool get _healthAssessment =>
      _isHealthAssessment && _category == TaskCategory.healthMonitoring;
  // Heat Check: one of this caretaker's sows waiting for her pregnancy check.
  bool get _heatCheck => _category == TaskCategory.heatCheck;
  // Vaccination, Medication & Practice: one of this caretaker's sows with
  // planned care, one of her plans; due on the plan's date.
  bool get _isVaccination => _category == TaskCategory.vaccination;
  String? _vaxSowId;
  // One task per ticked plan.
  List<VaccinationRecord> _plans = const [];
  VaccinationRecord? get _plan => _plans.length == 1 ? _plans.first : null;
  // Several plans: each task is named after its own plan.
  bool get _manyPlans => _isVaccination && _plans.length > 1;
  bool get _plain => !_isVaccination && !_healthAssessment && !_heatCheck;
  bool get _manySows => _plain && _sowIds.length > 1;
  String _autoTitle = '';
  String? _planError;

  /// Create was pressed: what's missing shows in red.
  bool _tried = false;

  String _planTitle(VaccinationRecord p, List<Sow> sows) {
    final tag =
        sows.where((s) => s.id == p.sowId).map((s) => s.tagId).firstOrNull ??
        '';
    return context.tRead('vaxTaskDefaultTitle', {'name': p.name, 'sow': tag});
  }

  /// Ticking one plan names the task after it (unless the Owner typed one).
  void _choosePlans(List<VaccinationRecord> next, List<Sow> sows) {
    setState(() {
      _plans = next;
      _planError = null;
      final wasAuto = _title.text.trim().isEmpty || _title.text == _autoTitle;
      if (!wasAuto) return;
      final title = next.length == 1 ? _planTitle(next.first, sows) : '';
      _title.text = title;
      _autoTitle = title;
    });
  }

  @override
  void initState() {
    super.initState();
    final plan = widget.plan;
    if (plan != null) {
      _category = TaskCategory.vaccination;
      _vaxSowId = plan.sowId;
      _plans = [plan];
    }
    final healthSow = widget.healthSow;
    if (healthSow != null) {
      _category = TaskCategory.healthMonitoring;
      _sowId = healthSow.id;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final tasks = context.read<TaskController>();
      if (!tasks.initialised) tasks.load(silent: true);
      final breedings = context.read<BreedingController>();
      if (!breedings.initialised) breedings.load();
      if (plan != null) {
        final tag =
            tasks.activeSows
                .where((s) => s.id == plan.sowId)
                .map((s) => s.tagId)
                .firstOrNull ??
            '';
        final title = context.tRead('vaxTaskDefaultTitle', {
          'name': plan.name,
          'sow': tag,
        });
        setState(() {
          _title.text = title;
          _autoTitle = title;
        });
      }
    });
  }

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    super.dispose();
  }

  /// What's still needed before Create (said above the button).
  List<String> _stillNeeded(BuildContext context) => [
        if (_title.text.trim().isEmpty && !_manyPlans && !(_healthAssessment && _sowId != null) && !_heatCheck)
          context.t('taskTitleLabel'),
        if ((_healthAssessment || _heatCheck) && _sowId == null) context.t('sow'),
        if (_isVaccination && _plans.isEmpty) context.t('plannedCareItem'),
        if (_caretaker == null) context.t('assignTo'),
      ];

  Future<void> _submit() async {
    // Check everything at once, so every missing field is shown together —
    // in red — and the sheet goes to the first.
    setState(() => _tried = true);
    final formOk = _formKey.currentState!.validate();
    final missingPlan = _isVaccination && _plans.isEmpty;
    if (_isVaccination) {
      setState(() => _planError = missingPlan ? context.tRead('vaxTaskChoosePlan') : null);
    }
    final sowError = (_heatCheck || _healthAssessment) && _sowId == null
        ? context.tRead(_heatCheck ? 'heatCheckTaskNeedsSow' : 'selectSowError')
        : null;
    if (sowError != null) setState(() => _healthTaskError = sowError);
    if (!formOk || missingPlan || sowError != null || _caretaker == null) {
      goToFirstProblem(context);
      return;
    }
    if (_healthAssessment) {
      final sows = context.read<TaskController>().activeSows;
      final invalid = healthAssessmentTaskError(
        sows,
        _sowId == null ? const <String>[] : [_sowId!],
        _caretakerId,
      );
      if (invalid != null) {
        setState(
          () => _healthTaskError = context.tRead(invalid.key, {
            'sow': invalid.sow,
          }),
        );
        return;
      }
    }
    // A plan is required (any sow — no sow assignment).
    final plan = _isVaccination ? _plan : null;
    if (_isVaccination) {
      if (_plans.isEmpty) {
        setState(() => _planError = context.tRead('vaxTaskChoosePlan'));
        return;
      }
    }
    if (_manyPlans) {
      await _submitMany();
      return;
    }
    setState(() {
      _healthTaskError = null;
      _saving = true;
    });
    try {
      await context.read<TaskController>().createTasks(
        title: _title.text.trim(),
        action: plan != null
            ? Task.vaccinationRecordAction
            : _heatCheck
            ? Task.heatCheckAction
            : _healthAssessment
            ? Task.healthAssessmentAction
            : null,
        vaccinationRecordId: plan?.id,
        titleForSow: (sowId) {
          final sows = context.read<TaskController>().activeSows;
          final tag =
              sows
                  .where((s) => s.id == sowId)
                  .map((s) => s.tagId)
                  .firstOrNull ??
              '';
          if (_heatCheck) return heatTaskTitleForSow(context, sowId, tag, _dueDate);
          return context.tRead('healthTaskDefaultTitle', {'sow': tag});
        },
        dueDate: plan?.scheduledDate ?? _dueDate,
        dueTime: _dueTime,
        category: _category,
        description: _description.text,
        sowIds: _isVaccination
            ? [plan!.sowId]
            : _plain
            ? _sowIds
            : _sowId == null
            ? const []
            : [_sowId!],
        assignedTo: _caretakerId,
      );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        _manySows
            ? context.tRead('tasksCreatedSuccess', {'n': _sowIds.length})
            : context.tRead('taskCreatedSuccess'),
      );
      JustDone.mark(
        context.read<TaskController>().lastCreatedIds.map(JustDone.task),
        context.tRead('flashJustAdded'),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// Several plans: one task each, named after it and due on its date.
  Future<void> _submitMany() async {
    final tasks = context.read<TaskController>();
    final sows = tasks.activeSows;
    setState(() {
      _healthTaskError = null;
      _saving = true;
    });
    final result = await tasks.createPlanTasks(
      plans: _plans,
      titleOf: (p) => _planTitle(p, sows),
      dueTime: _dueTime,
      description: _description.text,
      assignedTo: _caretakerId,
    );
    if (!mounted) return;
    if (result.created == 0) {
      setState(() => _saving = false);
      showSnack(
        context,
        result.firstError == null
            ? context.tRead('couldNotCreateTask')
            : describeError(result.firstError!),
        isError: true,
      );
      return;
    }
    Navigator.of(context).pop();
    showSnack(
      context,
      result.failed == 0
          ? context.tRead('vaxTasksCreated', {'n': result.created})
          : context.tRead('vaxTasksPartlyCreated', {
              'created': result.created,
              'failed': result.failed,
            }),
      isError: result.failed > 0,
    );
  }

  @override
  Widget build(BuildContext context) {
    final sows = context.watch<TaskController>().activeSows;
    // Each sow's stage (In Gestation / Lactating / Open).
    final breedingC = context.watch<BreedingController>();
    SowStage? stageOf(String id) => breedingC.initialised
        ? sowStageOf([
            for (final b in breedingC.breedings)
              if (b.sowId == id) b,
          ], todayString())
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
          if (!_healthAssessment && !_heatCheck) ...[
          TaskFormLabel(context.t('taskTitleLabel')),
          const SizedBox(height: 6),
          if (_manyPlans)
            Container(
              key: const Key('vaxManyTitles'),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Text(
                context.t('vaxTaskTitlesFollowPlans', {'n': _plans.length}),
                style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
              ),
            )
          else
          TextFormField(
            controller: _title,
            enabled: !_saving,
            textInputAction: TextInputAction.next,
            decoration: InputDecoration(
              hintText: context.t(widget.plan == null && widget.healthSow == null
                  ? 'farmTaskTitlePlaceholder'
                  : 'taskTitlePlaceholder'),
            ),
            // A Health Assessment task may leave the title blank — it then
            // defaults to "Health Assessment - <sow tag>".
            validator: (v) =>
                (v == null || v.trim().isEmpty) && !_healthAssessment && !_heatCheck
                ? context.tRead('taskTitleRequired')
                : null,
          ),
          const SizedBox(height: 16),
          ],
          // Plain tasks here — vaccine, health, heat-check and farrowing
          // work is assigned on its own page (the guide links there).
          if (widget.plan == null && widget.healthSow == null) const TaskKindsGuide(),
          if (_category == TaskCategory.farrowing)
            Container(
              key: const Key('farrowingTaskHelp'),
              margin: const EdgeInsets.only(top: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(color: AppColors.blue50, borderRadius: BorderRadius.circular(10)),
              child: Text(context.t('farrowingTaskHelp'), style: const TextStyle(fontSize: 12, color: AppColors.blue800)),
            ),
          const SizedBox(height: 16),
          if (_isVaccination)
            VaxPlanTaskFields(
              sows: sows,
              caretakerName: (_) => _caretakerName,
              fixedCaretakerId: widget.chooseFrom == null ? _caretakerId : null,
              whoSlot: widget.chooseFrom == null
                  ? null
                  : Column(
                      key: const Key('vaxTaskWho'),
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TaskFormLabel(context.t('assignTo')),
                        const SizedBox(height: 6),
                        ProblemSpot(
                          on: _tried && _caretaker == null,
                          child: CaretakerAssigneeDropdown(
                            caretakers: widget.chooseFrom!,
                            value: _pickedId,
                            allowMe: false,
                            enabled: !_saving,
                            onChanged: (v) => setState(() => _pickedId = v),
                          ),
                        ),
                        FieldError(_tried && _caretaker == null ? context.t('chooseWhoDoesIt') : null),
                      ],
                    ),
              lockedPlan: widget.plan,
              stageOf: stageOf,
              sowId: _vaxSowId,
              plans: _plans,
              enabled: !_saving,
              error: _planError,
              onSowChange: (id) => setState(() => _vaxSowId = id),
              onPlansChange: (p) => _choosePlans(p, sows),
            )
          else if (_healthAssessment) ...[
            TaskFormLabel(context.t('relatedSowLabel')),
            const SizedBox(height: 6),
            HealthAssessmentSowSelect(
              sows: sows,
              caretakerId: _caretakerId,
              caretakerName: _caretakerName,
              value: _sowId,
              enabled: !_saving,
              // A sow with no breedings: her saved status decides.
              stageOf: (id) => breedingC.breedings.any((b) => b.sowId == id) ? stageOf(id) : null,
              dayOf: (id) => breedingC.initialised
                  ? assessmentDayOf([
                      for (final b in breedingC.breedings)
                        if (b.sowId == id) b,
                    ], todayString())
                  : null,
              onChanged: (v) => setState(() {
                _sowId = v;
                _healthTaskError = null;
              }),
            ),
          ]
          else if (_heatCheck) ...[
            TaskFormLabel(context.t('relatedSowLabel')),
            const SizedBox(height: 6),
            SowSingleSelect(
              key: const Key('heatCheckSowSelect'),
              sows: [
                for (final s in sows)
                  if (heatCheckSowIneligibility(s, _caretakerId, stageOf(s.id)) == null &&
                      context.watch<PregnancyCheckController?>()?.openTaskFor(s.id) == null)
                    s,
              ],
              value: _sowId,
              enabled: !_saving,
              stageOf: stageOf,
              onChanged: (v) => setState(() {
                _sowId = v;
                _healthTaskError = null;
                // Due on her window's first day.
                final b = v == null
                    ? null
                    : breedingC.breedings
                        .where((x) => x.sowId == v && !x.completed && x.pregnancyStatus == Breeding.statusPending)
                        .firstOrNull;
                if (b != null) {
                  final checks = context.read<PregnancyCheckController?>();
                  final w = nextCheckWindow(
                      b.breedingDate, attemptChecks(checks?.checks ?? const [], b.id, b.breedingDate), todayString());
                  _dueDate = w.from.compareTo(todayString()) > 0 ? w.from : todayString();
                }
              }),
            ),
            const SizedBox(height: 6),
            Text(context.t('heatCheckTaskHelp'), style: const TextStyle(fontSize: 12, color: AppColors.blue800)),
          ]
          else ...[
            TaskFormLabel(context.t('relatedSowsLabel'), optional: true),
            const SizedBox(height: 6),
            // Any sows of the farm — one task per sow, like the Tasks page.
            SowMultiSelect(
              key: const Key('caretakerTaskSows'),
              sows: sows,
              selectedIds: _sowIds,
              enabled: !_saving,
              caretakerId: _caretakerId,
              stageOf: stageOf,
              onChanged: (ids) => setState(() => _sowIds = ids),
            ),
          ],
          if (_healthTaskError != null) ...[
            const SizedBox(height: 6),
            Text(
              _healthTaskError!,
              style: const TextStyle(fontSize: 12, color: AppColors.red600),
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
              hintText: context.t(_heatCheck ? 'notePlaceholder' : 'addMoreDetailsPlaceholder'),
            ),
          ),
          if (_heatCheck || _healthAssessment) ...[
            const SizedBox(height: 12),
            AutoTaskName(
              autoName: context.t(_heatCheck ? 'heatCheckTaskDefaultTitle' : 'healthTaskDefaultTitle', {
                'sow': sows.where((s) => s.id == _sowId).map((s) => s.tagId).firstOrNull ?? '…',
              }),
              controller: _title,
              enabled: !_saving,
            ),
          ],
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _isVaccination
                    ? PlanDueDate(
                        label: context.t('dueDate'),
                        date: _plan?.scheduledDate,
                        count: _plans.length,
                      )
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
                  label: context.t('timeLabel'),
                  value: _dueTime,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueTime = v),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
          if (_healthAssessment && _sowId != null)
            if (healthAssessmentTaskError(context.read<TaskController>().activeSows, [_sowId!], _caretakerId)
                case final invalid?) ...[
              FieldNote(
                key: const Key('taskSowError'),
                tone: NoteTone.error,
                text: context.t(invalid.key, {'sow': invalid.sow}),
              ),
              const SizedBox(height: 8),
            ],
          if (!_isVaccination && _dueDate.compareTo(todayString()) < 0) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastDue'), tone: NoteTone.error, text: context.t('dueDateFromToday')),
          ],
          // Today, at a time that has already passed.
          if (!_isVaccination && isPastTimeToday(_dueDate, _dueTime)) ...[
            const SizedBox(height: 8),
            FieldNote(key: const Key('taskPastTime'), tone: NoteTone.error, text: context.t('pickLaterTime')),
          ],
          if (_manySows) ...[
            Text(
              context.t('taskEachSowNote', {'name': _caretakerName, 'n': _sowIds.length}),
              key: const Key('taskEachSowNote'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            const SizedBox(height: 8),
          ],
          StillNeeded(items: _stillNeeded(context), tried: _tried),
          PrimaryButton(
            label: _manyPlans
                ? context.t('vaxTaskCreateN', {'n': _plans.length})
                : _manySows
                ? context.t('vaxTaskCreateN', {'n': _sowIds.length})
                : context.t('createTaskForCaretaker'),
            loading: _saving,
            // Missing fields turn red on Create; a past date/time says why
            // right away.
            onPressed: (!_isVaccination && _dueDate.compareTo(todayString()) < 0) ||
                    (!_isVaccination && isPastTimeToday(_dueDate, _dueTime))
                ? null
                : _submit,
          ),
        ],
      ),
    );
  }
}

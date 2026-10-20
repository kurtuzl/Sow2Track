import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/health_assessment.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/task_controller.dart';
import '../../tasks/widgets/task_form_fields.dart';
import '../widgets/schedule_recheck.dart' show addDaysIso, recheckPresetDays;
import '../../shared/widgets/highlight_frame.dart';

/// "Plan check" / "Change" on a Health card: when, and who checks her — Me
/// or any active caretaker (no sow assignment). One Health Assessment task (assessing her completes it):
/// mine shows on my Tasks screen, the caretaker's on theirs. Same as Web's
/// `PlanHealthCheckModal`.
Future<void> openPlanHealthCheckSheet(
  BuildContext context, {
  required Sow sow,
  required List<Caretaker> caretakers,
  required Task? task,
  required String? riskLevel,
  required TaskController tasks,
}) {
  return showAppBottomSheet<void>(
    context,
    title: '${context.tRead('planCheckTitle')} · ${sow.tagId}',
    child: _PlanHealthCheck(sow: sow, caretakers: caretakers, task: task, riskLevel: riskLevel, tasks: tasks),
  );
}

class _PlanHealthCheck extends StatefulWidget {
  const _PlanHealthCheck({
    required this.sow,
    required this.caretakers,
    required this.task,
    required this.riskLevel,
    required this.tasks,
  });

  final Sow sow;
  final List<Caretaker> caretakers;
  final Task? task;
  final String? riskLevel;
  final TaskController tasks;

  @override
  State<_PlanHealthCheck> createState() => _PlanHealthCheckState();
}

class _PlanHealthCheckState extends State<_PlanHealthCheck> {
  final String _today = todayString();
  late String _dueDate;
  late String _dueTime;

  /// Today, at a time that has already passed: not allowed.
  bool get _pastTime => _dueDate == _today && _dueTime.compareTo(nowTimeString()) <= 0;
  // The caretaker picked, or null = Me.
  String? _who;
  bool _saving = false;

  /// Save was pressed: an empty date shows in red.
  bool _tried = false;

  @override
  void initState() {
    super.initState();
    final task = widget.task;
    // Needs Attention → tomorrow, Monitor → in 3 days, else today.
    final days = widget.riskLevel == HealthAssessment.riskHigh
        ? 1
        : widget.riskLevel == HealthAssessment.riskMedium
            ? 3
            : 0;
    _dueDate = task != null && task.dueDate.compareTo(_today) >= 0 ? task.dueDate : addDaysIso(_today, days);
    _dueTime = task != null && task.dueTime.isNotEmpty ? task.dueTime : '08:00';
    // Today and that time has passed: the next full hour instead.
    if (_dueDate == _today && _dueTime.compareTo(nowTimeString()) <= 0) _dueTime = nextFullHour();
    _who = task?.assignedTo;
  }

  /// Active caretakers (plus the task's current one).
  List<Caretaker> get _options => [
        for (final c in widget.caretakers)
          if (c.status == CaretakerStatus.active || c.id == widget.task?.assignedTo) c,
      ];

  Future<void> _save() async {
    if (_dueDate.isEmpty) {
      setState(() => _tried = true);
      return;
    }
    setState(() => _saving = true);
    final assignedTo = _who;
    final api = widget.tasks.taskApi;
    try {
      final task = widget.task;
      if (task != null) {
        await api.update(task.id, dueDate: _dueDate, dueTime: _dueTime, assignedTo: assignedTo);
      } else {
        await api.create(
          title: context.tRead('healthTaskDefaultTitle', {'sow': widget.sow.tagId}),
          description: '',
          category: 'health-monitoring',
          dueDate: _dueDate,
          dueTime: _dueTime,
          sowId: widget.sow.id,
          assignedTo: assignedTo,
          action: 'health_assessment',
        );
      }
      await Future.wait([
        widget.tasks.load(silent: true),
        widget.tasks.loadCaretakerManagement(silent: true),
      ]);
      if (!mounted) return;
      showSnack(context, context.tRead('planCheckSaved'));
      JustDone.mark([JustDone.sow(widget.sow.id)], context.tRead('flashSaved'));
      Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  Widget _pill(String label, bool selected, VoidCallback onTap, Key key) => InkWell(
        key: key,
        borderRadius: BorderRadius.circular(999),
        onTap: _saving ? null : onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          decoration: BoxDecoration(
            color: selected ? AppColors.emerald50 : AppColors.white,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: selected ? AppColors.emerald600 : AppColors.neutral300),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w500,
              color: selected ? AppColors.emerald700 : AppColors.neutral600,
            ),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    const heading = TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral800);
    final options = _options;
    return Column(
      key: const Key('planCheckForm'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.t('recheckWhenLabel'), style: heading),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final n in [0, ...recheckPresetDays])
              _pill(
                n == 0
                    ? context.t('planCheckToday')
                    : n == 1
                        ? context.t('recheckTomorrow')
                        : context.t('recheckInDays', {'n': n}),
                _dueDate == addDaysIso(_today, n),
                () => setState(() {
                  _dueDate = addDaysIso(_today, n);
                  if (n == 0 && _dueTime.compareTo(nowTimeString()) <= 0) _dueTime = nextFullHour();
                }),
                Key('planCheckPreset-$n'),
              ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: DateField(
                label: context.t('recheckDateLabel'),
                value: _dueDate,
                minDate: _today,
                enabled: !_saving,
                onChanged: (v) => setState(() => _dueDate = v),
                errorText: _tried && _dueDate.isEmpty ? context.t('pickDate') : null,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: TimeField(
                label: context.t('recheckTimeLabel'),
                value: _dueTime,
                enabled: !_saving,
                onChanged: (v) => setState(() => _dueTime = v),
              ),
            ),
          ],
        ),
        if (_pastTime) ...[
          const SizedBox(height: 6),
          Text(
            context.t('pickLaterTime'),
            key: const Key('planCheckPastTime'),
            style: const TextStyle(fontSize: 12, color: AppColors.red600),
          ),
        ],
        const SizedBox(height: 20),
        Text(context.t('planCheckWhoLabel'), style: heading),
        const SizedBox(height: 8),
        CaretakerAssigneeDropdown(
          caretakers: options,
          value: _who,
          enabled: !_saving,
          onChanged: (v) => setState(() => _who = v),
        ),
        if (options.isEmpty) ...[
          const SizedBox(height: 6),
          Text(
            context.t('recheckNoCaretakerMeOnly'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ],
        const SizedBox(height: 24),
        FilledButton(
          key: const Key('planCheckSave'),
          onPressed: _saving || _pastTime ? null : _save,
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.emerald600,
            minimumSize: const Size.fromHeight(48),
          ),
          child: Text(_saving ? context.t('savingEllipsis') : context.t('save')),
        ),
      ],
    );
  }
}

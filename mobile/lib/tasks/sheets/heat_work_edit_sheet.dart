import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/owner_work.dart';
import '../../core/pregnancy_check.dart';
import '../../pregnancy_check/heat_task_title.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/task_controller.dart';
import '../widgets/task_form_fields.dart';

/// ✏️ on my own heat check (Tasks screen) — the same layout as Edit Health
/// Assessment Task: the sow (fixed), who will do it, when. Its window is
/// fixed by her cycle; "Me" keeps it here, the caretaker you pick (any
/// active one — no sow assignment) gets a Heat Check task due on the day you
/// pick. Same as Web's `HeatWorkEditModal`.
Future<void> openHeatWorkEditSheet(
  BuildContext context, {
  required HeatWork work,
  required List<Caretaker> caretakers,
  required TaskController tasks,
}) {
  final round = context.tRead(work.heat.round == 1 ? 'heatRowFirst' : 'heatRowSecond');
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('editItemTitle', {'name': round}),
    child: _HeatWorkEdit(work: work, caretakers: caretakers, tasks: tasks),
  );
}

class _HeatWorkEdit extends StatefulWidget {
  const _HeatWorkEdit({required this.work, required this.caretakers, required this.tasks});

  final HeatWork work;
  final List<Caretaker> caretakers;
  final TaskController tasks;

  @override
  State<_HeatWorkEdit> createState() => _HeatWorkEditState();
}

class _HeatWorkEditState extends State<_HeatWorkEdit> {
  final String _today = todayString();
  // The caretaker picked, or null = Me.
  String? _who;
  late String _dueDate;
  String _dueTime = heatCheckTimeOf(null);

  /// Giving it, for today at a time that has already passed: not allowed.
  bool get _pastTime => _picked != null && isPastTimeToday(_dueDate, _dueTime);
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final from = widget.work.heat.from;
    _dueDate = from.compareTo(_today) > 0 ? from : _today;
    if (isPastTimeToday(_dueDate, _dueTime)) _dueTime = nextFullHour();
  }

  Future<void> _save() async {
    final caretaker = _picked;
    // "Me": it's already yours — nothing to save.
    if (caretaker == null) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _saving = true);
    final heat = widget.work.heat;
    try {
      await widget.tasks.taskApi.create(
        title: heatTaskTitle(context, heat.sowNumber, heat.round),
        description: '',
        category: 'heat-check',
        dueDate: _dueDate,
        dueTime: _dueTime,
        sowId: heat.sowId,
        assignedTo: caretaker.id,
        action: Task.heatCheckAction,
      );
      await widget.tasks.loadCaretakerManagement(silent: true);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('heatCheckTaskCreated'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  Caretaker? get _picked {
    for (final c in widget.caretakers) {
      if (c.id == _who && c.status == CaretakerStatus.active) return c;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    const label = TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral700);
    final heat = widget.work.heat;
    final caretaker = _picked;
    final anyCaretaker = widget.caretakers.any((c) => c.status == CaretakerStatus.active);
    String short(String d) => context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    return Column(
      key: const Key('heatWorkEdit'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.t('taskSowLabel'), style: label),
        const SizedBox(height: 4),
        Text(
          '${heat.sowNumber} · ${context.t('heatCheckDayLine', {'day': checkDayOf(widget.work.breeding.breedingDate, _today)})}',
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900),
        ),
        const SizedBox(height: 16),
        Text(context.t('heatWhoLabel'), style: label),
        const SizedBox(height: 8),
        CaretakerAssigneeDropdown(
          caretakers: widget.caretakers,
          value: _who,
          enabled: !_saving,
          onChanged: (v) => setState(() => _who = v),
        ),
        if (!anyCaretaker) ...[
          const SizedBox(height: 6),
          Text(context.t('heatNoCaretakerNote'), style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        ],
        const SizedBox(height: 16),
        Text(context.t('heatWhenLabel'), style: label),
        const SizedBox(height: 4),
        Text(
          context.t('workCheckAnyDay', {'from': short(heat.from), 'to': short(heat.to)}),
          key: const Key('heatWorkWindow'),
          style: const TextStyle(fontSize: 14, color: AppColors.neutral800),
        ),
        const SizedBox(height: 2),
        Text(context.t('heatWindowFixedNote'), style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        if (caretaker != null) ...[
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: DateField(
                  label: context.t('heatDueForCaretaker', {'name': caretaker.name}),
                  value: _dueDate,
                  minDate: _today,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueDate = v),
                ),
              ),
              const SizedBox(width: 12),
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
          if (_pastTime)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                context.t('pickLaterTime'),
                key: const Key('taskPastTime'),
                style: const TextStyle(fontSize: 12, color: AppColors.red600),
              ),
            ),
        ],
        const SizedBox(height: 24),
        FilledButton(
          key: const Key('heatWorkSave'),
          onPressed: _saving || _pastTime ? null : _save,
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.emerald600,
            minimumSize: const Size.fromHeight(48),
          ),
          child: Text(_saving ? context.t('savingEllipsis') : context.t('saveChanges')),
        ),
      ],
    );
  }
}

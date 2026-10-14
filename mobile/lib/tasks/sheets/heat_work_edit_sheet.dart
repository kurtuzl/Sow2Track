import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/owner_work.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/task_controller.dart';

/// ✏️ on my own heat check (Tasks screen) — the same layout as Edit Health
/// Assessment Task: the sow (fixed), who will do it, when. Its window is
/// fixed by her cycle; "Me" keeps it here, her caretaker gets a Heat Check
/// task due on the day you pick. Same as Web's `HeatWorkEditModal`.
Future<void> openHeatWorkEditSheet(
  BuildContext context, {
  required HeatWork work,
  required Caretaker? caretaker,
  required TaskController tasks,
}) {
  final round = context.tRead(work.heat.round == 1 ? 'heatRowFirst' : 'heatRowSecond');
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('editItemTitle', {'name': round}),
    child: _HeatWorkEdit(work: work, caretaker: caretaker, tasks: tasks),
  );
}

class _HeatWorkEdit extends StatefulWidget {
  const _HeatWorkEdit({required this.work, required this.caretaker, required this.tasks});

  final HeatWork work;
  final Caretaker? caretaker;
  final TaskController tasks;

  @override
  State<_HeatWorkEdit> createState() => _HeatWorkEditState();
}

class _HeatWorkEditState extends State<_HeatWorkEdit> {
  final String _today = todayString();
  String _who = 'me';
  late String _dueDate;
  String _dueTime = heatCheckTimeOf(null);
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final from = widget.work.heat.from;
    _dueDate = from.compareTo(_today) > 0 ? from : _today;
  }

  Future<void> _save() async {
    final caretaker = widget.caretaker;
    // "Me": it's already yours — nothing to save.
    if (_who == 'me' || caretaker == null) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _saving = true);
    final heat = widget.work.heat;
    try {
      await widget.tasks.taskApi.create(
        title: context.tRead('heatCheckTaskDefaultTitle', {'sow': heat.sowNumber}),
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

  Widget _choice(String value, String label) {
    final on = _who == value;
    return InkWell(
      key: Key('heatWorkWho-$value'),
      onTap: _saving ? null : () => setState(() => _who = value),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: on ? AppColors.emerald50 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: on ? AppColors.emerald600 : AppColors.neutral200, width: 2),
        ),
        child: Text(label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: on ? AppColors.emerald800 : AppColors.neutral700,
            )),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    const label = TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral700);
    final heat = widget.work.heat;
    final caretaker = widget.caretaker;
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
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (caretaker != null) _choice('caretaker', context.t('heatWhoHer', {'name': caretaker.name})),
            _choice('me', context.t('taskWhoMe')),
          ],
        ),
        if (caretaker == null) ...[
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
        if (_who == 'caretaker' && caretaker != null) ...[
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
        ],
        const SizedBox(height: 24),
        FilledButton(
          key: const Key('heatWorkSave'),
          onPressed: _saving ? null : _save,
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

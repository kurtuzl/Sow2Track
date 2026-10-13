import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../state/task_controller.dart';
import '../widgets/auto_task_name.dart';

/// Edit a Heat Check / Health Assessment task — only what can change: who
/// does it, when, a note and its name. The sow and the kind of task stay
/// (another sow is a new task). Same as Web.
class SowTaskEditForm extends StatefulWidget {
  const SowTaskEditForm({super.key, required this.task});

  final Task task;

  @override
  State<SowTaskEditForm> createState() => _SowTaskEditFormState();
}

class _SowTaskEditFormState extends State<SowTaskEditForm> {
  late final _title = TextEditingController(text: widget.task.title);
  late final _note = TextEditingController(text: widget.task.description);
  late String _dueDate = widget.task.dueDate;
  late String _dueTime = widget.task.dueTime.isEmpty ? heatCheckTimeOf(null) : widget.task.dueTime;
  late String? _assignedTo = widget.task.assignedTo;
  bool _saving = false;

  bool get _heat => widget.task.isHeatCheck;

  @override
  void dispose() {
    _title.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _save(String autoName) async {
    setState(() => _saving = true);
    try {
      await context.read<TaskController>().updateTask(
            widget.task.id,
            title: _title.text.trim().isEmpty ? autoName : _title.text.trim(),
            dueDate: _dueDate,
            dueTime: _dueTime,
            category: widget.task.category,
            description: _note.text,
            sowId: widget.task.sowId,
            assignedTo: _assignedTo,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('taskUpdatedSuccess'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  Widget _who(String key, String? value, String label) {
    final on = _assignedTo == value;
    return Expanded(
      child: InkWell(
        key: Key(key),
        onTap: _saving ? null : () => setState(() => _assignedTo = value),
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          decoration: BoxDecoration(
            color: on ? AppColors.emerald50 : AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: on ? AppColors.emerald600 : AppColors.neutral200, width: 2),
          ),
          child: Text(label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w500,
                color: on ? AppColors.emerald800 : AppColors.neutral700,
              )),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final taskC = context.watch<TaskController>();
    final sow = taskC.sowById(widget.task.sowId);
    Caretaker? caretaker;
    final ct = context.watch<CaretakerController>().byId(sow?.assignedTo);
    if (ct != null && ct.status == CaretakerStatus.active) caretaker = ct;
    final autoName = context.t(_heat ? 'heatCheckTaskDefaultTitle' : 'healthTaskDefaultTitle', {'sow': sow?.tagId ?? ''});
    // Her caretaker or you — the Owner can do any sow's check or assessment.

    // Heat Check: her check window, for the hint and the warning.
    ({int round, String from, String to})? window;
    int? day;
    if (_heat) {
      final checks = watchPregnancyChecks<PregnancyCheckController>(context);
      final b = context
          .watch<BreedingController>()
          .breedings
          .where((x) => x.sowId == widget.task.sowId && !x.completed && x.pregnancyStatus == Breeding.statusPending)
          .firstOrNull;
      if (b != null) {
        final today = todayString();
        window = nextCheckWindow(b.breedingDate, attemptChecks(checks?.checks ?? const [], b.id, b.breedingDate), today);
        day = checkDayOf(b.breedingDate, today);
      }
    }
    String short(String d) => context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    final outside = window != null && (_dueDate.compareTo(window.from) < 0 || _dueDate.compareTo(window.to) > 0);
    const label = TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral700);
    const hint = TextStyle(fontSize: 12, color: AppColors.neutral500);

    return Column(
      key: const Key('sowTaskEdit'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.t('taskSowLabel'), style: label),
        const SizedBox(height: 4),
        Text(
          '${sow?.tagId ?? '—'}${day == null ? '' : ' · ${context.t('heatCheckDayLine', {'day': day})}'}',
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.neutral900),
        ),
        Text(context.t('taskSowLockedNote'), style: hint),
        const SizedBox(height: 16),
        Text(context.t('heatWhoLabel'), style: label),
        const SizedBox(height: 6),
        Row(
          children: [
            if (caretaker != null) _who('editWho-${caretaker.id}', caretaker.id, context.t('heatWhoHer', {'name': caretaker.name})),
            if (caretaker != null) const SizedBox(width: 8),
            _who('editWho-me', null, context.t('taskWhoMe')),
          ],
        ),
        if (caretaker == null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(context.t('heatCheckNoCaretaker'), style: hint)),
        const SizedBox(height: 16),
        Text(context.t('heatWhenLabel'), style: label),
        const SizedBox(height: 6),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: DateField(
                label: context.t('dueDate'),
                value: _dueDate,
                minDate: todayString(),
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
        if (window != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(context.t('heatWindowShort', {'from': short(window.from), 'to': short(window.to)}), style: hint),
          ),
        if (outside)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              context.t('heatOutsideWindow', {'from': short(window.from), 'to': short(window.to)}),
              key: const Key('editOutsideWindow'),
              style: const TextStyle(fontSize: 12, color: AppColors.amber700),
            ),
          ),
        const SizedBox(height: 16),
        TextFormField(
          controller: _note,
          enabled: !_saving,
          maxLines: 2,
          decoration: InputDecoration(labelText: context.t('noteOptional'), hintText: context.t('notePlaceholder')),
        ),
        const SizedBox(height: 12),
        AutoTaskName(autoName: autoName, controller: _title, enabled: !_saving),
        const SizedBox(height: 20),
        PrimaryButton(label: context.t('saveChanges'), loading: _saving, onPressed: () => _save(autoName)),
      ],
    );
  }
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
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
import '../../pregnancy_check/heat_task_title.dart';
import '../../pregnancy_check/assign_heat_check_sheet.dart' show HeatRoundBox;
import '../widgets/task_form_fields.dart';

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
  late String _dueTime = widget.task.dueTime.isEmpty
      ? heatCheckTimeOf(null)
      : widget.task.dueTime;

  /// A changed date / time: not today at a time that has already passed.
  bool get _pastTime =>
      (_dueDate != widget.task.dueDate ||
          _dueTime !=
              (widget.task.dueTime.isEmpty
                  ? heatCheckTimeOf(null)
                  : widget.task.dueTime)) &&
      isPastTimeToday(_dueDate, _dueTime);
  late String? _assignedTo = widget.task.assignedTo;
  bool _saving = false;

  bool get _heat => widget.task.isHeatCheck;

  bool _nameChecked = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // An automatic heat check name (the old "Heat check - Bella", or "1st /
    // 2nd …") stays automatic — it follows the date; a typed name is kept.
    if (_nameChecked || !_heat) return;
    _nameChecked = true;
    final tag =
        context.read<TaskController>().sowById(widget.task.sowId)?.tagId ?? '';
    final automatic = [
      context.tRead('heatCheckTaskDefaultTitle', {'sow': tag}),
      heatTaskTitle(context, tag, 1),
      heatTaskTitle(context, tag, 2),
    ];
    if (automatic.contains(widget.task.title)) _title.text = '';
  }

  @override
  void dispose() {
    _title.dispose();
    _note.dispose();
    super.dispose();
  }

  /// "Also give the 2nd heat check" ticked (Edit, the other one still open).
  bool _alsoOther = false;

  Future<void> _save(String autoName, ({int round, String from})? other) async {
    setState(() => _saving = true);
    try {
      final tasks = context.read<TaskController>();
      // Its name now, before the await.
      final otherTitle = other == null
          ? null
          : heatTaskTitle(
              context,
              tasks.sowById(widget.task.sowId)?.tagId ?? '',
              other.round,
            );
      await tasks.updateTask(
        widget.task.id,
        title: _title.text.trim().isEmpty ? autoName : _title.text.trim(),
        dueDate: _dueDate,
        dueTime: _dueTime,
        category: widget.task.category,
        description: _note.text,
        sowId: widget.task.sowId,
        assignedTo: _assignedTo,
      );
      if (other != null && otherTitle != null) {
        final today = todayString();
        await tasks.createTasks(
          title: otherTitle,
          dueDate: other.from.compareTo(today) > 0 ? other.from : today,
          dueTime: _dueTime,
          category: TaskCategory.heatCheck,
          sowIds: [widget.task.sowId!],
          assignedTo: _assignedTo,
          action: Task.heatCheckAction,
        );
      }
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('taskUpdatedSuccess'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final taskC = context.watch<TaskController>();
    final sow = taskC.sowById(widget.task.sowId);
    final caretakers = context.watch<CaretakerController>().caretakers;
    // A heat check's automatic name says which one ("1st heat check -
    // Bella"), by the day it's due.
    final bredOn = _heat
        ? context
              .watch<BreedingController>()
              .breedings
              .where(
                (x) =>
                    x.sowId == widget.task.sowId &&
                    !x.completed &&
                    x.pregnancyStatus == Breeding.statusPending,
              )
              .firstOrNull
              ?.breedingDate
        : null;
    final autoName = _heat
        ? heatTaskTitle(
            context,
            sow?.tagId ?? '',
            bredOn == null ? 1 : heatRoundOfDue(bredOn, _dueDate),
          )
        : context.t('healthTaskDefaultTitle', {'sow': sow?.tagId ?? ''});
    // Me or any active caretaker (no sow assignment).

    // Heat Check: her two heat checks — each window, whether it can still be
    // picked (not passed, not done), and who already has a task for it
    // (another task); the one picked gives the hint and the warning.
    ({int round, String from, String to})? window;
    int? day;
    final rounds =
        <({int round, String from, String to, bool closed, String? takenBy})>[];
    final today = todayString();
    if (_heat) {
      final checks = watchPregnancyChecks<PregnancyCheckController>(context);
      final b = context
          .watch<BreedingController>()
          .breedings
          .where(
            (x) =>
                x.sowId == widget.task.sowId &&
                !x.completed &&
                x.pregnancyStatus == Breeding.statusPending,
          )
          .firstOrNull;
      if (b != null) {
        final status = statusOfChecks(
          b.breedingDate,
          attemptChecks(checks?.checks ?? const [], b.id, b.breedingDate),
          today,
        );
        final ended = const [
          'heat-seen',
          'scan-pregnant',
          'no-return',
        ].contains(status.phase);
        final others = [
          for (final o
              in checks?.openTasksFor(widget.task.sowId!) ??
                  const <OpenHeatTask>[])
            if (o.taskId != widget.task.id) o,
        ];
        for (final r in const [1, 2]) {
          final w = r == 1 ? status.windows.first : status.windows.second;
          final done = r == 1
              ? !(status.phase == 'before-first' || status.phase == 'first-due')
              : ended;
          final other = others.where((o) => o.round == r).firstOrNull;
          rounds.add((
            round: r,
            from: w.from,
            to: w.to,
            closed: done || w.to.compareTo(today) < 0,
            // '' = the Owner's own task.
            takenBy: other == null
                ? null
                : (other.assignedTo != null ? (other.assigneeName ?? '—') : ''),
          ));
        }
        final picked = rounds.firstWhere(
          (r) => r.round == heatRoundOfDue(b.breedingDate, _dueDate),
        );
        window = (round: picked.round, from: picked.from, to: picked.to);
        day = checkDayOf(b.breedingDate, today);
      }
    }
    // The other heat check, while it's still open (not passed, not done, no
    // task): "Also give …" makes its task on Save, for the same person.
    final otherRound = rounds
        .where(
          (r) => r.round != window?.round && !r.closed && r.takenBy == null,
        )
        .firstOrNull;
    String short(String d) =>
        context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    final outside =
        window != null &&
        (_dueDate.compareTo(window.from) < 0 ||
            _dueDate.compareTo(window.to) > 0);
    const label = TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w500,
      color: AppColors.neutral700,
    );
    const hint = TextStyle(fontSize: 12, color: AppColors.neutral500);

    return Column(
      key: const Key('sowTaskEdit'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.t('taskSowLabel'), style: label),
        const SizedBox(height: 4),
        Text(
          '${sow?.tagId ?? '—'}${day == null ? '' : ' · ${context.t('heatCheckDayLine', {'day': day})}'}',
          style: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral900,
          ),
        ),
        Text(context.t('taskSowLockedNote'), style: hint),
        if (rounds.isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(context.t('editHeatWhich'), style: label),
          const SizedBox(height: 6),
          for (final r in rounds) ...[
            () {
              final on = r.round == window?.round;
              final can = on || (!r.closed && r.takenBy == null);
              return HeatRoundBox(
                key: Key('sowTaskRound-${r.round}'),
                radio: true,
                title: context.t(
                  r.round == 2 ? 'heatRowSecond' : 'heatRowFirst',
                ),
                line: r.takenBy != null && !on
                    ? context.t('assignHeatHasTask', {
                        'name': r.takenBy!.isEmpty
                            ? context.t('heatTaskYou')
                            : r.takenBy!,
                      })
                    : r.closed && !on
                    ? context.t('assignHeatPassed')
                    : '${short(r.from)} – ${short(r.to)}',
                enabled: can && !_saving,
                checked: on,
                onChanged: (_) => setState(
                  () => _dueDate = r.from.compareTo(today) > 0 ? r.from : today,
                ),
              );
            }(),
            const SizedBox(height: 8),
          ],
          if (otherRound != null && _assignedTo != null)
            InkWell(
              key: const Key('sowTaskAlso'),
              onTap: _saving
                  ? null
                  : () => setState(() => _alsoOther = !_alsoOther),
              child: Row(
                children: [
                  Checkbox(
                    value: _alsoOther,
                    onChanged: _saving
                        ? null
                        : (v) => setState(() => _alsoOther = v ?? false),
                    activeColor: AppColors.emerald600,
                  ),
                  Expanded(
                    child: Text(
                      '${context.t('editHeatAlsoTo', {'name': caretakers.where((c) => c.id == _assignedTo).firstOrNull?.name ?? '—', 'round': context.t(otherRound.round == 2 ? 'heatRowSecond' : 'heatRowFirst')})}'
                      ' (${short(otherRound.from)} – ${short(otherRound.to)})',
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.neutral700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
        const SizedBox(height: 16),
        Text(context.t('heatWhoLabel'), style: label),
        const SizedBox(height: 6),
        // A heat check: you check her by default — only caretakers to give
        // it to, and "Take it back". Same as Web.
        CaretakerAssigneeDropdown(
          caretakers: caretakers,
          value: _assignedTo,
          enabled: !_saving,
          allowMe: !_heat,
          onChanged: (v) => setState(() => _assignedTo = v),
        ),
        if (_heat)
          _assignedTo != null
              ? Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    key: const Key('sowTaskTakeBack'),
                    onPressed: _saving
                        ? null
                        : () => setState(() {
                            _assignedTo = null;
                            _alsoOther = false;
                          }),
                    child: Text(context.t('heatTakeBackLink')),
                  ),
                )
              : Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                    context.t('heatYouCheckDefault'),
                    key: const Key('sowTaskYouDefault'),
                    style: hint,
                  ),
                ),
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
            child: Text(
              context.t('heatWindowShort', {
                'from': short(window.from),
                'to': short(window.to),
              }),
              style: hint,
            ),
          ),
        if (outside)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              context.t('heatOutsideWindow', {
                'from': short(window.from),
                'to': short(window.to),
              }),
              key: const Key('editOutsideWindow'),
              style: const TextStyle(fontSize: 12, color: AppColors.amber700),
            ),
          ),
        if (_pastTime)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              context.t('pickLaterTime'),
              key: const Key('taskPastTime'),
              style: const TextStyle(fontSize: 12, color: AppColors.red600),
            ),
          ),
        const SizedBox(height: 16),
        // Label above, text-sm box — same as Web.
        Text(
          context.t('noteOptional'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        TextFormField(
          controller: _note,
          enabled: !_saving,
          maxLines: 2,
          style: const TextStyle(fontSize: 14, color: AppColors.neutral900),
          decoration: InputDecoration(
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 12,
            ),
            hintText: context.t('notePlaceholder'),
            hintStyle: const TextStyle(
              fontSize: 14,
              color: AppColors.neutral400,
            ),
          ),
        ),
        const SizedBox(height: 12),
        AutoTaskName(autoName: autoName, controller: _title, enabled: !_saving),
        const SizedBox(height: 20),
        PrimaryButton(
          label: context.t('saveChanges'),
          loading: _saving,
          onPressed: _pastTime
              ? null
              : () => _save(
                  autoName,
                  _alsoOther && otherRound != null && _assignedTo != null
                      ? (round: otherRound.round, from: otherRound.from)
                      : null,
                ),
        ),
      ],
    );
  }
}

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../models/caretaker.dart';
import '../models/task.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/snack.dart';
import '../state/caretaker_controller.dart';
import '../state/pregnancy_check_controller.dart';
import '../state/task_controller.dart';
import '../tasks/widgets/task_form_fields.dart';
import '../shared/widgets/highlight_frame.dart';
import 'heat_task_title.dart';

/// "Give to caretaker" (Owner): the caretaker you pick (any active one — no
/// sow assignment) gets the 1st heat check, the 2nd, or both — one task each
/// ("1st heat check - Bella"), due on its window's first day. Nobody chosen =
/// the Owner checks her (already on their Tasks screen), so there's no "Me"
/// here. Recording that heat check completes its task. Same as Web.
Future<void> openAssignHeatCheckSheet(
  BuildContext context, {
  required Breeding breeding,
  required List<PregnancyCheck> checks,
}) => showAppBottomSheet<void>(
  context,
  title: '${context.tRead('assignHeatCheck')} · ${breeding.sowNumber}',
  child: _AssignHeatCheck(breeding: breeding, checks: checks),
);

class _AssignHeatCheck extends StatefulWidget {
  const _AssignHeatCheck({required this.breeding, required this.checks});

  final Breeding breeding;
  final List<PregnancyCheck> checks;

  @override
  State<_AssignHeatCheck> createState() => _AssignHeatCheckState();
}

/// One heat check in the sheet: its window, its task (if given already), and
/// whether it can still be given.
typedef _Round = ({
  int round,
  String from,
  String to,
  OpenHeatTask? task,
  bool open,
  bool passed,
});

class _AssignHeatCheckState extends State<_AssignHeatCheck> {
  // The caretaker picked (one caretaker on the farm: them).
  String? _pickedId;
  bool _saving = false;
  bool _showPickOne = false;
  late final List<_Round> _rounds;
  // Both ticked when both can be given.
  late final Set<int> _picked;

  @override
  void initState() {
    super.initState();
    final today = todayString();
    final b = widget.breeding;
    final status = statusOfChecks(
      b.breedingDate,
      attemptChecks(widget.checks, b.id, b.breedingDate),
      today,
    );
    final open =
        context.read<PregnancyCheckController?>()?.openTasksFor(b.sowId) ??
        const <OpenHeatTask>[];
    final ended = const [
      'heat-seen',
      'scan-pregnant',
      'no-return',
    ].contains(status.phase);
    _rounds = [
      for (final round in const [1, 2])
        () {
          final w = round == 1 ? status.windows.first : status.windows.second;
          final task = open.where((o) => o.round == round).firstOrNull;
          final done = round == 1
              ? !(status.phase == 'before-first' || status.phase == 'first-due')
              : ended;
          final passed = w.to.compareTo(today) < 0 || done;
          return (
            round: round,
            from: w.from,
            to: w.to,
            task: task,
            open: task == null && !passed,
            passed: passed,
          );
        }(),
    ];
    _picked = {
      for (final r in _rounds)
        if (r.open) r.round,
    };
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
    });
  }

  Future<void> _create(Caretaker caretaker) async {
    if (_picked.isEmpty) {
      setState(() => _showPickOne = true);
      return;
    }
    setState(() => _saving = true);
    final tasks = context.read<TaskController>();
    final time = heatCheckTimeOf(
      context.read<PregnancyCheckController?>()?.reminderHour,
    );
    final today = todayString();
    try {
      // One task per heat check picked, due on its window's first day.
      for (final r in _rounds) {
        if (!r.open || !_picked.contains(r.round)) continue;
        await tasks.createTasks(
          title: heatTaskTitle(context, widget.breeding.sowNumber, r.round),
          dueDate: r.from.compareTo(today) > 0 ? r.from : today,
          // The farm's Heat Check Time (Settings).
          dueTime: time,
          category: TaskCategory.heatCheck,
          sowIds: [widget.breeding.sowId],
          assignedTo: caretaker.id,
          action: Task.heatCheckAction,
        );
        if (!mounted) return;
      }
      await context.read<PregnancyCheckController?>()?.ensureLoaded(
        force: true,
      );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('heatCheckTaskCreated'));
      JustDone.mark([
        JustDone.sow(widget.breeding.sowId),
      ], context.tRead('flashAssigned'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final caretakers = context.watch<CaretakerController>();
    final all = [
      for (final c in caretakers.caretakers)
        if (c.status == CaretakerStatus.active) c,
    ];
    final active =
        all.where((c) => c.id == _pickedId).firstOrNull ??
        (all.length == 1 ? all.first : null);

    return Column(
      key: const Key('assignHeatCheckForm'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('recheckWhoLabel'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral800,
          ),
        ),
        const SizedBox(height: 8),
        if (all.isNotEmpty)
          KeyedSubtree(
            key: const Key('assignHeatCaretaker'),
            child: CaretakerAssigneeDropdown(
              caretakers: all,
              value: active?.id,
              allowMe: false,
              enabled: !_saving,
              onChanged: (v) => setState(() => _pickedId = v),
            ),
          )
        else if (caretakers.initialised)
          Text(
            context.t('heatNoCaretakerNote'),
            key: const Key('assignHeatNoCaretaker'),
            style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
          ),
        const SizedBox(height: 16),
        Text(
          context.t('assignHeatWhich'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral800,
          ),
        ),
        const SizedBox(height: 8),
        for (final r in _rounds) ...[
          HeatRoundBox(
            key: Key('assignHeatRound-${r.round}'),
            title: context.t(r.round == 2 ? 'heatRowSecond' : 'heatRowFirst'),
            line: r.task != null
                ? context.t('assignHeatHasTask', {
                    'name': r.task!.assignedTo != null
                        ? (r.task!.assigneeName ?? '—')
                        : context.t('heatTaskYou'),
                  })
                : r.passed
                ? context.t('assignHeatPassed')
                : '${_short(context, r.from)} – ${_short(context, r.to)}',
            enabled: r.open && !_saving,
            checked: r.open && _picked.contains(r.round),
            onChanged: (v) => setState(() {
              v ? _picked.add(r.round) : _picked.remove(r.round);
              _showPickOne = false;
            }),
          ),
          const SizedBox(height: 8),
        ],
        if (_showPickOne)
          Text(
            context.t('assignHeatPickOne'),
            key: const Key('assignHeatPickOne'),
            style: const TextStyle(fontSize: 12, color: AppColors.red600),
          ),
        const SizedBox(height: 8),
        Text(
          context.t('heatCheckTaskHelp'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
        const SizedBox(height: 16),
        ElevatedButton(
          key: const Key('createHeatCheckTask'),
          style: ElevatedButton.styleFrom(
            minimumSize: const Size.fromHeight(48),
          ),
          onPressed: _saving || active == null || !_rounds.any((r) => r.open)
              ? null
              : () => _create(active),
          child: Text(context.t('heatWhoChoose')),
        ),
      ],
    );
  }

  /// "Nov 16" — the year left out.
  static String _short(BuildContext context, String date) =>
      context.fmtDate(date).replaceFirst(RegExp(r',? \d{4}$'), '');
}

/// One heat check: its name, then its window (or why it can't be picked) —
/// a tick box (Give to caretaker: one or both) or a choice ([radio]: Edit,
/// one of the two). Same as Web.
class HeatRoundBox extends StatelessWidget {
  const HeatRoundBox({
    super.key,
    required this.title,
    required this.line,
    required this.enabled,
    required this.checked,
    required this.onChanged,
    this.radio = false,
  });

  final String title;
  final String line;
  final bool enabled;
  final bool checked;
  final ValueChanged<bool> onChanged;
  final bool radio;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: radio && checked
          ? AppColors.emerald50
          : enabled
          ? AppColors.white
          : AppColors.neutral50,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: radio && checked
              ? AppColors.emerald500
              : enabled
              ? AppColors.neutral200
              : AppColors.neutral100,
        ),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: enabled ? () => onChanged(!checked) : null,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
          child: Row(
            children: [
              if (radio)
                Icon(
                  checked
                      ? Icons.radio_button_checked
                      : Icons.radio_button_unchecked,
                  size: 22,
                  color: checked
                      ? AppColors.emerald600
                      : enabled
                      ? AppColors.neutral400
                      : AppColors.neutral200,
                )
              else
                Checkbox(
                  value: checked,
                  onChanged: enabled ? (v) => onChanged(v ?? false) : null,
                  activeColor: AppColors.emerald600,
                ),
              const SizedBox(width: 4),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: enabled
                            ? AppColors.neutral900
                            : AppColors.neutral400,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      line,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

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
import '../shared/widgets/date_field.dart';
import '../shared/widgets/snack.dart';
import '../state/caretaker_controller.dart';
import '../state/pregnancy_check_controller.dart';
import '../state/task_controller.dart';

/// "Assign heat check" (Owner): a Heat Check task for the sow's caretaker or
/// the Owner's own, due on the next window's first day. Recording the check
/// completes it. Same as Web.
Future<void> openAssignHeatCheckSheet(
  BuildContext context, {
  required Breeding breeding,
  required String? sowCaretakerId,
  required List<PregnancyCheck> checks,
}) =>
    showAppBottomSheet<void>(
      context,
      title: '${context.tRead('assignHeatCheck')} · ${breeding.sowNumber}',
      child: _AssignHeatCheck(breeding: breeding, sowCaretakerId: sowCaretakerId, checks: checks),
    );

class _AssignHeatCheck extends StatefulWidget {
  const _AssignHeatCheck({required this.breeding, required this.sowCaretakerId, required this.checks});

  final Breeding breeding;
  final String? sowCaretakerId;
  final List<PregnancyCheck> checks;

  @override
  State<_AssignHeatCheck> createState() => _AssignHeatCheckState();
}

class _AssignHeatCheckState extends State<_AssignHeatCheck> {
  String _who = 'caretaker';
  late String _dueDate;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final today = todayString();
    final status = statusOfChecks(
      widget.breeding.breedingDate,
      attemptChecks(widget.checks, widget.breeding.id, widget.breeding.breedingDate),
      today,
    );
    final next = status.phase == 'before-first' || status.phase == 'first-due'
        ? status.windows.first
        : status.windows.second;
    _dueDate = next.from.compareTo(today) > 0 ? next.from : today;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
    });
  }

  Future<void> _create(Caretaker? caretaker) async {
    setState(() => _saving = true);
    try {
      await context.read<TaskController>().createTasks(
            title: context.tRead('heatCheckTaskDefaultTitle', {'sow': widget.breeding.sowNumber}),
            dueDate: _dueDate,
            // The farm's Heat Check Time (Settings).
            dueTime: heatCheckTimeOf(context.read<PregnancyCheckController?>()?.reminderHour),
            category: TaskCategory.heatCheck,
            sowIds: [widget.breeding.sowId],
            assignedTo: _who == 'caretaker' ? caretaker?.id : null,
            action: Task.heatCheckAction,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('heatCheckTaskCreated'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  Widget _choice(String key, String value, String label, String current) => Expanded(
        child: InkWell(
          key: Key(key),
          onTap: () => setState(() => _who = value),
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
            decoration: BoxDecoration(
              color: current == value ? AppColors.emerald50 : AppColors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: current == value ? AppColors.emerald600 : AppColors.neutral200, width: 2),
            ),
            child: Text(label,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: current == value ? AppColors.emerald800 : AppColors.neutral700,
                )),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final caretakers = context.watch<CaretakerController>();
    final caretaker = caretakers.byId(widget.sowCaretakerId);
    final active = caretaker != null && caretaker.status == CaretakerStatus.active ? caretaker : null;
    final who = active == null ? 'me' : _who;

    return Column(
      key: const Key('assignHeatCheckForm'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.t('recheckWhoLabel'),
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral800)),
        const SizedBox(height: 8),
        Row(
          children: [
            if (active != null) ...[
              _choice('assignHeatCaretaker', 'caretaker', active.name, who),
              const SizedBox(width: 8),
            ],
            _choice('assignHeatMe', 'me', context.t('recheckWhoMe'), who),
          ],
        ),
        if (active == null && caretakers.initialised)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(context.t('heatCheckNoCaretaker'),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          ),
        const SizedBox(height: 16),
        DateField(
          label: context.t('assignHeatCheckDue'),
          value: _dueDate,
          minDate: todayString(),
          onChanged: (v) => setState(() => _dueDate = v),
        ),
        const SizedBox(height: 8),
        Text(context.t('heatCheckTaskHelp'), style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        const SizedBox(height: 16),
        ElevatedButton(
          key: const Key('createHeatCheckTask'),
          style: ElevatedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          onPressed: _saving ? null : () => _create(who == 'caretaker' ? active : null),
          child: Text(context.t('createHeatCheckTask')),
        ),
      ],
    );
  }
}

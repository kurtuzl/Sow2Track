import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart' show isWeaningPlan;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/card_info_row.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/who_box.dart';
import '../../state/caretaker_controller.dart';
import '../../state/task_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart' show readVaxController, watchVaxController;
import '../../tasks/widgets/task_form_fields.dart';

/// Her litter's Weaning plan in [records] (made at farrowing), or null.
VaccinationRecord? weaningPlanOf(List<VaccinationRecord> records, String breedingId) => records
    .where(
      (r) =>
          r.breedingId == breedingId &&
          isWeaningPlan(type: r.type, timingKey: r.timingKey, name: r.name),
    )
    .firstOrNull;

/// "Who will wean her?" (Owner) — You (default), unless you give her Weaning
/// to a caretaker (any active one of the farm): then it's their task — they
/// get its reminder and can record the weaning. The same line and sheet as
/// "Farrows her"; underneath it's the Weaning plan's task, the same as
/// "Assign to caretaker" in Vaccination & Care. Same as Web.
class WeaningHandlerLine extends StatelessWidget {
  const WeaningHandlerLine({super.key, required this.breeding, required this.sowTag, this.whoBuilder});

  final Breeding breeding;
  final String sowTag;

  /// A different look (her Sow page's Now card); the sheet stays the same.
  final WhoBuilder? whoBuilder;

  @override
  Widget build(BuildContext context) {
    final records = watchVaxController<VaccinationController>(context)?.records ?? const <VaccinationRecord>[];
    final plan = weaningPlanOf(records, breeding.id);
    // No plan to give (nothing to wean, or already done): nothing to show.
    if (plan == null || plan.completed || plan.scheduledDate == null) return const SizedBox.shrink();
    final caretakers = context.watch<CaretakerController?>()?.caretakers ?? const <Caretaker>[];
    final active = [
      for (final c in caretakers)
        if (c.status == CaretakerStatus.active) c,
    ];
    final task = plan.task != null && !plan.task!.completed ? plan.task : null;
    final weaner = task == null
        ? null
        : active.where((c) => c.id == task.assignedTo).firstOrNull?.name ??
            task.assigneeName ??
            context.t('caretakerRoleWord');
    final button = task == null && active.isEmpty
        ? null
        : WhoBoxButton(
            buttonKey: Key('weaningSwitch-${breeding.id}'),
            give: task == null,
            label: context.t(task != null ? 'changeLink' : 'heatWhoChoose'),
            onPressed: () => showAppBottomSheet<void>(
              context,
              title: '${context.tRead('weaningWhoTitle')} · $sowTag',
              child: _WeaningWhoSheet(
                breeding: breeding,
                sowTag: sowTag,
                plan: plan,
                current: task,
                caretakers: caretakers,
              ),
            ),
          );
    final builder = whoBuilder;
    if (builder != null) {
      return builder(context, weaner ?? context.t('heatWhoNobody'), task != null, button);
    }
    final compact = CompactCardRows.of(context);
    return Padding(
      padding: EdgeInsets.symmetric(vertical: compact ? 2 : 6),
      child: WhoBox(
        key: Key('weaningWho-${breeding.id}'),
        compact: compact,
        title: context.t('weansHerLabel'),
        given: task != null,
        valueKey: Key('weaningWhoValue-${breeding.id}'),
        value: weaner ?? context.t('heatWhoNobody'),
        button: button,
      ),
    );
  }
}

/// The "Who will wean her?" sheet — the shared "Who will do it?" list, then
/// Save. Saving gives her Weaning task to them (or takes it back).
class _WeaningWhoSheet extends StatefulWidget {
  const _WeaningWhoSheet({
    required this.breeding,
    required this.sowTag,
    required this.plan,
    required this.current,
    required this.caretakers,
  });

  final Breeding breeding;
  final String sowTag;
  final VaccinationRecord plan;
  final VaccinationRecordTask? current;
  final List<Caretaker> caretakers;

  @override
  State<_WeaningWhoSheet> createState() => _WeaningWhoSheetState();
}

class _WeaningWhoSheetState extends State<_WeaningWhoSheet> {
  late String? _who = widget.current?.assignedTo;
  bool _saving = false;

  Future<void> _save() async {
    Caretaker? picked;
    for (final c in widget.caretakers) {
      if (c.id == _who && c.status == CaretakerStatus.active) picked = c;
    }
    // Nothing changed: just close.
    if (picked?.id == widget.current?.assignedTo) {
      Navigator.of(context).pop();
      return;
    }
    final tasks = context.read<TaskController>();
    final vax = readVaxController<VaccinationController>(context);
    final title = context.tRead('weanTaskTitle', {'sow': widget.sowTag});
    setState(() => _saving = true);
    try {
      if (widget.current != null) await tasks.deleteTask(widget.current!.id);
      if (picked != null) {
        await tasks.createTasks(
          title: title,
          dueDate: widget.plan.scheduledDate!,
          dueTime: '09:00',
          category: TaskCategory.vaccination,
          sowIds: [widget.breeding.sowId],
          assignedTo: picked.id,
          action: Task.vaccinationRecordAction,
          vaccinationRecordId: widget.plan.id,
        );
      }
      await vax?.load(silent: true);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        picked == null
            ? context.tRead('weaningTakenToast', {'sow': widget.sowTag})
            : context.tRead('weaningHandedToast', {'name': picked.name, 'sow': widget.sowTag}),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      key: Key('weaningGive-${widget.breeding.id}'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('heatWhoLabel'),
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral700),
        ),
        const SizedBox(height: 8),
        CaretakerAssigneeDropdown(
          caretakers: widget.caretakers,
          value: _who,
          enabled: !_saving,
          onChanged: (v) => setState(() => _who = v),
        ),
        const SizedBox(height: 8),
        Text(
          context.t('weaningGiveHelp'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
        const SizedBox(height: 20),
        PrimaryButton(
          key: Key('weaningSave-${widget.breeding.id}'),
          label: context.t('save'),
          loading: _saving,
          onPressed: _saving ? null : _save,
        ),
      ],
    );
  }
}

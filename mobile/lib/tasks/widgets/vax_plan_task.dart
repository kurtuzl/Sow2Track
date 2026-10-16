import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../sow_condition/vaccination/vax_record_card.dart';
import '../../state/vaccination_controller.dart';
import '../../shared/widgets/sow_stage_chip.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Vaccination / medication / practice tasks — a Health Monitoring task for
/// one planned record of its sow. Completing or undoing the task completes
/// or undoes the plan too, and its due date is the plan's date (same rules
/// as Web and the server).

/// "3 weeks before" / "Day 3" — the plan's timing column, if it has one.
String? planTimingLabel(String type, String? timingKey) {
  if (timingKey == null) return null;
  return timingLabelOf(
    type == VaccinationRecord.typePiglet ? pigletCols : sowCols,
    timingKey,
  );
}

/// The "Vaccination, Medication & Practice" task: pick a sow that has open
/// planned care, then one or more of her plans (one task per plan). Only sows with plans (and a
/// caretaker — that caretaker, on the Caretaker card) are offered; the task
/// goes to the sow's caretaker and its due date is the plan's date.
class VaxPlanTaskFields extends StatefulWidget {
  const VaxPlanTaskFields({
    super.key,
    required this.sows,
    required this.caretakerName,
    required this.sowId,
    required this.plans,
    required this.onSowChange,
    required this.onPlansChange,
    this.fixedCaretakerId,
    this.lockedPlan,
    this.error,
    this.enabled = true,
    this.stageOf,
  });

  /// Each sow's stage, shown next to her name (In Gestation / Lactating).
  final SowStage? Function(String sowId)? stageOf;

  final List<Sow> sows;

  /// The caretaker's display name for a `caretakers` id (or null).
  final String? Function(String caretakerId) caretakerName;
  final String? sowId;
  /// The ticked plans — each becomes its own task.
  final List<VaccinationRecord> plans;
  final ValueChanged<String?> onSowChange;
  final ValueChanged<List<VaccinationRecord>> onPlansChange;

  /// Caretaker card: only that caretaker's sows.
  final String? fixedCaretakerId;

  /// Opened from a plan: its sow and the plan are fixed.
  final VaccinationRecord? lockedPlan;
  final String? error;
  final bool enabled;

  @override
  State<VaxPlanTaskFields> createState() => _VaxPlanTaskFieldsState();
}

class _VaxPlanTaskFieldsState extends State<VaxPlanTaskFields> {
  List<VaccinationRecord>? _plans;

  @override
  void initState() {
    super.initState();
    if (widget.lockedPlan == null) _load();
  }

  Future<void> _load() async {
    List<VaccinationRecord> list;
    try {
      list = await context.read<VaccinationController>().api.linkable();
    } catch (_) {
      list = const [];
    }
    if (mounted) setState(() => _plans = list);
  }

  @override
  Widget build(BuildContext context) {
    final locked = widget.lockedPlan;
    final bySow = <String, List<VaccinationRecord>>{};
    for (final p
        in locked != null
            ? [locked]
            : (_plans ?? const <VaccinationRecord>[])) {
      (bySow[p.sowId] ??= []).add(p);
    }
    // Every sow with planned care is listed (on the Caretaker card: that
    // caretaker's sows). One can be picked only when she has a caretaker and
    // at least one plan with a date; otherwise she's greyed out with why.
    bool dated(VaccinationRecord p) => (p.scheduledDate ?? '').isNotEmpty;
    final listed = [
      for (final s in widget.sows)
        if (!s.archived &&
            bySow.containsKey(s.id) &&
            (widget.fixedCaretakerId == null ||
                s.assignedTo == widget.fixedCaretakerId))
          s,
    ];
    String? whyNot(Sow s) => s.assignedTo == null
        ? context.t('vaxTaskSowNoCaretaker')
        : !(bySow[s.id] ?? const <VaccinationRecord>[]).any(dated)
        ? context.t('vaxTaskSowOnlyWaiting')
        : null;
    final eligible = [
      for (final s in listed)
        if (whyNot(s) == null) s,
    ];
    final anyWithoutCaretaker = listed.any((s) => s.assignedTo == null);
    final today = todayString();
    final sow = widget.sows.where((s) => s.id == widget.sowId).firstOrNull;
    final sowPlans = widget.sowId == null
        ? const <VaccinationRecord>[]
        : (bySow[widget.sowId] ?? const []);
    final loading = locked == null && _plans == null;
    // Plans that can be ticked (waiting ones have no date yet).
    final pickable = locked != null ? const <VaccinationRecord>[] : [for (final p in sowPlans) if (dated(p)) p];
    bool isTicked(VaccinationRecord p) => widget.plans.any((x) => x.id == p.id);
    final allTicked = pickable.isNotEmpty && pickable.every(isTicked);
    // Keep them in the list's (date) order.
    void toggle(VaccinationRecord p) => widget.onPlansChange(
      isTicked(p)
          ? [for (final x in widget.plans) if (x.id != p.id) x]
          : [for (final x in sowPlans) if (x.id == p.id || isTicked(x)) x],
    );

    return Column(
      key: const Key('vaxPlanFields'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text.rich(
          TextSpan(
            text: context.t('vaxTaskSowLabel'),
            children: const [
              TextSpan(
                text: ' *',
                style: TextStyle(color: AppColors.red500),
              ),
            ],
          ),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        if (locked != null)
          _LockedBox(
            key: const Key('vaxTaskSowLocked'),
            text:
                '${sow?.tagId ?? '—'} · ${sow?.breed.isNotEmpty == true ? sow!.breed : '—'}',
          )
        else if (loading)
          Text(
            context.t('vaxTaskPickerLoading'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          )
        else if (listed.isEmpty)
          Container(
            key: const Key('vaxTaskNoSows'),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.amber200),
            ),
            child: Text(
              context.t(
                widget.fixedCaretakerId != null
                    ? 'vaxTaskNoSowsForCaretaker'
                    : 'vaxTaskNoSows',
              ),
              style: const TextStyle(fontSize: 12, color: AppColors.amber700),
            ),
          )
        else ...[
          DropdownButtonFormField<String>(
            key: const Key('vaxTaskSowSelect'),
            initialValue: eligible.any((s) => s.id == widget.sowId)
                ? widget.sowId
                : null,
            isExpanded: true,
            hint: Text(context.t('vaxTaskSelectSow')),
            items: [
              for (final s in listed)
                DropdownMenuItem(
                  value: s.id,
                  // Greyed out, with why, when she can't get a task yet.
                  enabled: whyNot(s) == null,
                  child: Text(
                    '${s.tagId} · ${s.breed.isEmpty ? '—' : s.breed} — '
                    '${widget.stageOf?.call(s.id) == null ? '' : '${context.t(sowStageLabelKey(widget.stageOf!(s.id)!))} · '}'
                    '${whyNot(s) ?? context.t('vaxTaskPlansCount', {'n': (bySow[s.id] ?? const <VaccinationRecord>[]).where(dated).length})}',
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: whyNot(s) == null ? AppColors.neutral900 : AppColors.neutral400,
                    ),
                  ),
                ),
            ],
            onChanged: widget.enabled
                ? (v) {
                    widget.onSowChange(v);
                    widget.onPlansChange(const []);
                  }
                : null,
          ),
          if (eligible.isEmpty) ...[
            const SizedBox(height: 6),
            Text(
              context.t('vaxTaskNoneReady'),
              key: const Key('vaxTaskNoneReady'),
              style: const TextStyle(fontSize: 12, color: AppColors.amber700),
            ),
          ] else if (anyWithoutCaretaker) ...[
            const SizedBox(height: 6),
            Text(
              context.t('vaxTaskNoCaretakerHint'),
              key: const Key('vaxTaskCaretakerHint'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ],
        ],
        // Assigned to — always the sow's own caretaker (locked, like Sow).
        if (sow?.assignedTo != null) ...[
          const SizedBox(height: 14),
          Column(
            key: const Key('vaxTaskAssignee'),
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                context.t('vaxTaskAssignedToLabel'),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral700,
                ),
              ),
              const SizedBox(height: 6),
              _LockedBox(
                text:
                    widget.caretakerName(sow!.assignedTo!) ??
                    context.t('caretakerRoleWord'),
              ),
              const SizedBox(height: 4),
              Text(
                context.t('vaxTaskAssignedToHint', {'sow': sow.tagId}),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ],
          ),
        ],
        if (sow != null && sowPlans.isNotEmpty) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.emerald50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.emerald200),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const LucideIcon(
                      Lucide.calendarCheck,
                      size: 18,
                      color: AppColors.emerald800,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        '${context.t('vaxTaskPickerLabel')} *',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.emerald800,
                        ),
                      ),
                    ),
                    if (pickable.length > 1)
                      TextButton(
                        key: const Key('vaxPlanSelectAll'),
                        onPressed: widget.enabled
                            ? () => widget.onPlansChange(allTicked ? const [] : pickable)
                            : null,
                        style: TextButton.styleFrom(
                          foregroundColor: AppColors.emerald700,
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          minimumSize: const Size(0, 28),
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        child: Text(
                          context.t(allTicked ? 'vaxTaskClearAll' : 'vaxTaskSelectAll'),
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  context.t(locked != null ? 'vaxTaskPickerHelp' : 'vaxTaskPickerHelpMulti'),
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.emerald700,
                  ),
                ),
                for (final p in sowPlans) ...[
                  const SizedBox(height: 6),
                  _PlanOption(
                    key: Key('vaxPlanOption-${p.id}'),
                    selected: isTicked(p),
                    // Waits for farrowing: no date yet, so no task yet.
                    enabled: widget.enabled && locked == null && dated(p),
                    muted: !dated(p),
                    icon: vaxCategoryStyle(p.category).icon,
                    title: p.name,
                    detail: [
                      if (p.type == VaccinationRecord.typePiglet)
                        context.t('vaxPigletViewLabel'),
                      ?planTimingLabel(p.type, p.timingKey),
                      dated(p)
                          ? context.fmtDate(p.scheduledDate)
                          : context.t('vaxTaskAfterFarrowing'),
                    ].join(' · '),
                    tag: dated(p) && p.scheduledDate!.compareTo(today) < 0
                        ? context.t('vaxTaskOverdueTag')
                        : null,
                    onTap: () => toggle(p),
                  ),
                ],
              ],
            ),
          ),
        ],
        if (widget.error != null) ...[
          const SizedBox(height: 6),
          Text(
            widget.error!,
            style: const TextStyle(fontSize: 12, color: AppColors.red600),
          ),
        ],
      ],
    );
  }
}

class _LockedBox extends StatelessWidget {
  const _LockedBox({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Row(
        children: [
          const LucideIcon(
            Lucide.lock,
            size: 16,
            color: AppColors.neutral400,
          ),
          const SizedBox(width: 6),
          Expanded(
            child: Text(
              text,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w500,
                color: AppColors.neutral800,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PlanOption extends StatelessWidget {
  const _PlanOption({
    super.key,
    required this.selected,
    required this.enabled,
    required this.title,
    required this.onTap,
    this.icon,
    this.detail,
    this.muted = false,
    this.tag,
  });

  final bool selected;
  final bool enabled;
  final String title;
  final String? detail;
  final LucideGlyph? icon;
  final VoidCallback onTap;

  /// Can't be picked yet (waits for farrowing): shown greyed.
  final bool muted;

  /// e.g. "Overdue".
  final String? tag;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      checked: selected,
      button: true,
      child: Material(
        color: muted ? AppColors.neutral50 : AppColors.white,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: enabled ? onTap : null,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: selected ? AppColors.emerald500 : AppColors.neutral200,
                width: selected ? 1.5 : 1,
              ),
            ),
            child: Row(
              children: [
                LucideIcon(
                  selected
                      ? Lucide.squareCheckBig
                      : Lucide.square,
                  size: 18,
                  color: selected ? AppColors.emerald600 : AppColors.neutral400,
                ),
                const SizedBox(width: 8),
                if (icon != null) ...[
                  LucideIcon(icon!, size: 16, color: AppColors.neutral400),
                  const SizedBox(width: 6),
                ],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w500,
                          color: muted ? AppColors.neutral500 : AppColors.neutral900,
                        ),
                      ),
                      if (detail != null)
                        Text(
                          detail!,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.neutral500,
                          ),
                        ),
                    ],
                  ),
                ),
                if (tag != null)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                    decoration: BoxDecoration(
                      color: AppColors.red100,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      tag!.toUpperCase(),
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: AppColors.red600,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The due date of a plan's task — fixed to the plan's date, read-only.
class PlanDueDate extends StatelessWidget {
  const PlanDueDate({
    super.key,
    required this.label,
    required this.date,
    this.count = 1,
  });

  final String label;
  final String? date;

  /// How many plans are ticked: more than one → each task has its own date.
  final int count;

  @override
  Widget build(BuildContext context) {
    return Column(
      key: const Key('vaxPlanDueDate'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.neutral200),
          ),
          child: Row(
            children: [
              const LucideIcon(
                Lucide.lock,
                size: 16,
                color: AppColors.neutral400,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  count > 1
                      ? context.t('vaxTaskEachOwnDate')
                      : date == null
                      ? context.t('vaxTaskPickPlanFirst')
                      : context.fmtDate(date),
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: date == null && count <= 1
                        ? FontWeight.w400
                        : FontWeight.w500,
                    color: date == null && count <= 1
                        ? AppColors.neutral400
                        : AppColors.neutral800,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 4),
        Text(
          context.t('vaxTaskDueFollowsPlan'),
          style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
        ),
      ],
    );
  }
}

/// "💉 Vaccine · Mycoplasma Vaccine" — on a task made for a plan.
class VaxPlanTaskChip extends StatelessWidget {
  const VaxPlanTaskChip({super.key, required this.plan});

  final TaskPlanSummary plan;

  @override
  Widget build(BuildContext context) {
    final style = vaxCategoryStyle(plan.category);
    return Container(
      key: const Key('vaxPlanTaskChip'),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.emerald200),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          LucideIcon(style.icon, size: 12, color: AppColors.emerald700),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              '${context.t(style.labelKey)} · ${plan.name}',
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
            ),
          ),
        ],
      ),
    );
  }
}

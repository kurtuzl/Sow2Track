import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/task_sow_eligibility.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../core/vaccination_timeline.dart';
import '../../shared/widgets/sow_stage_chip.dart';
import '../../shared/widgets/lucide_icons.dart';

/// `text-sm font-medium text-neutral-700` form label, with an optional
/// "(Optional)" hint — matches the Sow form labels.
class TaskFormLabel extends StatelessWidget {
  const TaskFormLabel(this.text, {super.key, this.optional = false});

  final String text;
  final bool optional;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.bodyMedium
        ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500);
    if (!optional) return Text(text, style: style);
    return RichText(
      text: TextSpan(
        style: style,
        children: [
          TextSpan(text: '$text '),
          TextSpan(
            text: '(${context.t('optional')})',
            style: const TextStyle(
              fontWeight: FontWeight.w400,
              color: AppColors.neutral500,
            ),
          ),
        ],
      ),
    );
  }
}

/// Category `<select>` — the six [TaskCategory] values in Figma's order.
class TaskCategoryDropdown extends StatelessWidget {
  const TaskCategoryDropdown({
    super.key,
    required this.value,
    required this.onChanged,
    this.enabled = true,
    this.categories,
  });

  final TaskCategory value;
  final ValueChanged<TaskCategory> onChanged;
  final bool enabled;

  /// The categories offered (default: all of them, in form order).
  final List<TaskCategory>? categories;

  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<TaskCategory>(
      initialValue: value,
      isExpanded: true,
      items: [
        for (final category in categories ?? taskCategoryOrder)
          DropdownMenuItem(
            value: category,
            child: Text(context.t(categoryConfig(category).labelKey)),
          ),
      ],
      onChanged: enabled ? (v) => onChanged(v ?? value) : null,
    );
  }
}

/// Related Sow for a Health Assessment task (the switch on): this caretaker's
/// sows only — the ones that can be assessed now (In Gestation / After
/// Farrowing, with the day she's on) first, the rest greyed with why. No "No
/// specific sow": the sow is required.
class HealthAssessmentSowSelect extends StatelessWidget {
  const HealthAssessmentSowSelect({
    super.key,
    required this.sows,
    required this.caretakerId,
    required this.caretakerName,
    required this.value,
    required this.onChanged,
    required this.stageOf,
    required this.dayOf,
    this.enabled = true,
  });

  final List<Sow> sows;
  final String caretakerId;
  final String caretakerName;
  final String? value;
  final ValueChanged<String?> onChanged;
  final SowStage? Function(String sowId) stageOf;
  final int? Function(String sowId) dayOf;
  final bool enabled;

  static const _headOk = '__can-be-assessed';
  static const _headNo = '__not-available';

  @override
  Widget build(BuildContext context) {
    final mine = [
      for (final s in sows)
        if (s.assignedTo == caretakerId) s,
    ];
    String? reason(Sow s) =>
        taskSowIneligibility(s, true, caretakerId, stageOf(s.id));
    final ok = [
      for (final s in mine)
        if (reason(s) == null) s,
    ];
    final no = [
      for (final s in mine)
        if (reason(s) != null) s,
    ];
    final safeValue = value != null && ok.any((s) => s.id == value)
        ? value
        : null;

    DropdownMenuItem<String?> heading(String id, String label) =>
        DropdownMenuItem<String?>(
          value: id,
          enabled: false,
          child: Text(
            label.toUpperCase(),
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.4,
              color: AppColors.neutral500,
            ),
          ),
        );
    String name(Sow s) => '${s.tagId} — ${s.breed.isEmpty ? '—' : s.breed}';

    return DropdownButtonFormField<String?>(
      key: const Key('healthAssessmentSowSelect'),
      initialValue: safeValue,
      isExpanded: true,
      hint: Text(context.t('selectSow')),
      items: [
        if (ok.isNotEmpty) heading(_headOk, context.t('healthCanBeAssessed')),
        for (final s in ok)
          DropdownMenuItem<String?>(
            value: s.id,
            child: Text(
              '${name(s)} · ${switch (stageOf(s.id)) {
                SowStage.lactating => context.t('healthSowLactationDay', {'day': dayOf(s.id) ?? '—'}),
                SowStage.gestation => context.t('healthSowGestationDay', {'day': dayOf(s.id) ?? '—'}),
                SowStage.awaiting => context.t('stageBred'),
                _ => context.t('stageOpen'),
              }}',
              overflow: TextOverflow.ellipsis,
            ),
          ),
        if (no.isNotEmpty) heading(_headNo, context.t('healthNotAssessable')),
        for (final s in no)
          DropdownMenuItem<String?>(
            value: s.id,
            enabled: false,
            child: Text(
              '${name(s)} · ${context.t(reason(s)!, {'name': caretakerName})}',
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: AppColors.neutral400),
            ),
          ),
      ],
      onChanged: enabled ? onChanged : null,
    );
  }
}

/// Single "Related Sow" dropdown for the Edit form (`EditTaskModal`).
class SowSingleSelect extends StatelessWidget {
  const SowSingleSelect({
    super.key,
    required this.sows,
    required this.value,
    required this.onChanged,
    this.enabled = true,
    this.stageOf,
    this.groupFor,
  });

  final List<Sow> sows;

  /// A caretaker's task: their sows first under "{name}'s sows", then the
  /// rest under "Other sows (not {name}'s)" (same as Web).
  final ({String id, String name})? groupFor;

  /// Each sow's stage (In Gestation / Lactating / Open), shown instead of
  /// her saved status when given.
  final SowStage? Function(String sowId)? stageOf;

  /// Selected sow id, or null for "No specific sow".
  final String? value;
  final ValueChanged<String?> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    // Guard against a stale id that is no longer in the active list.
    final ids = sows.map((s) => s.id).toSet();
    final safeValue = value != null && ids.contains(value) ? value : null;

    return DropdownButtonFormField<String?>(
      initialValue: safeValue,
      isExpanded: true,
      items: [
        DropdownMenuItem<String?>(
          value: null,
          child: Text(context.t('noSpecificSow')),
        ),
        if (groupFor case final g?) ...[
          // A caretaker's task: their sows first, then the others.
          for (final (key, label, mine) in [
            ('mine', context.t('caretakersSowsGroup', {'name': g.name}), true),
            ('other', context.t('otherSowsGroup', {'name': g.name}), false),
          ])
            if (sows.any((s) => (s.assignedTo == g.id) == mine)) ...[
              DropdownMenuItem<String?>(
                value: '$_groupHeading$key',
                enabled: false,
                child: Text(
                  label,
                  key: Key('sowGroup-$key'),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral500,
                  ),
                ),
              ),
              for (final sow in sows)
                if ((sow.assignedTo == g.id) == mine) _item(sow),
            ],
        ] else
          for (final sow in sows) _item(sow),
      ],
      onChanged: enabled ? onChanged : null,
    );
  }

  /// A group heading's value (never a real sow id; it can't be picked).
  static const _groupHeading = '\u0000group-';

  DropdownMenuItem<String?> _item(Sow sow) {
    return DropdownMenuItem<String?>(
      value: sow.id,
      // Gestation status shown the same way _SowPickerRow shows it
      // (SowMultiSelect, above) — the same existing sow.status field,
      // not a separate source of truth, so this single-sow picker
      // (used when the Owner creates a task for a Caretaker) and the
      // multi-sow picker (used for the Owner's own tasks) stay
      // consistent with each other.
      child: Row(
        children: [
          Expanded(
            child: Text(
              '${sow.tagId} — ${sow.breed.isEmpty ? '—' : sow.breed}',
              overflow: TextOverflow.ellipsis,
            ),
          ),
          const SizedBox(width: 8),
          _SowStatusText(sow: sow, stage: stageOf?.call(sow.id)),
        ],
      ),
    );
  }
}

/// "Assigned to" dropdown — "Unassigned" plus each caretaker's email, shared
/// by the Create and Edit task forms. Issue 11 — only ACTIVE caretakers may
/// receive a NEW assignment; [caretakers] may still be passed the Owner's
/// full, unfiltered list (whatever `CaretakerController` already holds), and
/// this widget filters it down to active-only itself, so every current and
/// future caller of this one shared dropdown gets the rule for free. The
/// backend (`assertCaretakerInFarm`/`isCaretakerAssignable`) enforces the
/// same rule independently — this is UI parity with it, not the only
/// enforcement.
///
/// Issue 11F — editing a task already assigned to a caretaker who has since
/// gone pending/declined must keep showing that caretaker as the current
/// selection (never silently blank it out), while still not offering them,
/// or any other inactive caretaker, as a choice for a NEW assignment: [value]
/// is included as an extra option only when it points at an inactive
/// caretaker, so it appears solely because it is already selected and
/// disappears the moment a different assignee is chosen.
class CaretakerAssigneeDropdown extends StatelessWidget {
  const CaretakerAssigneeDropdown({
    super.key,
    required this.caretakers,
    required this.value,
    required this.onChanged,
    this.enabled = true,
  });

  final List<Caretaker> caretakers;

  /// Selected caretaker id, or null for "Unassigned".
  final String? value;
  final ValueChanged<String?> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final active = caretakers.where((c) => c.status == CaretakerStatus.active);
    final currentInactive = caretakers.where(
      (c) => c.id == value && c.status != CaretakerStatus.active,
    );
    final assignable = [...currentInactive, ...active];

    // Guard against a stale id that is no longer in the list at all (e.g. a
    // caretaker removed outright, not just made inactive).
    final ids = assignable.map((c) => c.id).toSet();
    final safeValue = value != null && ids.contains(value) ? value : null;

    if (assignable.length <= 4) {
      Widget option(String? id, String label) {
        final on = safeValue == id;
        return InkWell(
          key: Key('who-${id ?? 'me'}'),
          onTap: enabled ? () => onChanged(id) : null,
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            decoration: BoxDecoration(
              color: on ? AppColors.emerald50 : AppColors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: on ? AppColors.emerald600 : AppColors.neutral200,
                width: 2,
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                LucideIcon(
                  on
                      ? Lucide.circleDot
                      : Lucide.circle,
                  size: 18,
                  color: on ? AppColors.emerald600 : AppColors.neutral400,
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    label,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: on ? AppColors.emerald800 : AppColors.neutral700,
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      }

      return Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          option(null, context.t('taskWhoMe')),
          for (final caretaker in assignable)
            option(caretaker.id, caretaker.name),
        ],
      );
    }

    return DropdownButtonFormField<String?>(
      initialValue: safeValue,
      isExpanded: true,
      items: [
        DropdownMenuItem<String?>(
          value: null,
          child: Text(context.t('taskWhoMe')),
        ),
        for (final caretaker in assignable)
          DropdownMenuItem<String?>(
            value: caretaker.id,
            child: Text(caretaker.name, overflow: TextOverflow.ellipsis),
          ),
      ],
      onChanged: enabled ? onChanged : null,
    );
  }
}

/// Multi-select "Related Sows" field for the Create form (`CreateTaskModal`):
/// a tap target that opens a searchable checkbox sheet, plus removable chips
/// for the current selection. Creating the task then fans out to one
/// `POST /api/tasks` per selected sow.
class SowMultiSelect extends StatelessWidget {
  const SowMultiSelect({
    super.key,
    required this.sows,
    required this.selectedIds,
    required this.onChanged,
    this.enabled = true,
    this.healthAssessment = false,
    this.heatCheck = false,
    this.caretakerId,
    this.caretakers = const [],
    this.stageOf,
  });

  final List<Sow> sows;
  final List<String> selectedIds;

  /// A Heat Check task: only sows waiting for their pregnancy check.
  final bool heatCheck;

  /// Each sow's stage (In Gestation / Lactating / Open), shown instead of
  /// her saved status when given.
  final SowStage? Function(String sowId)? stageOf;
  final ValueChanged<List<String>> onChanged;
  final bool enabled;

  /// A Health Assessment task + its assignee: the picker lists sows as
  /// Assigned / Not Assigned (a Health Assessment task: Assigned split into
  /// "Can be assessed" / "Not available") and, for a Health Assessment task,
  /// disables sows the rule in [taskSowIneligibility] excludes — each with
  /// its reason.
  final bool healthAssessment;
  final String? caretakerId;

  /// For each sow's "Assigned to {name}".
  final List<Caretaker> caretakers;

  Future<void> _openPicker(BuildContext context) async {
    final result = await showModalBottomSheet<List<String>>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      barrierColor: Colors.black.withValues(alpha: 0.5),
      clipBehavior: Clip.antiAlias,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _SowPickerSheet(
        sows: sows,
        initial: selectedIds,
        healthAssessment: healthAssessment,
        heatCheck: heatCheck,
        caretakerId: caretakerId,
        caretakers: caretakers,
        stageOf: stageOf,
      ),
    );
    if (result != null) onChanged(result);
  }

  @override
  Widget build(BuildContext context) {
    final selectedSows = sows.where((s) => selectedIds.contains(s.id)).toList();
    final labelText = selectedIds.isEmpty
        ? context.t('selectSowsPlaceholder')
        : context.t(
            selectedIds.length == 1
                ? 'sowsSelectedCountOne'
                : 'sowsSelectedCountMany',
            {'n': selectedIds.length},
          );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: enabled ? () => _openPicker(context) : null,
          child: InputDecorator(
            decoration: const InputDecoration(),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    labelText,
                    style: TextStyle(
                      color: selectedIds.isEmpty
                          ? AppColors.neutral400
                          : AppColors.neutral900,
                    ),
                  ),
                ),
                const LucideIcon(Lucide.chevronDown, color: AppColors.neutral400),
              ],
            ),
          ),
        ),
        if (selectedSows.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final sow in selectedSows)
                Container(
                  padding: const EdgeInsets.fromLTRB(10, 4, 4, 4),
                  decoration: BoxDecoration(
                    color: AppColors.emerald50,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AppColors.emerald200),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        sow.tagId,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: AppColors.emerald700,
                        ),
                      ),
                      const SizedBox(width: 2),
                      InkWell(
                        borderRadius: BorderRadius.circular(999),
                        onTap: enabled
                            ? () => onChanged(
                                selectedIds
                                    .where((id) => id != sow.id)
                                    .toList(),
                              )
                            : null,
                        child: const LucideIcon(
                          Lucide.x,
                          size: 14,
                          color: AppColors.emerald700,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ],
      ],
    );
  }
}

/// "Select Sows" bottom sheet — Figma Make `CreateTaskModal` sow picker.
/// A bottom-anchored sheet over a 50% black scrim: fixed header (title + close),
/// fixed search field, a fixed "N of M selected / Select All | Clear All" row,
/// a scrollable sow list, and a pinned "Done" button. Selection is returned to
/// the caller when the sheet is dismissed via the close button or Done.
class _SowPickerSheet extends StatefulWidget {
  const _SowPickerSheet({
    required this.sows,
    required this.initial,
    this.healthAssessment = false,
    this.heatCheck = false,
    this.caretakerId,
    this.caretakers = const [],
    this.stageOf,
  });

  final List<Sow> sows;
  final List<String> initial;
  final bool healthAssessment;
  final bool heatCheck;
  final String? caretakerId;
  final List<Caretaker> caretakers;
  final SowStage? Function(String sowId)? stageOf;

  @override
  State<_SowPickerSheet> createState() => _SowPickerSheetState();
}

class _SowPickerSheetState extends State<_SowPickerSheet> {
  late final Set<String> _selected = {...widget.initial};
  final TextEditingController _searchController = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<Sow> get _filtered {
    final q = _query.trim().toLowerCase();
    if (q.isEmpty) return widget.sows;
    return widget.sows
        .where(
          (s) =>
              s.tagId.toLowerCase().contains(q) ||
              s.breed.toLowerCase().contains(q),
        )
        .toList();
  }

  void _close() => Navigator.of(context).pop(_selected.toList());

  bool get _healthMonitoring => widget.healthAssessment;

  String? _reason(Sow sow) => widget.heatCheck
      ? heatCheckSowIneligibility(
          sow,
          widget.caretakerId,
          widget.stageOf?.call(sow.id),
        )
      : taskSowIneligibility(
          sow,
          widget.healthAssessment,
          widget.caretakerId,
          widget.stageOf?.call(sow.id),
        );

  String _caretakerName(String? id) {
    for (final c in widget.caretakers) {
      if (c.id == id) return c.name;
    }
    return '';
  }

  void _toggle(Sow sow) => setState(() {
    if (_selected.remove(sow.id)) return;
    if (_reason(sow) == null) _selected.add(sow.id);
  });

  /// Assigned / Not Assigned; for Health Monitoring the Assigned section is
  /// split into Can be assessed (every active sow) / Not available (archived
  /// — hidden when there's none).
  List<(String, List<Sow>)> _sections(BuildContext context, List<Sow> sows) {
    final assigned = [
      for (final s in sows)
        if (s.assignedTo != null) s,
    ];
    final notAssigned = [
      for (final s in sows)
        if (s.assignedTo == null) s,
    ];
    final assignedLabel = context.t('assignedSowsLabel');
    if (widget.heatCheck) {
      bool waiting(Sow s) =>
          !s.archived && widget.stageOf?.call(s.id) == SowStage.awaiting;
      final others = [
        for (final s in sows)
          if (!waiting(s)) s,
      ];
      return [
        (
          context.t('heatCheckSowsWaiting'),
          [
            for (final s in sows)
              if (waiting(s)) s,
          ],
        ),
        if (others.isNotEmpty) (context.t('healthNotAssessable'), others),
      ];
    }
    return _healthMonitoring
        ? [
                (
                  '$assignedLabel · ${context.t('healthCanBeAssessed')}',
                  [
                    for (final s in assigned)
                      if (canBeAssessed(s, widget.stageOf?.call(s.id))) s,
                  ],
                ),
                (
                  '$assignedLabel · ${context.t('healthNotAssessable')}',
                  [
                    for (final s in assigned)
                      if (!canBeAssessed(s, widget.stageOf?.call(s.id))) s,
                  ],
                ),
                (context.t('notAssignedSowsLabel'), notAssigned),
              ]
              .where(
                (section) =>
                    !section.$1.endsWith(context.t('healthNotAssessable')) ||
                    section.$2.isNotEmpty,
              )
              .toList()
        : [
            (assignedLabel, assigned),
            (context.t('notAssignedSowsLabel'), notAssigned),
          ];
  }

  String _status(BuildContext context, Sow sow, String? reason) {
    if (reason != null) {
      return context.t(reason, {'name': _caretakerName(widget.caretakerId)});
    }
    if (sow.assignedTo != null) {
      final name = _caretakerName(sow.assignedTo);
      return context.t('assignedToBadge', {'name': name.isEmpty ? '—' : name});
    }
    return context.t('sowNotAssignedBadge');
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final filtered = _filtered;
    final items = <Widget>[
      for (final (heading, group) in _sections(context, filtered)) ...[
        _SowSectionHeader(label: '$heading (${group.length})'),
        for (var i = 0; i < group.length; i++)
          Builder(
            builder: (context) {
              final sow = group[i];
              final reason = _reason(sow);
              return _SowPickerRow(
                key: Key('sowOption-${sow.id}'),
                sow: sow,
                checked: _selected.contains(sow.id),
                isLast: i == group.length - 1,
                enabled: reason == null,
                subtitle: _status(context, sow, reason),
                stage: widget.stageOf?.call(sow.id),
                onTap: () => _toggle(sow),
              );
            },
          ),
      ],
    ];

    return Padding(
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: media.size.height * 0.75),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            _header(context),
            _searchField(context),
            _controlsRow(context),
            if (_healthMonitoring) _restrictionNote(context),
            Flexible(
              child: filtered.isEmpty
                  ? const _PickerEmptyState()
                  : ListView(
                      padding: EdgeInsets.zero,
                      shrinkWrap: true,
                      children: items,
                    ),
            ),
            _doneBar(context, media),
          ],
        ),
      ),
    );
  }

  // Header — "Select Sows" + close X, with a bottom hairline.
  Widget _header(BuildContext context) => Container(
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: AppColors.neutral200)),
    ),
    padding: const EdgeInsets.fromLTRB(20, 8, 8, 8),
    child: Row(
      children: [
        Expanded(
          child: Text(
            context.t('selectSowsTitle'),
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        ),
        IconButton(
          onPressed: _close,
          visualDensity: VisualDensity.compact,
          splashRadius: 22,
          icon: const LucideIcon(Lucide.x, size: 20, color: AppColors.neutral600),
        ),
      ],
    ),
  );

  // Search — neutral-50 pill with a leading magnifier and a trailing clear X.
  Widget _searchField(BuildContext context) => Container(
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: AppColors.neutral100)),
    ),
    padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
    child: Container(
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          const LucideIcon(Lucide.search, size: 16, color: AppColors.neutral400),
          const SizedBox(width: 8),
          Expanded(
            child: TextField(
              controller: _searchController,
              onChanged: (v) => setState(() => _query = v),
              cursorColor: AppColors.emerald600,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral700),
              decoration: InputDecoration(
                isCollapsed: true,
                filled: false,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.zero,
                hintText: context.t('searchSowsPlaceholder'),
                hintStyle: const TextStyle(
                  fontSize: 14,
                  color: AppColors.neutral400,
                ),
              ),
            ),
          ),
          if (_query.isNotEmpty)
            GestureDetector(
              onTap: () {
                _searchController.clear();
                setState(() => _query = '');
              },
              child: const Padding(
                padding: EdgeInsets.only(left: 4),
                child: LucideIcon(Lucide.x, size: 16, color: AppColors.neutral400),
              ),
            ),
        ],
      ),
    ),
  );

  // "N of M selected" on the left, Select All | Clear All on the right.
  Widget _controlsRow(BuildContext context) => Container(
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: AppColors.neutral100)),
    ),
    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
    child: Row(
      children: [
        Expanded(
          child: Text(
            context.t('sowsSelectedOfTotal', {
              'selected': _selected.length,
              'total': widget.sows.length,
            }),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ),
        _linkButton(
          context.t('selectAll'),
          AppColors.emerald600,
          // Only sows that can be selected (Health Monitoring rule).
          () => setState(
            () => _selected.addAll([
              for (final s in _filtered)
                if (_reason(s) == null) s.id,
            ]),
          ),
        ),
        const Padding(
          padding: EdgeInsets.symmetric(horizontal: 12),
          child: Text('|', style: TextStyle(color: AppColors.neutral300)),
        ),
        _linkButton(
          context.t('clearAll'),
          AppColors.neutral500,
          () => setState(_selected.clear),
        ),
      ],
    ),
  );

  Widget _linkButton(String label, Color color, VoidCallback onTap) => InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(4),
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w500,
          color: color,
        ),
      ),
    ),
  );

  // Health Monitoring: why some sows are disabled.
  Widget _restrictionNote(BuildContext context) {
    final name = _caretakerName(widget.caretakerId);
    return Container(
      key: const Key('healthSowRestriction'),
      width: double.infinity,
      color: AppColors.amber50,
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (name.isNotEmpty)
            Text(
              context.t('healthSowRestrictionNote', {'name': name}),
              style: const TextStyle(fontSize: 12, color: AppColors.amber900),
            ),
          Text(
            context.t('healthSowNotInGestation'),
            style: const TextStyle(fontSize: 12, color: AppColors.amber900),
          ),
        ],
      ),
    );
  }

  // Pinned "Done" button — stays visible while the sow list scrolls.
  Widget _doneBar(BuildContext context, MediaQueryData media) => Container(
    decoration: const BoxDecoration(
      border: Border(top: BorderSide(color: AppColors.neutral200)),
    ),
    padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + media.padding.bottom),
    child: SizedBox(
      width: double.infinity,
      child: ElevatedButton(
        onPressed: _close,
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.emerald600,
          foregroundColor: AppColors.white,
          elevation: 0,
          minimumSize: const Size.fromHeight(0),
          padding: const EdgeInsets.symmetric(vertical: 14),
          textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
        child: Text(
          _selected.isEmpty
              ? context.t('doneButton')
              : context.t('doneWithCountSelected', {'n': _selected.length}),
        ),
      ),
    ),
  );
}

/// One sow row in the picker: `size-5` checkbox, "TAG · breed" on one line,
/// and a plain coloured status label (emerald / blue / neutral) on the right.
class _SowSectionHeader extends StatelessWidget {
  const _SowSectionHeader({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    color: AppColors.neutral50,
    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
    child: Text(
      label.toUpperCase(),
      style: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w600,
        letterSpacing: 0.4,
        color: AppColors.neutral500,
      ),
    ),
  );
}

class _SowPickerRow extends StatelessWidget {
  const _SowPickerRow({
    super.key,
    required this.sow,
    required this.checked,
    required this.isLast,
    required this.onTap,
    this.stage,
    this.enabled = true,
    this.subtitle,
  });

  final Sow sow;
  final bool checked;
  final bool isLast;
  final VoidCallback onTap;

  /// False → greyed out, not tappable; [subtitle] then says why.
  final bool enabled;

  /// Assignment status ("Assigned to Maria") or why it can't be selected.
  final String? subtitle;

  /// Her stage (In Gestation / Lactating / Open), when known.
  final SowStage? stage;

  @override
  Widget build(BuildContext context) {
    final statusColor = switch (sow.status) {
      Sow.statusInGestation => AppColors.emerald600,
      Sow.statusOpen => AppColors.blue500,
      _ => AppColors.neutral400,
    };

    final row = InkWell(
      onTap: enabled || checked ? onTap : null,
      child: Container(
        decoration: BoxDecoration(
          color: checked ? AppColors.emerald50 : null,
          border: isLast
              ? null
              : const Border(bottom: BorderSide(color: AppColors.neutral50)),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        child: Row(
          children: [
            _PickerCheckbox(checked: checked),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  RichText(
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    text: TextSpan(
                      style: const TextStyle(fontSize: 14),
                      children: [
                        TextSpan(
                          text: sow.tagId,
                          style: const TextStyle(
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral900,
                          ),
                        ),
                        const TextSpan(
                          text: '  ·  ',
                          style: TextStyle(color: AppColors.neutral400),
                        ),
                        TextSpan(
                          text: sow.breed.isEmpty ? '—' : sow.breed,
                          style: const TextStyle(color: AppColors.neutral600),
                        ),
                      ],
                    ),
                  ),
                  if (subtitle != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(
                        subtitle!,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: enabled
                              ? FontWeight.w400
                              : FontWeight.w500,
                          color: enabled
                              ? AppColors.neutral500
                              : AppColors.amber700,
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            if (stage != null)
              _SowStatusText(sow: sow, stage: stage)
            else
              Text(
                sow.status,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: statusColor,
                ),
              ),
          ],
        ),
      ),
    );
    return enabled ? row : Opacity(opacity: 0.5, child: row);
  }
}

/// A sow's stage in a picker — In Gestation (green), Lactating (pink),
/// Awaiting Check (amber), Open (blue); her saved status when unknown.
class _SowStatusText extends StatelessWidget {
  const _SowStatusText({required this.sow, required this.stage});

  final Sow sow;
  final SowStage? stage;

  @override
  Widget build(BuildContext context) {
    final s = stage;
    final (label, color) = s == null
        ? (
            sow.status,
            sow.isInGestation ? AppColors.emerald600 : AppColors.blue500,
          )
        : (
            context.t(sowStageLabelKey(s)),
            switch (s) {
              SowStage.gestation => AppColors.emerald600,
              SowStage.lactating => AppColors.pink700,
              SowStage.awaiting => AppColors.amber700,
              SowStage.none => AppColors.blue500,
            },
          );
    return Text(
      label,
      key: Key('sowStatus-${sow.id}'),
      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color),
    );
  }
}

/// `size-5 rounded-md border-2` checkbox — emerald fill + white tick when on.
class _PickerCheckbox extends StatelessWidget {
  const _PickerCheckbox({required this.checked});

  final bool checked;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 20,
      height: 20,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: checked ? AppColors.emerald600 : AppColors.white,
        borderRadius: BorderRadius.circular(6),
        border: Border.all(
          color: checked ? AppColors.emerald600 : AppColors.neutral300,
          width: 2,
        ),
      ),
      child: checked
          ? const LucideIcon(Lucide.check, size: 14, color: AppColors.white)
          : null,
    );
  }
}

class _PickerEmptyState extends StatelessWidget {
  const _PickerEmptyState();

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 40),
    child: Center(
      child: Text(
        context.t('noSowsFoundSearch'),
        style: const TextStyle(fontSize: 14, color: AppColors.neutral400),
      ),
    ),
  );
}

/// Why the selection can't be a Health Assessment task (a translation key +
/// sow tag), or null when it can: at least one related sow, and — for a
/// caretaker — every selected sow assigned to them (the Owner may keep it for
/// themselves). The backend enforces the same rule.
({String key, String sow})? healthAssessmentTaskError(
  List<Sow> sows,
  List<String> sowIds,
  String? caretakerId,
) {
  if (sowIds.isEmpty) return (key: 'healthTaskNeedsSow', sow: '');
  // The Owner's own: they can assess any sow (same as Web).
  if (caretakerId == null) return null;
  for (final id in sowIds) {
    Sow? sow;
    for (final s in sows) {
      if (s.id == id) sow = s;
    }
    if (sow == null || sow.assignedTo != caretakerId) {
      return (key: 'healthTaskWrongCaretaker', sow: sow?.tagId ?? '');
    }
  }
  return null;
}

/// Opt-in "Health Risk Assessment task" switch for the existing Create Task
/// sheets — only shown for Health Monitoring, so other Health Monitoring
/// tasks stay ordinary unless the Owner turns it on. The caretaker then
/// completes the task by submitting the sow's Health Risk Assessment.
class HealthAssessmentTaskToggle extends StatelessWidget {
  const HealthAssessmentTaskToggle({
    super.key,
    required this.category,
    required this.value,
    required this.enabled,
    required this.onChanged,
  });

  final TaskCategory category;
  final bool value;
  final bool enabled;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    if (category != TaskCategory.healthMonitoring) {
      return const SizedBox.shrink();
    }
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      // Its own Material (not a coloured Container) so the ListTile ink and
      // tint paint correctly.
      child: Material(
        color: AppColors.emerald50,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: const BorderSide(color: AppColors.emerald100),
        ),
        clipBehavior: Clip.antiAlias,
        child: CheckboxListTile(
          value: value,
          onChanged: enabled ? (v) => onChanged(v ?? false) : null,
          controlAffinity: ListTileControlAffinity.leading,
          contentPadding: const EdgeInsets.symmetric(horizontal: 8),
          activeColor: AppColors.emerald600,
          title: Text(
            context.t('healthTaskToggleLabel'),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.emerald700,
            ),
          ),
          subtitle: Text(
            context.t('healthTaskToggleHelp'),
            style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
          ),
        ),
      ),
    );
  }
}

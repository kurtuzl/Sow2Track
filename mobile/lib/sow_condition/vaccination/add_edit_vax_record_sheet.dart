import 'package:flutter/material.dart';
import '../../shared/widgets/scroll_hint.dart';
import '../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../tasks/widgets/task_form_fields.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../state/task_controller.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../state/vaccination_controller.dart';
import 'vax_record_card.dart';
import '../../shared/widgets/form_notes.dart';
import '../../core/vaccination_recommendations.dart';
import 'farrowing_day_plan.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/highlight_frame.dart';

/// Opens the "Add Record" sheet — Mobile port of Web's
/// `AddEditVaxRecordModal` in create mode. [timingKey] set = opened from a
/// timeline slot (its date is tied to that slot); omitted = a true custom
/// record (a no-cycle sow), with a freely editable date. [cycleAnchor] is
/// the cycle's farrowing date — only for a cycle-linked sow record, which
/// narrows the date picker to the slot's own sub-range.
Future<void> openAddVaxRecordSheet(
  BuildContext context, {
  required String sowId,
  required String? breedingId,
  required String type,
  required String sowLabel,
  String? timingKey,
  String? timingLabel,
  String? scheduledDate,
  String? cycleAnchor,
  String? initialName,
  String? initialCategory,
  bool awaitingFarrowing = false,
  bool recordGiven = false,
  String? givenMinDate,
}) {
  return _showVaxSheet(
    context,
    title: context.tRead(recordGiven ? 'careRecordGivenTitle' : 'addVaxRecordTitle'),
    child: _VaxRecordForm(
      record: null,
      sowId: sowId,
      breedingId: breedingId,
      type: type,
      sowLabel: sowLabel,
      timingKey: timingKey,
      timingLabel: timingLabel,
      scheduledDate: scheduledDate,
      cycleAnchor: cycleAnchor,
      initialName: initialName,
      initialCategory: initialCategory,
      awaitingFarrowing: awaitingFarrowing,
      recordGiven: recordGiven,
      givenMinDate: givenMinDate,
    ),
  );
}

/// Opens the "Edit Record" sheet for an existing [record].
/// [cycleAnchor] (the record's cycle farrowing date) lets the completion
/// date respect the record's timing window; the server enforces it anyway.
///
/// [owner] (from my Tasks screen): the sow (fixed) and "Who will do it?" —
/// the caretaker you pick (any active one) gets a task for this plan (it then
/// leaves my list).
Future<void> openEditVaxRecordSheet(
  BuildContext context,
  VaccinationRecord record, {
  String? cycleAnchor,
  bool awaitingFarrowing = false,
  String? givenMinDate,
  ({String sowLabel, List<Caretaker> caretakers, TaskController tasks})? owner,
}) {
  return _showVaxSheet(
    context,
    title: owner != null
        ? context.tRead('editItemTitle', {'name': record.name})
        : context.tRead('editVaxRecordTitle'),
    child: _VaxRecordForm(
      record: record,
      cycleAnchor: cycleAnchor,
      awaitingFarrowing: awaitingFarrowing,
      givenMinDate: givenMinDate,
      owner: owner,
    ),
  );
}

/// Same look as the shared `showAppBottomSheet` (rounded top, sticky title
/// + close), but the body is NOT wrapped in a scroll view: the form scrolls
/// its own fields so its Save button can stay pinned above the keyboard.
Future<void> _showVaxSheet(
  BuildContext context, {
  required String title,
  required Widget child,
}) {
  // The sheet lives on the root navigator, outside any screen-level
  // provider — carry the caller's VaccinationController in, so the Caretaker
  // Health screen's own (`/mine`) controller is used there, Owner's here.
  final vax = context.read<VaccinationController>();
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetContext) {
      final media = MediaQuery.of(sheetContext);
      return Padding(
        padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: media.size.height * 0.9),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 8),
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.neutral200,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 6, 8, 6),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        title,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                          color: AppColors.neutral900,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: MaterialLocalizations.of(sheetContext)
                          .closeButtonTooltip,
                      onPressed: () => Navigator.of(sheetContext).pop(),
                      icon: const LucideIcon(
                        Lucide.x,
                        size: 20,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1, color: AppColors.neutral100),
              Flexible(
                child: ChangeNotifierProvider<VaccinationController>.value(
                  value: vax,
                  child: child,
                ),
              ),
            ],
          ),
        ),
      );
    },
  );
}

class _VaxRecordForm extends StatefulWidget {
  const _VaxRecordForm({
    required this.record,
    this.sowId,
    this.breedingId,
    this.type,
    this.sowLabel,
    this.timingKey,
    this.timingLabel,
    this.scheduledDate,
    this.cycleAnchor,
    this.initialName,
    this.initialCategory,
    this.awaitingFarrowing = false,
    this.recordGiven = false,
    this.givenMinDate,
    this.owner,
  });

  /// From my Tasks screen: the sow and "Who will do it?".
  final ({String sowLabel, List<Caretaker> caretakers, TaskController tasks})? owner;

  /// Care not on the schedule: the earliest date it can be dated (her
  /// breeding date in gestation, the farrowing date after).
  final String? givenMinDate;

  /// "Record care given": already done (a caretaker without Care Planning,
  /// or anyone logging care after the fact) — no planning fields.
  final bool recordGiven;

  /// An After Farrowing record during gestation: no date (set from the
  /// actual farrowing day), and it can't be recorded as done yet.
  final bool awaitingFarrowing;

  /// Null = create mode.
  final VaccinationRecord? record;
  final String? sowId;
  final String? breedingId;
  final String? type;
  final String? sowLabel;
  final String? timingKey;
  final String? timingLabel;
  final String? scheduledDate;
  final String? cycleAnchor;
  final String? initialName;
  final String? initialCategory;

  @override
  State<_VaxRecordForm> createState() => _VaxRecordFormState();
}

class _VaxRecordFormState extends State<_VaxRecordForm> {
  late final TextEditingController _name;
  late final TextEditingController _notes;
  late final TextEditingController _completionNotes;
  late String _category;
  late String _scheduledDate;
  late String _completedDate;
  bool _statusCompleted = false;
  bool _saving = false;
  String? _nameError;

  /// "Who will do it?" (Tasks screen) — yours (null) unless given to a
  /// caretaker.
  String? _who;

  Caretaker? get _picked {
    for (final c in widget.owner?.caretakers ?? const <Caretaker>[]) {
      if (c.id == _who && c.status == CaretakerStatus.active) return c;
    }
    return null;
  }

  VaccinationRecord? get _existing => widget.record;
  bool get _isEdit => _existing != null;
  bool get _isSlot => !_isEdit && (widget.timingKey ?? '').isNotEmpty;

  /// One-tap recommendations for the slot that was tapped ("+ Add").
  List<RecommendedVaxItem> get _slotRecs => _isSlot
      ? slotRecommendations(widget.type ?? VaccinationRecord.typeSow, widget.timingKey!)
      : const [];

  /// Names already planned in this slot (lower-cased) — their chips say so.
  Set<String> _plannedInSlot(BuildContext context) {
    final vax = readVaxController<VaccinationController>(context);
    if (vax == null) return const {};
    return {
      for (final r in vax.records)
        if (r.breedingId == widget.breedingId &&
            r.type == (widget.type ?? VaccinationRecord.typeSow) &&
            r.timingKey == widget.timingKey)
          r.name.trim().toLowerCase(),
    };
  }
  bool get _isLinkedEdit => _isEdit && (_existing!.timingKey ?? '').isNotEmpty;
  bool get _isLinked => _isSlot || _isLinkedEdit;

  /// A sow-type slot creation on a cycle-linked sow — date pickable within
  /// that slot's own sub-range (same rule as Web).
  ({String minDate, String maxDate})? get _slotRange =>
      !widget.awaitingFarrowing &&
          _isSlot &&
          widget.type == VaccinationRecord.typeSow &&
          (widget.cycleAnchor ?? '').isNotEmpty
      ? slotDateRangeOf(sowCols, widget.timingKey!, widget.cycleAnchor!)
      : null;

  @override
  void initState() {
    super.initState();
    final r = _existing;
    _name = TextEditingController(text: r?.name ?? widget.initialName ?? '');
    // "Still needed: Name" follows what's typed.
    _name.addListener(() {
      if (mounted) setState(() {});
    });
    _notes = TextEditingController(text: r?.notes ?? '');
    _completionNotes = TextEditingController(text: r?.completionNotes ?? '');
    // Record Care Given is for medicine given when a sow needed it — saved as
    // Medication, no category to pick (vaccines and practices are planned).
    _category =
        r?.category ??
        (widget.recordGiven ? VaccinationRecord.categoryMedication : null) ??
        widget.initialCategory ??
        VaccinationRecord.categoryVaccine;
    _scheduledDate = r?.scheduledDate ?? widget.scheduledDate ?? '';
    // A window that's already open defaults to today, not a past day.
    final today = todayString();
    if (r == null &&
        _slotRange != null &&
        !_planningClosed &&
        _scheduledDate.isNotEmpty &&
        _scheduledDate.compareTo(today) < 0) {
      _scheduledDate = today;
    }
    _completedDate = r?.completedDate ?? todayString();
    if (widget.recordGiven) _statusCompleted = true;
  }

  @override
  void dispose() {
    _name.dispose();
    _notes.dispose();
    _completionNotes.dispose();
    super.dispose();
  }

  bool get _validScheduled =>
      RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(_scheduledDate);

  /// Completed is only selectable once the record's timing window has
  /// opened (its column's start date — e.g. a "2 Wks Before" record can be
  /// done from the start of that week), else its scheduled date. Same rule
  /// as Web and the server.
  String? get _completableFrom => completableFromOf(
    type: _isEdit
        ? _existing!.type
        : (widget.type ?? VaccinationRecord.typeSow),
    timingKey: _isEdit ? _existing!.timingKey : widget.timingKey,
    scheduledDate: _validScheduled ? _scheduledDate : null,
    refDate: widget.cycleAnchor,
    name: _name.text,
  );
  /// Earliest completion date: the slot's window, else (care not on the
  /// schedule) the start of her current stage.
  String? get _completedMin {
    final from = _completableFrom;
    if (from != null) return from;
    final timingKey = _isEdit ? _existing!.timingKey : widget.timingKey;
    return timingKey == null ? widget.givenMinDate : null;
  }

  bool get _scheduledInFuture {
    if (widget.recordGiven) return false;
    if (widget.awaitingFarrowing) return true;
    final from = _completableFrom;
    return from != null && from.compareTo(todayString()) > 0;
  }

  /// Planning is for today or later (Philippine time, same as Web and the
  /// server): a slot whose window has fully passed — or a fixed slot date
  /// already behind us — can only be recorded as done.
  bool get _planningClosed {
    if (_isEdit || !_isSlot || widget.awaitingFarrowing) return false;
    final today = todayString();
    final range = _slotRange;
    if (range != null) return range.maxDate.compareTo(today) < 0;
    final fixed = widget.scheduledDate;
    return fixed != null && fixed.isNotEmpty && fixed.compareTo(today) < 0;
  }

  /// Earliest plannable date for the slot picker.
  String get _planMinDate {
    final today = todayString();
    final range = _slotRange;
    return range != null && range.minDate.compareTo(today) > 0
        ? range.minDate
        : today;
  }

  bool get _isCompleted =>
      _planningClosed || (!_scheduledInFuture && _statusCompleted);
  bool get _showCompletion => _isEdit ? _existing!.completed : _isCompleted;

  String _completedByValue() {
    final auth = context.read<AuthController>();
    final profileName = auth.profile?.displayName ?? '';
    if (profileName.isNotEmpty) return profileName;
    final user = auth.user;
    return user?.displayName ?? user?.email ?? '';
  }

  Future<void> _submit() async {
    if (_name.text.trim().isEmpty) {
      setState(() => _nameError = context.tRead('recordNameRequired'));
      goToFirstProblem(context);
      return;
    }
    // Backstop for the pickers' minDate (the server enforces it too). An
    // overdue record keeps its unchanged date when only its name/notes change.
    final planned = _isEdit
        ? (_existing!.completed ? '' : _scheduledDate)
        : (_isCompleted ? '' : _scheduledDate);
    if (planned.isNotEmpty &&
        planned.compareTo(todayString()) < 0 &&
        planned != _existing?.scheduledDate) {
      showSnack(context, context.tRead('vaxPastPlanError'));
      return;
    }
    setState(() {
      _nameError = null;
      _saving = true;
    });
    final controller = context.read<VaccinationController>();
    final completedBy = _completedByValue();
    try {
      final VaccinationRecord saved;
      if (!_isEdit) {
        final completed = _isCompleted;
        saved = await controller.api.create(
          sowId: widget.sowId,
          breedingId: widget.breedingId,
          type: widget.type!,
          category: _category,
          name: _name.text.trim(),
          notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
          timingKey: _isSlot ? widget.timingKey : null,
          isAdHoc: completed,
          scheduledDate:
              completed || widget.awaitingFarrowing || _scheduledDate.isEmpty
              ? null
              : _scheduledDate,
          completedDate: completed ? _completedDate : null,
          completedBy: completed && completedBy.isNotEmpty ? completedBy : null,
          completionNotes: completed && _completionNotes.text.trim().isNotEmpty
              ? _completionNotes.text.trim()
              : null,
        );
      } else {
        final r = _existing!;
        saved = r.completed
            ? await controller.api.update(
                r.id,
                name: _name.text.trim(),
                category: _category,
                notes: _notes.text.trim(),
                completedDate: _completedDate,
                completedBy: completedBy.isEmpty ? null : completedBy,
                completionNotes: _completionNotes.text.trim().isEmpty
                    ? null
                    : _completionNotes.text.trim(),
              )
            : await controller.api.update(
                r.id,
                name: _name.text.trim(),
                category: _category,
                notes: _notes.text.trim(),
                setScheduledDate: true,
                scheduledDate: _scheduledDate.isEmpty ? null : _scheduledDate,
              );
      }
      controller.upsertLocal(saved);
      // Given to a caretaker: a task for this plan, due on its date.
      final owner = widget.owner;
      final caretaker = _picked;
      if (_isEdit && owner != null && caretaker != null && !saved.completed) {
        await owner.tasks.taskApi.create(
          title: saved.name,
          description: '',
          category: 'vaccination',
          sowId: saved.sowId,
          dueDate: saved.scheduledDate ?? todayString(),
          dueTime: '09:00',
          assignedTo: caretaker.id,
          action: Task.vaccinationRecordAction,
          vaccinationRecordId: saved.id,
        );
        await controller.load(silent: true);
      }
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        context.tRead(_isEdit ? 'recordUpdatedSuccess' : 'recordSavedSuccess'),
      );
      JustDone.mark([JustDone.record(saved.id)], context.tRead(_isEdit ? 'flashUpdated' : 'flashJustAdded'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead('couldNotSaveRecordGeneric') : message,
        isError: true,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final slotRange = _slotRange;
    final r = _existing;

    // Slot-context line (Web's modal description) — create-from-slot only.
    String? slotContext;
    if (_isSlot) {
      final dateText = widget.awaitingFarrowing
          ? (widget.timingKey == 'farrowing'
                ? context.t('vaxOnFarrowingDay')
                : context.t('vaxDateAfterFarrowing'))
          : slotRange == null
          ? formatDate(widget.scheduledDate)
          : slotRange.minDate == slotRange.maxDate
          ? formatDate(slotRange.minDate)
          : '${formatDate(slotRange.minDate)} – ${formatDate(slotRange.maxDate)}';
      slotContext = context.t('vaxModalSlotContext', {
        'sow': widget.sowLabel ?? '',
        'timing': widget.timingLabel ?? '',
        'date': dateText,
      });
    }

    final linkedLabel = _isSlot
        ? widget.timingLabel
        : _isLinkedEdit
        ? timingLabelOf(
            r!.type == VaccinationRecord.typePiglet ? pigletCols : sowCols,
            r.timingKey!,
          )
        : null;
    final linkedDate = _isSlot
        ? widget.scheduledDate
        : _isLinkedEdit
        ? r!.scheduledDate
        : null;

    final showLockedDate =
        (!_isEdit && _isLinked && slotRange == null) ||
        (_isEdit && !r!.completed && _isLinked);
    final showSlotPicker =
        !_isEdit && _isSlot && slotRange != null && !_planningClosed;
    final showFreePicker =
        (!_isEdit && !_isLinked && !widget.recordGiven) ||
        (_isEdit && !r!.completed && !_isLinked);

    final fields = <Widget>[
      if (slotContext != null) ...[
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.emerald100),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(
                padding: EdgeInsets.only(top: 1),
                child: LucideIcon(
                  Lucide.calendar,
                  size: 16,
                  color: AppColors.emerald600,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  slotContext,
                  style: const TextStyle(
                    fontSize: 13,
                    height: 1.35,
                    fontWeight: FontWeight.w500,
                    color: AppColors.emerald700,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
      ],

      // From my Tasks screen: the sow (fixed), then who will do it — the same
      // start as Edit Health Assessment Task.
      if (widget.owner != null && r != null) ...[
        _Label(context.t('taskSowLabel')),
        const SizedBox(height: 4),
        Text(
          widget.owner!.sowLabel,
          key: const Key('planEditSow'),
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900),
        ),
        if (!r.completed) ...[
          const SizedBox(height: 16),
          _Label(context.t('heatWhoLabel')),
          const SizedBox(height: 8),
          CaretakerAssigneeDropdown(
            caretakers: widget.owner!.caretakers,
            value: _who,
            enabled: !_saving,
            onChanged: (v) => setState(() => _who = v),
          ),
          if (!widget.owner!.caretakers.any((c) => c.status == CaretakerStatus.active)) ...[
            const SizedBox(height: 6),
            Text(context.t('heatNoCaretakerNote'),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          ] else if (_picked case final picked?) ...[
            const SizedBox(height: 6),
            Text(context.t('planGiveNote', {'name': picked.name}),
                style: const TextStyle(fontSize: 12, color: AppColors.emerald700)),
          ],
        ],
        const SizedBox(height: 20),
      ],

      // ── Details: Name, Category ──
      _SectionTitle(context.t('vaxDetailsSection')),
      const SizedBox(height: 10),
      _Label('${context.t('recordNameLabel')} *'),
      const SizedBox(height: 6),
      ProblemSpot(
        on: _nameError != null,
        child: TextField(
          controller: _name,
          enabled: !_saving,
          textCapitalization: TextCapitalization.sentences,
          textInputAction: TextInputAction.next,
          decoration: InputDecoration(
            hintText: context.t(widget.recordGiven ? 'careGivenNamePlaceholder' : 'recordNamePlaceholder'),
            errorText: _nameError,
          ),
          onChanged: (_) {
            if (_nameError != null) setState(() => _nameError = null);
          },
        ),
      ),
      // This slot's recommendations — tap to fill the name and category.
      if (_isSlot && !widget.recordGiven && _slotRecs.isNotEmpty) ...[
        const SizedBox(height: 10),
        Text(
          context.t('recommendedForSlot'),
          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral500),
        ),
        const SizedBox(height: 6),
        Wrap(
          key: const Key('slotRecommendations'),
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final item in _slotRecs)
              Builder(builder: (context) {
                final planned = _plannedInSlot(context).contains(item.name.toLowerCase());
                final chosen = _name.text.trim().toLowerCase() == item.name.toLowerCase();
                return ChoiceChip(
                  key: Key('slotRec-${item.name}'),
                  label: Text(planned ? '${item.name} · ${context.t('alreadyPlannedChip')}' : item.name),
                  selected: chosen,
                  onSelected: planned || _saving
                      ? null
                      : (_) => setState(() {
                            _name.text = item.name;
                            _nameError = null;
                            _category = item.category;
                          }),
                );
              }),
          ],
        ),
      ],
      // Category (not in Record Care Given — always Medication there).
      if (!widget.recordGiven) ...[
        const SizedBox(height: 14),
        _Label(context.t('categoryLabel')),
        const SizedBox(height: 6),
        Row(
          children: [
            for (var i = 0; i < vaxCategoryOrder.length; i++) ...[
              if (i != 0) const SizedBox(width: 8),
              Expanded(
                child: _ChoiceButton(
                  icon: vaxCategoryStyle(vaxCategoryOrder[i]).icon,
                  label: context.t(
                    vaxCategoryStyle(vaxCategoryOrder[i]).labelKey,
                  ),
                  selected: _category == vaxCategoryOrder[i],
                  onTap: _saving
                      ? null
                      : () => setState(() => _category = vaxCategoryOrder[i]),
                ),
              ),
            ],
          ],
        ),
      ],
      const SizedBox(height: 24),

      // ── Schedule: date + status (a completed record has neither) ──
      if (showLockedDate ||
          showSlotPicker ||
          showFreePicker ||
          (!_isEdit && !widget.recordGiven)) ...[
        _SectionTitle(context.t('vaxScheduleSection')),
        const SizedBox(height: 10),
      ],
      if (showLockedDate) ...[
        _Label(context.t('scheduledDateLabel')),
        const SizedBox(height: 6),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.neutral200),
          ),
          child: Row(
            children: [
              const LucideIcon(
                Lucide.lock,
                size: 18,
                color: AppColors.neutral400,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      linkedLabel ?? '—',
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral700,
                      ),
                    ),
                    Text(
                      widget.awaitingFarrowing &&
                              (r?.timingKey ?? widget.timingKey) == 'farrowing'
                          ? context.t('vaxOnFarrowingDayNote', {
                              'date': formatDate(widget.cycleAnchor),
                            })
                          : widget.awaitingFarrowing
                          ? context.t('vaxDateAfterFarrowingNote', {
                              'day':
                                  ((r?.type ?? widget.type) ==
                                              VaccinationRecord.typePiglet
                                          ? pigletCols
                                          : sowCols)
                                      .where(
                                        (c) =>
                                            c.key ==
                                            (r?.timingKey ?? widget.timingKey),
                                      )
                                      .firstOrNull
                                      ?.offsetDays ??
                                  '',
                            })
                          : formatDate(linkedDate),
                      key: widget.awaitingFarrowing
                          ? const Key('vaxDateAfterFarrowing')
                          : null,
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
        const SizedBox(height: 6),
        _Helper(context.t('vaxTimelineLinkedDateNote')),
        const SizedBox(height: 14),
      ],
      if (showSlotPicker) ...[
        DateField(
          label: context.t('scheduledDateLabel'),
          value: _scheduledDate,
          enabled: !_saving,
          minDate: _planMinDate,
          maxDate: slotRange.maxDate,
          onChanged: (v) => setState(() => _scheduledDate = v),
        ),
        const SizedBox(height: 6),
        _Helper(
          context.t('vaxDateRangeHelper', {
            'min': formatDate(_planMinDate),
            'max': formatDate(slotRange.maxDate),
          }),
        ),
        const SizedBox(height: 14),
      ],
      if (showFreePicker) ...[
        DateField(
          label: context.t('scheduledDateLabel'),
          value: _scheduledDate,
          enabled: !_saving,
          minDate:
              _isEdit &&
                  (r!.scheduledDate ?? '').isNotEmpty &&
                  r.scheduledDate!.compareTo(todayString()) < 0
              ? r.scheduledDate
              : todayString(),
          onChanged: (v) => setState(() => _scheduledDate = v),
        ),
        const SizedBox(height: 14),
      ],
      if (!_isEdit && !widget.recordGiven) ...[
        _Label(context.t('vaxStatusLabel')),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: _ChoiceButton(
                key: const Key('vaxStatusPlanned'),
                icon: Lucide.clock,
                label: context.t('vaxStatusPlanned'),
                selected: !_isCompleted,
                onTap: _saving || _planningClosed
                    ? null
                    : () => setState(() => _statusCompleted = false),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _ChoiceButton(
                icon: Lucide.circleCheck,
                label: context.t('vaxStatusCompleted'),
                selected: _isCompleted,
                onTap: _saving || _scheduledInFuture
                    ? null
                    : () => setState(() => _statusCompleted = true),
              ),
            ),
          ],
        ),
        if (_scheduledInFuture) ...[
          const SizedBox(height: 6),
          _Helper(
            context.t(
              widget.awaitingFarrowing
                  ? 'vaxDoneAfterFarrowingLabel'
                  : 'vaxCannotCompleteBeforeScheduledNote',
            ),
            icon: Lucide.info,
          ),
        ],
        if (_planningClosed) ...[
          const SizedBox(height: 6),
          _Helper(
            context.t('vaxPlanningClosedNote'),
            key: const Key('vaxPlanningClosed'),
            icon: Lucide.info,
          ),
        ],
        const SizedBox(height: 14),
      ],

      // ── Completion details (only when completed) ──
      if (_showCompletion) ...[
        const SizedBox(height: 4),
        Container(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.emerald100),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const LucideIcon(
                    Lucide.circleCheck,
                    size: 16,
                    color: AppColors.emerald600,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      context.t('completionDetailsLabel'),
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.emerald700,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              DateField(
                label: context.t('vaxCompletedDateLabel'),
                value: _completedDate,
                enabled: !_saving,
                minDate: _completedMin,
                maxDate: todayString(),
                onChanged: (v) => setState(() => _completedDate = v),
              ),
              if (_completedMin != null) ...[
                const SizedBox(height: 6),
                _Helper(
                  key: const Key('vaxCompletedRange'),
                  context.t('vaxDateRangeHelper', {
                    'min': formatDate(_completedMin),
                    'max': formatDate(todayString()),
                  }),
                ),
              ],
              const SizedBox(height: 12),
              Row(
                children: [
                  Text(
                    context.t('vaxCompletedByLabel'),
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral600,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    context.t('vaxCompletedByValue'),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral800,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              // Record Care Given: one notes box (what was given and why).
              _Label(context.t(widget.recordGiven ? 'careGivenNotesLabel' : 'vaxCompletionNotesLabel')),
              const SizedBox(height: 6),
              TextField(
                controller: _completionNotes,
                enabled: !_saving,
                minLines: 2,
                maxLines: 4,
                decoration: InputDecoration(
                  filled: true,
                  fillColor: AppColors.white,
                  hintText: widget.recordGiven ? context.t('careGivenNotesPlaceholder') : null,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
      ],

      // ── Notes ── instructions for planned care (not when it was already given)
      if (!widget.recordGiven) ...[
        _Label(context.t('notesLabel')),
        const SizedBox(height: 6),
        TextField(
          controller: _notes,
          enabled: !_saving,
          minLines: 2,
          maxLines: 4,
          decoration: InputDecoration(
            hintText: context.t('recordNotesPlaceholder'),
          ),
        ),
      ],
    ];

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Flexible(
          child: HintedScrollView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: fields,
            ),
          ),
        ),
        // Pinned footer: Save is always reachable, even with the keyboard up.
        Container(
          decoration: const BoxDecoration(
            color: AppColors.white,
            border: Border(top: BorderSide(color: AppColors.neutral100)),
          ),
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
          child: SafeArea(
            top: false,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                StillNeeded(
                  items: [if (_name.text.trim().isEmpty) context.t('recordNameLabel')],
                  tried: _nameError != null,
                ),
                PrimaryButton(
                  label: context.t('save'),
                  loading: _saving,
                  onPressed: _submit,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text.toUpperCase(),
    style: const TextStyle(
      fontSize: 11,
      fontWeight: FontWeight.w700,
      letterSpacing: 1,
      color: AppColors.neutral400,
    ),
  );
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text,
    style: const TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.w600,
      color: AppColors.neutral700,
    ),
  );
}

class _Helper extends StatelessWidget {
  const _Helper(this.text, {super.key, this.icon});
  final String text;
  final LucideGlyph? icon;

  @override
  Widget build(BuildContext context) {
    final label = Text(
      text,
      style: const TextStyle(
        fontSize: 12,
        height: 1.35,
        color: AppColors.neutral500,
      ),
    );
    if (icon == null) return label;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(top: 1),
          child: LucideIcon(icon!, size: 14, color: AppColors.neutral400),
        ),
        const SizedBox(width: 6),
        Expanded(child: label),
      ],
    );
  }
}

/// Segmented-choice button (category / status) — emerald when selected,
/// dimmed when [onTap] is null.
class _ChoiceButton extends StatelessWidget {
  const _ChoiceButton({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.icon,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final LucideGlyph? icon;

  @override
  Widget build(BuildContext context) {
    final fg = selected ? AppColors.emerald700 : AppColors.neutral600;
    return Semantics(
      selected: selected,
      child: Opacity(
        opacity: onTap == null && !selected ? 0.45 : 1,
        child: Material(
          color: selected ? AppColors.emerald50 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: onTap,
            child: Container(
              height: 46,
              padding: const EdgeInsets.symmetric(horizontal: 6),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: selected ? AppColors.emerald600 : AppColors.neutral200,
                  width: selected ? 1.5 : 1,
                ),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (icon != null) ...[
                    LucideIcon(icon!, size: 16, color: fg),
                    const SizedBox(width: 5),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: fg,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

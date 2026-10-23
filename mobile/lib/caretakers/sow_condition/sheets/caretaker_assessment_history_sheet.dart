import 'package:flutter/material.dart';
import '../../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../../core/assessment_rules.dart';
import '../../../sow_condition/assessment_display.dart';
import '../../../sow_condition/widgets/assessment_checklist.dart';

import '../../../core/app_colors.dart';
import '../../../core/assessment.dart';
import '../../../core/date_utils.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/assessment_history.dart';
import '../../../models/health_assessment.dart';
import '../../../shared/widgets/snack.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_sow_condition_controller.dart';
import '../../../sow_condition/widgets/assessment_common.dart';
import '../../../sow_condition/action_taken.dart';
import '../../../sow_condition/assessed_by.dart';
import '../../../sow_condition/widgets/assessment_audit_info.dart';
import '../../../shared/widgets/lucide_icons.dart';

/// Caretaker Health — the current gestation cycle's assessment history.
/// Generated from Owner's `openAssessmentHistorySheet`
/// (`sow_condition/sheets/assessment_history_sheet.dart`) so both stay
/// identical: same expandable cards, same inline Edit Assessment (checklist +
/// notes, risk band recomputed server-side) and always-editable Action Taken.
/// The one difference: no Delete — deleting an assessment is Owner-only on
/// the backend. Persists through `PATCH /api/health-assessments/mine/:id`,
/// which re-verifies the sow is assigned to this caretaker.
Future<void> openCaretakerAssessmentHistorySheet(
  BuildContext context, {
  required String breedingId,
  String sowId = '',
  required String sowNumber,
  int? cycleNumber,
}) {
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _CaretakerAssessmentHistorySheet(
      breedingId: breedingId,
      sowId: sowId,
      sowNumber: sowNumber,
      cycleNumber: cycleNumber,
    ),
  );
}

class _CaretakerAssessmentHistorySheet extends StatefulWidget {
  const _CaretakerAssessmentHistorySheet({
    required this.breedingId,
    this.sowId = '',
    required this.sowNumber,
    this.cycleNumber,
  });

  /// Her cycle — '' for a never-bred sow's (Open-stage) assessments, read by
  /// [sowId] instead.
  final String breedingId;
  final String sowId;
  final String sowNumber;

  /// Her cycle's number (Cycle #1 = her first) — same as Reproductive History.
  final int? cycleNumber;

  @override
  State<_CaretakerAssessmentHistorySheet> createState() =>
      _CaretakerAssessmentHistorySheetState();
}

class _CaretakerAssessmentHistorySheetState extends State<_CaretakerAssessmentHistorySheet> {
  String? _expandedId;
  String? _editingId;
  AssessmentForm? _editForm;
  // Editing an assessment made with the stage-aware checklist (v2).
  ChecklistForm? _editV2;
  final TextEditingController _editNotes = TextEditingController();
  String? _actionEditId;
  final TextEditingController _actionDraft = TextEditingController();
  bool _busy = false;

  /// The cycle's full history — incl. undone assessments (flagged), each
  /// with its task + audit trail. Loaded on open and after every change;
  /// until it arrives the current assessments are shown.
  List<AssessmentHistoryEntry>? _history;

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  Future<void> _loadHistory() async {
    try {
      final api = context.read<MySowConditionController>().api;
      final history = widget.breedingId.isNotEmpty
          ? await api.myAssessmentHistory(widget.breedingId)
          : await api.myHistoryForSow(widget.sowId);
      if (mounted) setState(() => _history = history);
    } catch (_) {
      // Keep showing the current assessments; history detail is additive.
    }
  }

  @override
  void dispose() {
    _editNotes.dispose();
    _actionDraft.dispose();
    super.dispose();
  }

  void _startEdit(HealthAssessment a) {
    if (a.isV2) {
      setState(() {
        _editingId = a.id;
        _expandedId = a.id;
        _editV2 = ChecklistForm.fromAssessment(a);
        _editNotes.text = a.notes;
      });
      return;
    }
    setState(() {
      _editingId = a.id;
      _expandedId = a.id;
      _editForm = AssessmentForm(
        appetite: a.appetite,
        activityLevel: a.activityLevel,
        movement: a.movement,
        physicalCondition: a.physicalCondition,
        behavior: a.behavior,
        otherSigns: a.otherSigns,
        notes: a.notes,
      );
      _editNotes.text = a.notes;
    });
  }

  void _cancelEdit() {
    setState(() {
      _editingId = null;
      _editForm = null;
      _editV2 = null;
    });
  }

  Future<void> _saveEditV2(HealthAssessment a) async {
    final form = _editV2;
    if (form == null || !isChecklistComplete(form, a.stage) || _busy) return;
    setState(() => _busy = true);
    try {
      await context.read<MySowConditionController>().updateAssessmentV2(
            a.id,
            checklistBody(form, a.stage),
            notes: _editNotes.text,
          );
      if (!mounted) return;
      setState(() {
        _busy = false;
        _editingId = null;
        _editV2 = null;
      });
      _loadHistory();
      showSnack(context, context.tRead('assessmentUpdated'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _busy = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _saveEdit(HealthAssessment a) async {
    final form = _editForm;
    if (form == null || !form.isComplete || _busy) return;
    setState(() => _busy = true);
    try {
      await context.read<MySowConditionController>().updateAssessment(
            a.id,
            appetite: form.appetite,
            activityLevel: form.activityLevel,
            movement: form.movement,
            physicalCondition: form.physicalCondition,
            behavior: form.behavior,
            otherSigns: form.otherSigns,
            notes: _editNotes.text,
          );
      if (!mounted) return;
      setState(() {
        _busy = false;
        _editingId = null;
        _editForm = null;
      });
      _loadHistory();
      showSnack(context, context.tRead('assessmentUpdated'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _busy = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  void _startEditAction(HealthAssessment a) {
    setState(() {
      _actionEditId = a.id;
      _actionDraft.text = a.actionTaken;
    });
  }

  void _cancelEditAction() {
    setState(() => _actionEditId = null);
  }

  Future<void> _saveAction(HealthAssessment a) async {
    final text = _actionDraft.text.trim();
    if (text.isEmpty || _busy) return;
    setState(() => _busy = true);
    try {
      await context.read<MySowConditionController>().updateAssessment(
            a.id,
            actionTaken: text,
          );
      if (!mounted) return;
      setState(() {
        _busy = false;
        _actionEditId = null;
      });
      _loadHistory();
      showSnack(context, context.tRead('actionRecorded'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _busy = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final current = context
        .watch<MySowConditionController>()
        .historyRowsFor(widget.breedingId, widget.sowId);
    final entries = _history ?? [for (final a in current) AssessmentHistoryEntry.current(a)];
    final rows = [for (final e in entries) e.assessment];
    // During gestation · After farrowing · After weaning (Open).
    final layout = historyLayout(rows);

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.9),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.neutral200)),
            ),
            padding: const EdgeInsets.fromLTRB(20, 12, 8, 12),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.t('conditionHistoryTitle'),
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        widget.breedingId.isEmpty
                            ? '${widget.sowNumber} · ${context.t('beforeFirstBreeding')}'
                            : widget.cycleNumber != null
                                ? '${widget.sowNumber} · ${context.t('cycleNumber', {'n': widget.cycleNumber!})}'
                                : widget.sowNumber,
                        key: const Key('historyCycle'),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  visualDensity: VisualDensity.compact,
                  icon: const LucideIcon(Lucide.x,
                      size: 20, color: AppColors.neutral600),
                ),
              ],
            ),
          ),
          Flexible(
            child: rows.isEmpty
                ? const _EmptyHistory()
                : ListView.separated(
                    padding: const EdgeInsets.all(24),
                    itemCount: layout.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (context, n) {
                      final i = layout[n].index;
                      if (i == null) {
                        return HistorySectionHeader(section: layout[n].section, count: layout[n].count);
                      }
                      return _HistoryCard(
                      assessment: rows[i],
                      entry: entries[i],
                      expanded: _expandedId == rows[i].id,
                      editing: _editingId == rows[i].id,
                      editForm: _editingId == rows[i].id ? _editForm : null,
                      editV2: _editingId == rows[i].id ? _editV2 : null,
                      onSaveEditV2: () => _saveEditV2(rows[i]),
                      editNotes: _editNotes,
                      busy: _busy,
                      onToggle: () => setState(() {
                        _expandedId =
                            _expandedId == rows[i].id ? null : rows[i].id;
                      }),
                      onStartEdit: () => _startEdit(rows[i]),
                      onCancelEdit: _cancelEdit,
                      onSaveEdit: () => _saveEdit(rows[i]),
                      onEditChanged: () => setState(() {}),
                      actionEditing: _actionEditId == rows[i].id,
                      actionDraft: _actionDraft,
                      onStartEditAction: () => _startEditAction(rows[i]),
                      onCancelEditAction: _cancelEditAction,
                      onSaveAction: () => _saveAction(rows[i]),
                    );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class _EmptyHistory extends StatelessWidget {
  const _EmptyHistory();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
      child: Column(
        children: [
          const LucideIcon(Lucide.clipboardList,
              size: 48, color: AppColors.neutral300),
          const SizedBox(height: 12),
          Text(
            context.t('noAssessmentsYet'),
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral600,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.t('noHealthAssessmentsRecorded'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral400),
          ),
        ],
      ),
    );
  }
}

class _HistoryCard extends StatelessWidget {
  const _HistoryCard({
    required this.assessment,
    required this.entry,
    required this.expanded,
    required this.editing,
    required this.editForm,
    this.editV2,
    this.onSaveEditV2,
    required this.editNotes,
    required this.busy,
    required this.onToggle,
    required this.onStartEdit,
    required this.onCancelEdit,
    required this.onSaveEdit,
    required this.onEditChanged,
    required this.actionEditing,
    required this.actionDraft,
    required this.onStartEditAction,
    required this.onCancelEditAction,
    required this.onSaveAction,
  });

  final HealthAssessment assessment;

  /// History detail for this assessment (task, undone, audit trail).
  final AssessmentHistoryEntry entry;

  /// An undone assessment stays in History but is read-only.
  bool get readOnly => entry.undone;

  /// Their own check, made today — the only one they can still edit.
  bool _canEditCheck(BuildContext context) {
    final uid = context.read<AuthController?>()?.uid;
    return uid != null && assessment.submittedBy == uid && assessment.assessmentDate == todayString();
  }

  /// "What was done": theirs to write when empty, or to change their own.
  bool _canEditAction(BuildContext context) {
    if (assessment.actionTaken.trim().isEmpty) return true;
    final uid = context.read<AuthController?>()?.uid;
    return uid != null && assessment.actionTakenByUid == uid;
  }
  final bool expanded;
  final bool editing;
  final AssessmentForm? editForm;
  final ChecklistForm? editV2;
  final VoidCallback? onSaveEditV2;
  final TextEditingController editNotes;
  final bool busy;
  final VoidCallback onToggle;
  final VoidCallback onStartEdit;
  final VoidCallback onCancelEdit;
  final VoidCallback onSaveEdit;
  final VoidCallback onEditChanged;

  // Action Taken — a separate always-editable block, independent of `editing`
  // (the checklist edit mode above).
  final bool actionEditing;
  final TextEditingController actionDraft;
  final VoidCallback onStartEditAction;
  final VoidCallback onCancelEditAction;
  final VoidCallback onSaveAction;

  @override
  Widget build(BuildContext context) {
    final a = assessment;
    final cfg = riskStyle(a.riskLevel);
    final signs = assessmentSigns(context, a);
    final mainConcern = signs.isNotEmpty ? signs.first.label : context.t('noConcernsReported');

    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral200),
        boxShadow: const [
          BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: editing ? null : onToggle,
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Container(
                    width: 12,
                    height: 12,
                    decoration:
                        BoxDecoration(color: cfg.dot, shape: BoxShape.circle),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                formatDate(a.assessmentDate),
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.neutral900,
                                ),
                              ),
                            ),
                            if (readOnly) ...[
                              const HistoryUndoneChip(),
                              const SizedBox(width: 6),
                            ],
                            // Risky, and nothing written about what was done.
                            if (!readOnly &&
                                a.riskLevel != 'low' &&
                                a.actionTaken.trim().isEmpty) ...[
                              const HistoryNoActionChip(),
                              const SizedBox(width: 6),
                            ],
                            RiskBadge(riskLevel: a.riskLevel),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          mainConcern,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.neutral500,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  LucideIcon(
                    expanded ? Lucide.chevronUp : Lucide.chevronDown,
                    size: 18,
                    color: AppColors.neutral400,
                  ),
                ],
              ),
            ),
          ),
          if (expanded && !editing) _details(context),
          if (expanded && editing && editV2 != null) _editorV2(context),
          if (expanded && editing && editForm != null) _editor(context),
        ],
      ),
    );
  }

  Widget _details(BuildContext context) {
    final a = assessment;
    return Container(
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AssessmentAuditInfo(entry: entry, viewer: HistoryViewer.caretaker),
          Text(
            '${assessmentDayText(context, a)}'
            '${context.t('assessedByInline', {'who': assessedByText(context, a)})}',
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 12),
          RiskIndicators(
            riskLevel: a.riskLevel,
            indicators: [for (final sign in assessmentSigns(context, a)) signText(context, sign)],
          ),
          if (a.photosTotal > 0) ...[
            const SizedBox(height: 12),
            AssessmentSectionLabel(
                context.t('photosCountParen', {'n': a.photosTotal})),
            const SizedBox(height: 6),
            LazyAssessmentPhotoGrid(assessment: a),
          ],
          if (a.notes.trim().isNotEmpty) ...[
            const SizedBox(height: 12),
            AssessmentSectionLabel(context.t('notes')),
            const SizedBox(height: 6),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                a.notes.trim(),
                style:
                    const TextStyle(fontSize: 12, color: AppColors.neutral600),
              ),
            ),
          ],
          const SizedBox(height: 12),
          _actionTakenBlock(context),
          const SizedBox(height: 12),
          if (!readOnly && _canEditCheck(context))
          OutlinedButton.icon(
            onPressed: busy ? null : onStartEdit,
            icon: const LucideIcon(Lucide.pencil, size: 14),
            label: Text(context.t('editAssessmentButton')),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.neutral700,
              side: const BorderSide(color: AppColors.neutral300),
              minimumSize: const Size.fromHeight(40),
              textStyle: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }

  // Action Taken — always editable, independent of the checklist Edit mode
  // above. Persists through `PATCH /api/health-assessments/mine/:id` (actionTaken
  // only), server-stamping actionTakenBy to whoever saves it.
  Widget _actionTakenBlock(BuildContext context) {
    final a = assessment;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  context.t('actionTaken'),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral700,
                  ),
                ),
              ),
              if (!actionEditing && !readOnly && _canEditAction(context))
                TextButton.icon(
                  onPressed: onStartEditAction,
                  style: TextButton.styleFrom(
                    padding: EdgeInsets.zero,
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    foregroundColor: AppColors.neutral500,
                  ),
                  icon: const LucideIcon(Lucide.pencil, size: 12),
                  label: Text(
                    a.actionTaken.isEmpty
                        ? context.t('add')
                        : context.t('edit'),
                    style: const TextStyle(fontSize: 12),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          if (actionEditing) ...[
            ActionPicksAndNote(
              controller: actionDraft,
              enabled: !busy,
              compact: true,
            ),
            const SizedBox(height: 8),
            const SavedAsYouHint(),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: busy ? null : onCancelEditAction,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral700,
                      side: const BorderSide(color: AppColors.neutral300),
                      minimumSize: const Size.fromHeight(36),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(10),
                      ),
                      textStyle: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  // Nothing picked or written yet: nothing to save.
                  child: ValueListenableBuilder<TextEditingValue>(
                    valueListenable: actionDraft,
                    builder: (context, value, _) => ElevatedButton.icon(
                      onPressed: busy || value.text.trim().isEmpty
                          ? null
                          : onSaveAction,
                      icon: const LucideIcon(Lucide.save, size: 12),
                      label: Text(context.t('save')),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.emerald600,
                        foregroundColor: AppColors.white,
                        disabledBackgroundColor: AppColors.emerald200,
                        disabledForegroundColor: AppColors.white,
                        elevation: 0,
                        minimumSize: const Size.fromHeight(36),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                        textStyle: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ] else if (a.actionTaken.isNotEmpty) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.emerald50,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppColors.emerald200),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const LucideIcon(Lucide.clipboardCheck,
                      size: 14, color: AppColors.emerald600),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SavedActionText(text: a.actionTaken, compact: true),
                        if (a.actionTakenBy.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            actionRecordedByText(context, a),
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.emerald600,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ] else
            Text(
              context.t('noActionRecordedYet'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
            ),
        ],
      ),
    );
  }

  /// Edit a v2 assessment: the same checklist as a new one.
  Widget _editorV2(BuildContext context) {
    final form = editV2!;
    final a = assessment;
    return Container(
      key: const Key('historyEditV2'),
      decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.neutral100))),
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.t('editAssessmentDash', {'date': formatDate(a.assessmentDate)}),
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral700),
          ),
          const SizedBox(height: 12),
          AssessmentChecklist(
            form: form,
            stage: a.stage,
            gestationDay: a.gestationDay,
            daysAfterFarrowing: a.daysAfterFarrowing,
            enabled: !busy,
            onChanged: onEditChanged,
          ),
          const SizedBox(height: 16),
          Text(
            '${context.t('notes')} (${context.t('optional')})',
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral700),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: editNotes,
            enabled: !busy,
            maxLines: 2,
            style: const TextStyle(fontSize: 13),
            decoration: InputDecoration(hintText: context.t('additionalObservationsPlaceholder')),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: isChecklistComplete(form, a.stage) && !busy ? onSaveEditV2 : null,
                  icon: const LucideIcon(Lucide.save, size: 14),
                  label: Text(context.t('saveChanges')),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.emerald600,
                    foregroundColor: AppColors.white,
                    disabledBackgroundColor: AppColors.neutral300,
                    disabledForegroundColor: AppColors.white,
                    elevation: 0,
                    minimumSize: const Size.fromHeight(42),
                    textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onCancelEdit,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.neutral700,
                    side: const BorderSide(color: AppColors.neutral300),
                    minimumSize: const Size.fromHeight(42),
                    textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                  child: Text(context.t('cancel')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _editor(BuildContext context) {
    final form = editForm!;
    return Container(
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.t('editAssessmentDash',
                {'date': formatDate(assessment.assessmentDate)}),
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral700,
            ),
          ),
          for (final q in assessmentQuestions) ...[
            const SizedBox(height: 16),
            Text(
              context.t(q.labelKey),
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color: AppColors.neutral700,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final opt in q.options)
                  _EditOption(
                    label: context.t(opt.labelKey),
                    selected: form.valueOf(q.key) == opt.value,
                    onTap: () {
                      form.setValue(q.key, opt.value);
                      onEditChanged();
                    },
                  ),
              ],
            ),
          ],
          const SizedBox(height: 16),
          Text(
            '${context.t('notes')} (${context.t('optional')})',
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: editNotes,
            enabled: !busy,
            maxLines: 2,
            style: const TextStyle(fontSize: 13),
            decoration: InputDecoration(
              hintText: context.t('additionalObservationsPlaceholder'),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: ElevatedButton.icon(
                  onPressed:
                      form.isComplete && !busy ? onSaveEdit : null,
                  icon: const LucideIcon(Lucide.save, size: 14),
                  label: Text(context.t('saveChanges')),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.emerald600,
                    foregroundColor: AppColors.white,
                    disabledBackgroundColor: AppColors.neutral300,
                    disabledForegroundColor: AppColors.white,
                    elevation: 0,
                    minimumSize: const Size.fromHeight(42),
                    textStyle: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  onPressed: busy ? null : onCancelEdit,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.neutral700,
                    side: const BorderSide(color: AppColors.neutral300),
                    minimumSize: const Size.fromHeight(42),
                    textStyle: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  child: Text(context.t('cancel')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _EditOption extends StatelessWidget {
  const _EditOption({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(8),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? AppColors.emerald50 : AppColors.white,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: selected ? AppColors.emerald600 : AppColors.neutral200,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 16,
              height: 16,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: selected ? AppColors.emerald600 : AppColors.white,
                shape: BoxShape.circle,
                border: Border.all(
                  color:
                      selected ? AppColors.emerald600 : AppColors.neutral300,
                  width: 2,
                ),
              ),
              child: selected
                  ? const DecoratedBox(
                      decoration: BoxDecoration(
                        color: AppColors.white,
                        shape: BoxShape.circle,
                      ),
                      child: SizedBox(width: 6, height: 6),
                    )
                  : null,
            ),
            const SizedBox(width: 8),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color:
                    selected ? AppColors.emerald700 : AppColors.neutral600,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

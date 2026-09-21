import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../core/assessment.dart';
import '../../../core/date_utils.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/health_assessment.dart';
import '../../../shared/widgets/snack.dart';
import '../../../sow_condition/widgets/assessment_common.dart';
import '../../../state/my_sow_condition_controller.dart';

/// Caretaker's own gestation-cycle history list — visually matches Owner's
/// `_AssessmentHistorySheet`
/// (`sow_condition/sheets/assessment_history_sheet.dart`), with the
/// always-editable Action Taken block kept (per your instruction to preserve
/// existing Action Taken behavior). Unlike Owner's version, this sheet does
/// NOT offer "Edit Assessment" (full checklist edit) or "Delete" — those were
/// not part of the approved Caretaker scope ("submit a new assessment" /
/// "reassess" / view), and the backend has no Caretaker-facing delete route.
/// Persists Action Taken through `PATCH /api/health-assessments/mine/:id`.
Future<void> openCaretakerAssessmentHistorySheet(
  BuildContext context, {
  required String breedingId,
  required String sowNumber,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _CaretakerAssessmentHistorySheet(
      breedingId: breedingId,
      sowNumber: sowNumber,
    ),
  );
}

class _CaretakerAssessmentHistorySheet extends StatefulWidget {
  const _CaretakerAssessmentHistorySheet({
    required this.breedingId,
    required this.sowNumber,
  });

  final String breedingId;
  final String sowNumber;

  @override
  State<_CaretakerAssessmentHistorySheet> createState() =>
      _CaretakerAssessmentHistorySheetState();
}

class _CaretakerAssessmentHistorySheetState
    extends State<_CaretakerAssessmentHistorySheet> {
  String? _expandedId;
  String? _actionEditId;
  final TextEditingController _actionDraft = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _actionDraft.dispose();
    super.dispose();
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
    final rows = context
        .watch<MySowConditionController>()
        .assessmentsForBreeding(widget.breedingId);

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
                        widget.sowNumber,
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
                  icon: const Icon(Icons.close,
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
                    itemCount: rows.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (context, i) => _HistoryCard(
                      assessment: rows[i],
                      expanded: _expandedId == rows[i].id,
                      busy: _busy,
                      onToggle: () => setState(() {
                        _expandedId =
                            _expandedId == rows[i].id ? null : rows[i].id;
                      }),
                      actionEditing: _actionEditId == rows[i].id,
                      actionDraft: _actionDraft,
                      onStartEditAction: () => _startEditAction(rows[i]),
                      onCancelEditAction: _cancelEditAction,
                      onSaveAction: () => _saveAction(rows[i]),
                    ),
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
          const Icon(Icons.assignment_outlined,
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
    required this.expanded,
    required this.busy,
    required this.onToggle,
    required this.actionEditing,
    required this.actionDraft,
    required this.onStartEditAction,
    required this.onCancelEditAction,
    required this.onSaveAction,
  });

  final HealthAssessment assessment;
  final bool expanded;
  final bool busy;
  final VoidCallback onToggle;

  final bool actionEditing;
  final TextEditingController actionDraft;
  final VoidCallback onStartEditAction;
  final VoidCallback onCancelEditAction;
  final VoidCallback onSaveAction;

  @override
  Widget build(BuildContext context) {
    final a = assessment;
    final cfg = riskStyle(a.riskLevel);
    final mainConcern = a.riskIndicators.isNotEmpty
        ? a.riskIndicators.first
        : context.t('noConcernsReported');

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
            onTap: onToggle,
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
                  Icon(
                    expanded ? Icons.expand_less : Icons.expand_more,
                    size: 18,
                    color: AppColors.neutral400,
                  ),
                ],
              ),
            ),
          ),
          if (expanded) _details(context),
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
          Text(
            '${context.t('gestationDayInline', {'day': a.gestationDay})}'
            '${a.submittedByName.isNotEmpty ? context.t('submittedByInline', {'name': a.submittedByName}) : ''}',
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 12),
          RiskIndicators(riskLevel: a.riskLevel, indicators: a.riskIndicators),
          const SizedBox(height: 12),
          AssessmentSectionLabel(context.t('recommendationLabel')),
          const SizedBox(height: 6),
          RecommendationCard(text: a.recommendation),
          if (a.photos.isNotEmpty) ...[
            const SizedBox(height: 12),
            AssessmentSectionLabel(
                context.t('photosCountParen', {'n': a.photos.length})),
            const SizedBox(height: 6),
            AssessmentPhotoGrid(photos: a.photos),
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
        ],
      ),
    );
  }

  // Action Taken — always editable, independent of any checklist edit mode
  // (this Caretaker sheet has none). Persists through
  // `PATCH /api/health-assessments/mine/:id` (actionTaken only), server-
  // stamping actionTakenBy to whoever saves it.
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
              if (!actionEditing)
                TextButton.icon(
                  onPressed: onStartEditAction,
                  style: TextButton.styleFrom(
                    padding: EdgeInsets.zero,
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    foregroundColor: AppColors.neutral500,
                  ),
                  icon: const Icon(Icons.edit_outlined, size: 12),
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
            TextField(
              controller: actionDraft,
              maxLines: 2,
              style: const TextStyle(fontSize: 12),
              decoration: InputDecoration(
                hintText: context.t('describeActionShortPlaceholder'),
              ),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: busy ? null : onSaveAction,
                    icon: const Icon(Icons.save_outlined, size: 12),
                    label: Text(context.t('save')),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.emerald600,
                      foregroundColor: AppColors.white,
                      disabledBackgroundColor: AppColors.neutral300,
                      elevation: 0,
                      minimumSize: const Size.fromHeight(32),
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
                    onPressed: busy ? null : onCancelEditAction,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral700,
                      side: const BorderSide(color: AppColors.neutral300),
                      minimumSize: const Size.fromHeight(32),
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
                  const Icon(Icons.assignment_turned_in_outlined,
                      size: 14, color: AppColors.emerald600),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          a.actionTaken,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.emerald700,
                          ),
                        ),
                        if (a.actionTakenBy.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            a.actionTakenBy,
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
}

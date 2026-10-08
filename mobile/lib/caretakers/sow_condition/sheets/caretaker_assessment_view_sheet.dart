import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../core/assessment.dart';
import '../../../core/date_utils.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/health_assessment.dart';
import '../../../shared/widgets/snack.dart';
import '../../../sow_condition/assessed_by.dart';
import '../../../sow_condition/widgets/assessment_audit_info.dart';
import '../../../sow_condition/widgets/assessment_common.dart';
import '../../../state/my_sow_condition_controller.dart';

/// Caretaker's own single-assessment view — visually and behaviorally matches
/// Owner's `_AssessmentView` (`sow_condition/sheets/assessment_view_sheet.dart`)
/// exactly, including the always-editable Action Taken block (kept per your
/// instruction to preserve existing Action Taken behavior). Persists through
/// `PATCH /api/health-assessments/mine/:id` instead of the Owner-only PATCH —
/// the backend independently re-verifies the sow is assigned to the caller.
Future<void> openCaretakerAssessmentViewSheet(
  BuildContext context,
  HealthAssessment assessment,
) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _CaretakerAssessmentView(assessment: assessment),
  );
}

class _CaretakerAssessmentView extends StatefulWidget {
  const _CaretakerAssessmentView({required this.assessment});

  final HealthAssessment assessment;

  @override
  State<_CaretakerAssessmentView> createState() =>
      _CaretakerAssessmentViewState();
}

class _CaretakerAssessmentViewState extends State<_CaretakerAssessmentView> {
  late HealthAssessment _assessment = widget.assessment;
  // Action Taken is a follow-up: shown as "Not recorded yet" + "Add Action
  // Taken" until someone records it — never an open field by default.
  bool _editingAction = false;
  late final TextEditingController _actionDraft =
      TextEditingController(text: widget.assessment.actionTaken);
  bool _saving = false;

  @override
  void dispose() {
    _actionDraft.dispose();
    super.dispose();
  }

  void _startEditAction() {
    setState(() => _editingAction = true);
  }

  void _cancelEditAction() {
    setState(() {
      _actionDraft.text = _assessment.actionTaken;
      _editingAction = false;
    });
  }

  Future<void> _saveAction() async {
    final text = _actionDraft.text.trim();
    if (text.isEmpty || _saving) return;
    setState(() => _saving = true);
    try {
      final updated = await context
          .read<MySowConditionController>()
          .updateAssessment(_assessment.id, actionTaken: text);
      if (!mounted) return;
      setState(() {
        _assessment = updated;
        _saving = false;
        _editingAction = false;
      });
      showSnack(context, context.tRead('actionRecorded'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final cfg = riskStyle(_assessment.riskLevel);
    final a = _assessment;

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.92),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(0, 12, 8, 4),
              child: IconButton(
                onPressed: () => Navigator.of(context).pop(),
                visualDensity: VisualDensity.compact,
                icon: const Icon(Icons.close,
                    size: 20, color: AppColors.neutral500),
              ),
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Submitted for a task: which one, and who completed it when.
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    child: AssessmentTaskContextLoader(
                      assessment: a,
                      viewer: HistoryViewer.caretaker,
                      loadHistory: context.read<MySowConditionController>().api.myAssessmentHistory,
                    ),
                  ),
                  Container(
                    margin: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: cfg.headerBg,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 48,
                              height: 48,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: AppColors.white.withValues(alpha: 0.2),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(cfg.icon,
                                  size: 28, color: AppColors.white),
                            ),
                            const SizedBox(width: 12),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  context.t('healthAssessmentTitle'),
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w500,
                                    color: AppColors.white
                                        .withValues(alpha: 0.75),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  context.t(cfg.labelKey),
                                  style: const TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.white,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          a.sowNumber,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: AppColors.white.withValues(alpha: 0.8),
                          ),
                        ),
                        const SizedBox(height: 12),
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            _heroMeta(Icons.calendar_today_rounded,
                                formatDate(a.assessmentDate)),
                            _heroDot(),
                            _heroMeta(null,
                                context.t('gestationDayInline', {'day': a.gestationDay})),
                            _heroDot(),
                            _heroMeta(
                              Icons.person_rounded,
                              '${context.t('assessedByLabel')}: ${assessedByText(context, a)}',
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: EdgeInsets.fromLTRB(
                        20, 0, 20, 32 + media.padding.bottom),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AssessmentSectionLabel(context.t('riskIndicatorsLabel'),
                            uppercase: true),
                        const SizedBox(height: 8),
                        RiskIndicators(
                          riskLevel: a.riskLevel,
                          indicators: a.riskIndicators,
                        ),
                        const SizedBox(height: 20),
                        AssessmentSectionLabel(context.t('recommendationLabel'),
                            uppercase: true),
                        const SizedBox(height: 8),
                        RecommendationCard(text: a.recommendation),
                        if (a.photos.isNotEmpty) ...[
                          const SizedBox(height: 20),
                          AssessmentSectionLabel(
                              context.t('photosCountParen', {'n': a.photos.length}),
                              uppercase: true),
                          const SizedBox(height: 8),
                          AssessmentPhotoGrid(photos: a.photos),
                        ],
                        if (a.notes.trim().isNotEmpty) ...[
                          const SizedBox(height: 20),
                          AssessmentSectionLabel(context.t('notes'),
                              uppercase: true),
                          const SizedBox(height: 8),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(16),
                            decoration: BoxDecoration(
                              color: AppColors.neutral50,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: AppColors.neutral200),
                            ),
                            child: Text(
                              a.notes.trim(),
                              style: const TextStyle(
                                fontSize: 14,
                                height: 1.5,
                                color: AppColors.neutral700,
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(height: 20),
                        _actionTakenBlock(),
                        const SizedBox(height: 20),
                        ElevatedButton(
                          onPressed: () => Navigator.of(context).pop(),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.neutral900,
                            foregroundColor: AppColors.white,
                            elevation: 0,
                            minimumSize: const Size.fromHeight(50),
                            textStyle: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                            ),
                          ),
                          child: Text(context.t('close')),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _actionTakenBlock() {
    final a = _assessment;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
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
                  context.t('actionTaken').toUpperCase(),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral500,
                    letterSpacing: 0.4,
                  ),
                ),
              ),
              if (!_editingAction && a.actionTaken.isNotEmpty)
                TextButton.icon(
                  onPressed: _startEditAction,
                  style: TextButton.styleFrom(
                    padding: EdgeInsets.zero,
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    foregroundColor: AppColors.neutral500,
                  ),
                  icon: const Icon(Icons.edit_rounded, size: 12),
                  label: Text(context.t('edit'), style: const TextStyle(fontSize: 12)),
                ),
            ],
          ),
          const SizedBox(height: 10),
          if (_editingAction) ...[
            TextField(
              controller: _actionDraft,
              maxLines: 3,
              enabled: !_saving,
              style: const TextStyle(fontSize: 14),
              decoration: InputDecoration(
                hintText: context.t('describeActionPlaceholder'),
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: _saving ? null : _saveAction,
                    icon: const Icon(Icons.save_rounded, size: 14),
                    label: Text(_saving
                        ? context.t('savingEllipsis')
                        : context.t('save')),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.emerald600,
                      foregroundColor: AppColors.white,
                      disabledBackgroundColor: AppColors.neutral300,
                      elevation: 0,
                      minimumSize: const Size.fromHeight(40),
                      textStyle: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                ...[
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _saving ? null : _cancelEditAction,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.neutral700,
                        side: const BorderSide(color: AppColors.neutral300),
                        minimumSize: const Size.fromHeight(40),
                        textStyle: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      child: Text(context.t('cancel')),
                    ),
                  ),
                ],
              ],
            ),
          ] else if (a.actionTaken.isNotEmpty) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.assignment_turned_in_rounded,
                    size: 16, color: AppColors.emerald600),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    a.actionTaken,
                    style: const TextStyle(
                      fontSize: 14,
                      height: 1.4,
                      color: AppColors.neutral700,
                    ),
                  ),
                ),
              ],
            ),
            if (a.actionTakenBy.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                a.actionTakenBy,
                style:
                    const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ],
            if (a.actionTakenAt != null) ...[
              const SizedBox(height: 2),
              Text(
                context.t('actionTakenUpdatedAt', {
                  'when': formatRecentDateTime(context, a.actionTakenAt!),
                }),
                style:
                    const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ],
          ] else ...[
            // Not an error — an optional follow-up not done yet.
            Text(
              context.t('actionTakenNotRecorded'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: _startEditAction,
              icon: const Icon(Icons.add_rounded, size: 16),
              label: Text(context.t('addActionTaken')),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.emerald700,
                side: const BorderSide(color: AppColors.emerald600),
                minimumSize: const Size.fromHeight(40),
                textStyle: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _heroMeta(IconData? icon, String text) {
    final color = AppColors.white.withValues(alpha: 0.75);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[
          Icon(icon, size: 12, color: color),
          const SizedBox(width: 4),
        ],
        Text(text, style: TextStyle(fontSize: 12, color: color)),
      ],
    );
  }

  Widget _heroDot() => Text(
        '·',
        style: TextStyle(
          fontSize: 12,
          color: AppColors.white.withValues(alpha: 0.6),
        ),
      );
}

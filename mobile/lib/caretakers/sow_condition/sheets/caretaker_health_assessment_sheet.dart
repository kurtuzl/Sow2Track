import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../core/assessment.dart';
import '../../../core/date_utils.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../models/health_assessment.dart';
import '../../../models/sow.dart';
import '../../../models/task.dart';
import '../../../shared/widgets/snack.dart';
import '../../../sow_condition/photo_capture.dart';
import '../../../sow_condition/widgets/assessment_risk_preview.dart';
import '../../../sow_condition/assessed_by.dart';
import '../../../sow_condition/widgets/assessment_audit_info.dart';
import '../../../sow_condition/widgets/assessment_common.dart';
import '../../../sow_condition/widgets/assessment_photo_field.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../../state/my_sow_condition_controller.dart';
import '../../../state/my_task_controller.dart';

/// Caretaker's own "Start Assessment"/"Reassess" sheet — visually and
/// behaviorally matches Owner's `_HealthAssessmentSheet`
/// (`sow_condition/sheets/health_assessment_sheet.dart`) exactly (Figma's
/// Caretaker branch shows the identical checklist + result flow), persisting
/// through `POST /api/health-assessments/mine` instead of the Owner-only
/// `POST /api/health-assessments` — the backend independently re-verifies the
/// sow is actually assigned to the caller regardless of what this UI shows.
/// Duplicated rather than reusing Owner's sheet so it depends on
/// [MySowConditionController] instead of Owner's `HealthAssessmentController`.
Future<void> openCaretakerHealthAssessmentSheet(
  BuildContext context, {
  required Breeding breeding,
  Sow? sow,
  required VoidCallback onViewHistory,
  Task? task,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _CaretakerHealthAssessmentSheet(
      breeding: breeding,
      sow: sow,
      onViewHistory: onViewHistory,
      task: task,
    ),
  );
}

enum _Step { checklist, result }

class _CaretakerHealthAssessmentSheet extends StatefulWidget {
  const _CaretakerHealthAssessmentSheet({
    required this.breeding,
    required this.sow,
    required this.onViewHistory,
    this.task,
  });

  /// Set when opened from a Health Assessment task: task context → questions
  /// → risk result + recommendation → "Submit Assessment", which saves the
  /// assessment and completes the task server-side. Action Taken isn't part
  /// of this — it's an optional follow-up added from View Assessment.
  final Task? task;

  final Breeding breeding;
  final Sow? sow;
  final VoidCallback onViewHistory;

  @override
  State<_CaretakerHealthAssessmentSheet> createState() =>
      _CaretakerHealthAssessmentSheetState();
}

class _CaretakerHealthAssessmentSheetState
    extends State<_CaretakerHealthAssessmentSheet> {
  _Step _step = _Step.checklist;
  final AssessmentForm _form = AssessmentForm();
  final TextEditingController _notes = TextEditingController();
  final List<String> _photos = [];
  bool _photoLoading = false;
  HealthAssessment? _saved;
  bool _submitting = false;

  static const int _maxPhotos = 5;

  int get _day =>
      context.read<MySowConditionController>().gestationDay(widget.breeding);

  bool get _forTask => widget.task != null;

  /// The sow's latest current assessment for this gestation, if any —
  /// reference only (undone ones aren't current, so never listed). It never
  /// fills this form and never completes the task.
  DateTime? _previousAssessmentAt() {
    DateTime? latest;
    for (final a in context.read<MySowConditionController>().assessmentsForBreeding(widget.breeding.id)) {
      final at = a.createdAt;
      if (at != null && (latest == null || at.isAfter(latest))) latest = at;
    }
    return latest;
  }

  bool get _canSubmit => _form.isComplete && !_submitting;

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _addPhoto() async {
    if (_photoLoading || _photos.length >= _maxPhotos) return;
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.photo_camera_rounded,
                  color: AppColors.neutral700),
              title: Text(context.tRead('takePhoto')),
              onTap: () =>
                  Navigator.of(sheetContext).pop(ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_rounded,
                  color: AppColors.neutral700),
              title: Text(context.tRead('chooseFromGallery')),
              onTap: () =>
                  Navigator.of(sheetContext).pop(ImageSource.gallery),
            ),
          ],
        ),
      ),
    );
    if (source == null || !mounted) return;

    setState(() => _photoLoading = true);
    try {
      final dataUrl = await pickAssessmentPhoto(source);
      if (dataUrl == null) return;
      if (photosPayloadBytes([..._photos, dataUrl]) > maxPhotosPayloadBytes) {
        if (mounted) {
          showSnack(
            context,
            context.tRead('photoTooLargeError'),
            isError: true,
          );
        }
        return;
      }
      if (mounted) setState(() => _photos.add(dataUrl));
    } catch (_) {
      if (mounted) {
        showSnack(context, context.tRead('couldNotAddPhoto'), isError: true);
      }
    } finally {
      if (mounted) setState(() => _photoLoading = false);
    }
  }

  void _removePhoto(int index) {
    setState(() => _photos.removeAt(index));
  }

  Future<void> _submit() async {
    if (!_canSubmit) return;
    setState(() => _submitting = true);
    try {
      _form.notes = _notes.text;
      final saved = await context
          .read<MySowConditionController>()
          .createAssessment(
            breedingId: widget.breeding.id,
            appetite: _form.appetite,
            activityLevel: _form.activityLevel,
            movement: _form.movement,
            physicalCondition: _form.physicalCondition,
            behavior: _form.behavior,
            otherSigns: _form.otherSigns,
            notes: _form.notes,
            photos: _photos.isEmpty ? null : List.of(_photos),
            taskId: widget.task?.id,
          );
      // The submission completed the task server-side — refresh Tasks so it
      // shows under Completed (no separate tick needed).
      if (_forTask && mounted) {
        context.read<MyTaskController>().load(silent: true);
      }
      if (!mounted) return;
      setState(() {
        _saved = saved;
        _submitting = false;
        _step = _Step.result;
      });
      showSnack(
        context,
        context.tRead(_forTask ? 'taskCompletedTitle' : 'assessmentSavedToHistory'),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _submitting = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    return Padding(
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: media.size.height * 0.92),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            _header(),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: _step == _Step.checklist
                    ? _checklist()
                    : _result(media),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _header() {
    return Container(
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
      child: Row(
        children: [
          if (_step == _Step.result)
            IconButton(
              onPressed: () => setState(() => _step = _Step.checklist),
              visualDensity: VisualDensity.compact,
              icon: const Icon(Icons.chevron_left, color: AppColors.neutral700),
            )
          else
            const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _step == _Step.checklist
                      ? context.t('healthAssessmentTitle')
                      : context.t('assessmentResultTitle'),
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '${widget.breeding.sowNumber} · '
                  '${context.t('gestationDayInline', {'day': _day})}',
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
            icon: const Icon(Icons.close, size: 20, color: AppColors.neutral600),
          ),
        ],
      ),
    );
  }

  Widget _checklist() {
    final breed = widget.sow?.breed ?? widget.breeding.breed;
    final task = widget.task;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Why this assessment: the Owner's task.
        if (task != null) ...[
          AssessmentTaskContext.pending(
            task: task,
            // Health Assessment tasks are only ever created by the Owner.
            assignedByName: (task.createdByName ?? '').isNotEmpty
                ? task.createdByName
                : context.read<MyCaretakerController>().record?.ownerName,
            previousAssessmentAt: _previousAssessmentAt(),
          ),
          const SizedBox(height: 16),
        ],
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.emerald200),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      breed.isEmpty
                          ? widget.breeding.sowNumber
                          : '${widget.breeding.sowNumber} — $breed',
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.emerald700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      context.t('gestationDayInline', {'day': _day}),
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.emerald700,
                      ),
                    ),
                    Text(
                      context.t('expectedFarrowingInline', {
                        'date': formatDate(widget.breeding.expectedFarrowingDate),
                      }),
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.emerald700,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    context.t('assessmentDate'),
                    style: const TextStyle(fontSize: 12, color: AppColors.emerald600),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    formatDate(todayString()),
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.emerald700,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        for (var i = 0; i < assessmentQuestions.length; i++) ...[
          if (i != 0) const SizedBox(height: 24),
          _Question(
            number: i + 1,
            question: assessmentQuestions[i],
            value: _form.valueOf(assessmentQuestions[i].key),
            onChanged: (v) => setState(
              () => _form.setValue(assessmentQuestions[i].key, v),
            ),
          ),
        ],
        const SizedBox(height: 24),
        RichText(
          text: TextSpan(
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
            children: [
              TextSpan(text: '${context.t('additionalNotesLabel')} '),
              TextSpan(
                text: '(${context.t('optional')})',
                style: const TextStyle(
                  fontWeight: FontWeight.w400,
                  color: AppColors.neutral400,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _notes,
          enabled: !_submitting,
          maxLines: 3,
          decoration: InputDecoration(
            hintText: context.t('additionalObservationsPlaceholder'),
          ),
        ),
        const SizedBox(height: 24),
        AssessmentPhotoField(
          photos: _photos,
          loading: _photoLoading,
          onAdd: _submitting ? () {} : _addPhoto,
          onRemove: _submitting ? (_) {} : _removePhoto,
        ),
        // Questions → Risk Result → Smart Recommendation → Submit (for a
        // task, that submit also completes it). Action Taken is added later
        // from View Assessment.
        if (_form.isComplete) ...[
          const SizedBox(height: 24),
          AssessmentRiskPreview(form: _form),
        ],

        const SizedBox(height: 24),
        SizedBox(
          width: double.infinity,
          child: ElevatedButton(
            onPressed: _canSubmit ? _submit : null,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.emerald600,
              foregroundColor: AppColors.white,
              disabledBackgroundColor: AppColors.neutral300,
              disabledForegroundColor: AppColors.white,
              elevation: 0,
              padding: const EdgeInsets.symmetric(vertical: 16),
              textStyle: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w600,
              ),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
            child: _submitting
                ? const SizedBox(
                    height: 20,
                    width: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      valueColor:
                          AlwaysStoppedAnimation<Color>(AppColors.white),
                    ),
                  )
                : Text(context.t('submitAssessment')),
          ),
        ),
      ],
    );
  }

  Widget _result(MediaQueryData media) {
    final saved = _saved!;
    final cfg = riskStyle(saved.riskLevel);
    final auth = context.read<AuthController>();
    final submittedBy = saved.submittedByName.isNotEmpty
        ? saved.submittedByName
        : (auth.profile?.displayName.trim().isNotEmpty ?? false)
            ? auth.profile!.displayName.trim()
            : (auth.user?.displayName?.trim().isNotEmpty ?? false)
                ? auth.user!.displayName!.trim()
                : (auth.user?.email ?? '—');

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // One submission did both: say so plainly.
        if (_forTask) ...[
          _taskCompletedBanner(submittedBy),
          const SizedBox(height: 16),
        ],
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: cfg.bg,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: cfg.border),
          ),
          child: Row(
            children: [
              Icon(cfg.icon, size: 32, color: cfg.text),
              const SizedBox(width: 16),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('overallStatus'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    context.t(cfg.labelKey),
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                      color: cfg.text,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: _kv(context.t('sow'), saved.sowNumber)),
                  Expanded(
                    child: _kv(
                        context.t('gestationDayLabel'), '${saved.gestationDay}'),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: _kv(
                      context.t('assessmentDate'),
                      formatDate(saved.assessmentDate),
                    ),
                  ),
                  Expanded(child: _kv(context.t('assessedByLabel'), assessedByText(context, saved))),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        AssessmentSectionLabel(context.t('riskIndicatorsLabel')),
        const SizedBox(height: 8),
        RiskIndicators(
          riskLevel: saved.riskLevel,
          indicators: saved.riskIndicators,
        ),
        const SizedBox(height: 20),
        AssessmentSectionLabel(context.t('smartRecommendation')),
        const SizedBox(height: 8),
        RecommendationCard(text: saved.recommendation),
        if (saved.actionTaken.isNotEmpty) ...[
          const SizedBox(height: 20),
          AssessmentSectionLabel(context.t('actionTaken')),
          const SizedBox(height: 8),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.neutral50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Text(
              saved.actionTaken,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral800),
            ),
          ),
        ],
        const SizedBox(height: 24),
        OutlinedButton.icon(
          onPressed: () {
            Navigator.of(context).pop();
            widget.onViewHistory();
          },
          icon: const Icon(Icons.history, size: 16),
          label: Text(context.t('viewHistoryButton')),
          style: OutlinedButton.styleFrom(
            foregroundColor: AppColors.emerald700,
            side: const BorderSide(color: AppColors.emerald600, width: 2),
            minimumSize: const Size.fromHeight(50),
            textStyle:
                const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
        const SizedBox(height: 8),
        ElevatedButton(
          onPressed: () => Navigator.of(context).pop(),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.emerald600,
            foregroundColor: AppColors.white,
            elevation: 0,
            minimumSize: const Size.fromHeight(50),
            textStyle:
                const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
          child: Text(context.t('done')),
        ),
      ],
    );
  }

  Widget _taskCompletedBanner(String completedBy) => Container(
        key: const Key('taskCompletedBanner'),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppColors.emerald50,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.emerald200),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(Icons.check_circle_rounded, color: AppColors.emerald600, size: 22),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('assessmentCompletedTitle'),
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.emerald700),
                  ),
                  Text(
                    '${context.t('taskCompletedTitle')}: ${widget.task!.title}',
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.emerald700),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${context.t('historyCompletedBy')}: $completedBy',
                    style: const TextStyle(fontSize: 12, color: AppColors.emerald700),
                  ),
                ],
              ),
            ),
          ],
        ),
      );

  Widget _kv(String label, String value) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
        ],
      );
}

class _Question extends StatelessWidget {
  const _Question({
    required this.number,
    required this.question,
    required this.value,
    required this.onChanged,
  });

  final int number;
  final AssessmentQuestion question;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(
              width: 24,
              height: 24,
              alignment: Alignment.center,
              decoration: const BoxDecoration(
                color: AppColors.emerald600,
                shape: BoxShape.circle,
              ),
              child: Text(
                '$number',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.white,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Text(
              context.t(question.labelKey),
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral800,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        for (var i = 0; i < question.options.length; i++) ...[
          if (i != 0) const SizedBox(height: 8),
          _RadioOption(
            label: context.t(question.options[i].labelKey),
            selected: value == question.options[i].value,
            onTap: () => onChanged(question.options[i].value),
          ),
        ],
      ],
    );
  }
}

class _RadioOption extends StatelessWidget {
  const _RadioOption({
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
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(
          color: selected ? AppColors.emerald50 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? AppColors.emerald600 : AppColors.neutral200,
            width: 2,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 20,
              height: 20,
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
                      child: SizedBox(width: 8, height: 8),
                    )
                  : null,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: selected
                      ? AppColors.emerald700
                      : AppColors.neutral700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

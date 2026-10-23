import 'package:flutter/material.dart';
import '../../core/motion.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/assessment_rules.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../shared/widgets/snack.dart';
import '../assessment_display.dart';
import '../photo_capture.dart';
import '../widgets/assessment_checklist.dart';
import '../widgets/assessment_photo_field.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/form_notes.dart';

import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../state/auth_controller.dart';

/// The Health Assessment v2 form, shared by the Owner and the Caretaker
/// (they differ only in how it's saved and what the result shows): her
/// stage-aware checklist, notes, photos and a live preview → "Submit
/// Assessment". After saving, [resultBuilder] shows the same content as View
/// Assessment, so the follow-up can be recorded right away.
class AssessmentFormSheet extends StatefulWidget {
  const AssessmentFormSheet({
    super.key,
    required this.sowNumber,
    required this.sowBreed,
    required this.stage,
    required this.breeding,
    required this.submit,
    required this.resultBuilder,
    this.previousAssessment,
    this.top,
    this.successMessageKey = 'assessmentSavedToHistory',
  });

  final String sowNumber;
  final String sowBreed;

  /// Her stage now: gestation | lactating | open | bred.
  final String stage;

  /// Her current cycle (In Gestation / Bred / After Farrowing) or her last
  /// one when Open (null if never bred) — for the day shown.
  final Breeding? breeding;

  /// Saves (Owner or Caretaker endpoint) → the saved record.
  final Future<HealthAssessment> Function(
    Map<String, dynamic> answers,
    String notes,
    List<String> photos,
  )
  submit;

  /// The result screen for the saved record (an AssessmentViewBody).
  final Widget Function(HealthAssessment saved) resultBuilder;

  /// Her latest existing assessment — a reference card when reassessing.
  final HealthAssessment? previousAssessment;

  /// Shown above the form (the Caretaker's task strip).
  final Widget? top;
  final String successMessageKey;

  @override
  State<AssessmentFormSheet> createState() => _AssessmentFormSheetState();
}

class _AssessmentFormSheetState extends State<AssessmentFormSheet> {
  final ChecklistForm _form = ChecklistForm();
  final TextEditingController _notes = TextEditingController();
  // The form's own scroll (the result has its own too).
  final ScrollController _scroll = ScrollController(keepScrollOffset: false);
  final List<String> _photos = [];
  bool _photoLoading = false;
  bool _submitting = false;

  /// Submit was pressed with questions left: those turn red.
  bool _tried = false;
  HealthAssessment? _saved;

  static const int _maxPhotos = 5;

  int get _gestationDay {
    final b = widget.breeding;
    if (b == null || widget.stage == 'open') return 0;
    final start = parseDate(b.breedingDate);
    final today = parseDate(todayString());
    if (start == null || today == null) return 0;
    final days = today.difference(start).inDays;
    return days < 0 ? 0 : days;
  }

  ({int day, int total, String weaningDate})? get _lactation =>
      widget.stage == 'lactating' && widget.breeding != null
      ? lactationOf([widget.breeding!], todayString())
      : null;

  String _dayLine(BuildContext context) {
    final l = _lactation;
    if (l != null) {
      return '${context.t('lactatingSectionTitle')} · ${context.t('dayXofY', {'day': l.day, 'total': l.total})}';
    }
    return switch (widget.stage) {
      'gestation' => context.t('gestationDayInline', {'day': _gestationDay}),
      'bred' => context.t('stageBredDay', {'day': _gestationDay}),
      _ => context.t('stageOpen'),
    };
  }

  @override
  void dispose() {
    _scroll.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _addPhoto() async {
    if (_photoLoading || _photos.length >= _maxPhotos) return;
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      sheetAnimationStyle: sheetAnimation,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const LucideIcon(
                Lucide.camera,
                color: AppColors.neutral700,
              ),
              title: Text(context.tRead('takePhoto')),
              onTap: () => Navigator.of(sheetContext).pop(ImageSource.camera),
            ),
            ListTile(
              leading: const LucideIcon(
                Lucide.images,
                color: AppColors.neutral700,
              ),
              title: Text(context.tRead('chooseFromGallery')),
              onTap: () => Navigator.of(sheetContext).pop(ImageSource.gallery),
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

  bool get _complete => isChecklistComplete(_form, widget.stage);

  Future<void> _submit() async {
    if (_submitting) return;
    if (!_complete) {
      setState(() => _tried = true);
      goToFirstProblem(context);
      return;
    }
    setState(() => _submitting = true);
    try {
      final saved = await widget.submit(
        checklistBody(_form, widget.stage),
        _notes.text,
        List.of(_photos),
      );
      if (!mounted) return;
      setState(() {
        _saved = saved;
        _submitting = false;
      });
      showSnack(context, context.tRead(widget.successMessageKey));
    } catch (error) {
      if (!mounted) return;
      setState(() => _submitting = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final saved = _saved;
    // The result: the same content as View Assessment.
    if (saved != null) {
      return KeyedSubtree(
        key: const Key('assessmentResult'),
        child: widget.resultBuilder(saved),
      );
    }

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
                controller: _scroll,
                padding: const EdgeInsets.all(24),
                child: _checklist(),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _header() => Container(
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: AppColors.neutral200)),
    ),
    padding: const EdgeInsets.fromLTRB(24, 12, 8, 12),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                context.t('healthAssessmentTitle'),
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                '${widget.sowNumber} · ${_dayLine(context)}',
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
          icon: const LucideIcon(
            Lucide.x,
            size: 20,
            color: AppColors.neutral600,
          ),
        ),
      ],
    ),
  );

  Widget _checklist() {
    final previous = widget.previousAssessment;
    final l = _lactation;
    final preview = previewChecklistRisk(
      _form,
      stage: widget.stage,
      gestationDay: _gestationDay,
      daysAfterFarrowing: l?.day,
    );
    final previewStyle = riskStyle(preview.riskLevel);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.top != null) ...[widget.top!, const SizedBox(height: 16)],
        if (previous != null) ...[
          Container(
            key: const Key('previousAssessmentCard'),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.neutral50,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t('previousAssessmentDash', {
                    'date': formatDate(previous.assessmentDate),
                  }).toUpperCase(),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral500,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  context.t(riskStyle(previous.riskLevel).labelKey),
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: riskStyle(previous.riskLevel).text,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  // Normal: say what that means, not just the word.
                  previous.riskIndicators.isNotEmpty
                      ? assessmentSigns(
                          context,
                          previous,
                        ).map((s) => s.label).join(' · ')
                      : context.t('prevNormalNoSigns'),
                  key: previous.riskIndicators.isEmpty
                      ? const Key('previousNormalLine')
                      : null,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral600,
                  ),
                ),
                const SizedBox(height: 6),
                // Who checked her, and when.
                Row(
                  key: const Key('previousAssessedBy'),
                  children: [
                    const LucideIcon(
                      Lucide.user,
                      size: 13,
                      color: AppColors.neutral500,
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        context.t('assessedByLine', {
                          'name':
                              previous.submittedBy ==
                                  context.watch<AuthController?>()?.uid
                              ? context.t('youLabel')
                              : (previous.submittedByName.isEmpty
                                    ? '—'
                                    : previous.submittedByName),
                          'when': previous.createdAt != null
                              ? DateFormat('MMM d, yyyy, h:mm a')
                                    .format(previous.createdAt!.toLocal())
                              : formatDate(previous.assessmentDate),
                        }),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
        ],
        // Sow info summary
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
                      widget.sowBreed.isEmpty
                          ? widget.sowNumber
                          : '${widget.sowNumber} — ${widget.sowBreed}',
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.emerald700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _dayLine(context),
                      key: const Key('assessmentStageLine'),
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.emerald700,
                      ),
                    ),
                    if (l != null)
                      Text(
                        context.t('weaningOnLabel', {
                          'date': formatDate(l.weaningDate),
                        }),
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.emerald700,
                        ),
                      )
                    else if (widget.stage == 'gestation' &&
                        widget.breeding != null)
                      Text(
                        context.t('expectedFarrowingInline', {
                          'date': formatDate(
                            widget.breeding!.expectedFarrowingDate,
                          ),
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
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.emerald600,
                    ),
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
        AssessmentChecklist(
          form: _form,
          stage: widget.stage,
          gestationDay: _gestationDay,
          daysAfterFarrowing: l?.day,
          enabled: !_submitting,
          onChanged: () => setState(() {}),
          showMissing: _tried,
        ),
        const SizedBox(height: 24),
        Text(
          '${context.t('additionalNotesLabel')} (${context.t('optional')})',
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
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
          onRemove: _submitting
              ? (_) {}
              : (i) => setState(() => _photos.removeAt(i)),
        ),
        // Live preview — the server gives the final result (it also checks
        // whether she's improving since her last check).
        if (_complete) ...[
          const SizedBox(height: 24),
          Container(
            key: const Key('assessmentRiskPreview'),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: previewStyle.bg,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: previewStyle.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    LucideIcon(
                      previewStyle.icon,
                      size: 20,
                      color: previewStyle.text,
                    ),
                    const SizedBox(width: 10),
                    Text(
                      context.t(previewStyle.labelKey),
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: previewStyle.text,
                      ),
                    ),
                  ],
                ),
                if (preview.codes.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    preview.codes
                        .map((c) {
                          final label = signLabelKeys[c] != null
                              ? context.t(signLabelKeys[c]!)
                              : c;
                          return label;
                        })
                        .join(' · '),
                    key: const Key('assessmentPreviewSigns'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral700,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
        const SizedBox(height: 24),
        SizedBox(
          width: double.infinity,
          child: ElevatedButton(
            key: const Key('submitAssessment'),
            onPressed: _submitting ? null : _submit,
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
                      valueColor: AlwaysStoppedAnimation<Color>(
                        AppColors.white,
                      ),
                    ),
                  )
                : Text(context.t('submitAssessment')),
          ),
        ),
        if (!_complete) ...[
          const SizedBox(height: 8),
          Text(
            context.t('answerAllQuestions'),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 12,
              color: _tried ? AppColors.red600 : AppColors.neutral400,
              fontWeight: _tried ? FontWeight.w500 : FontWeight.w400,
            ),
          ),
        ],
      ],
    );
  }
}

/// The result screen's footer: View History + Done.
class AssessmentResultFooter extends StatelessWidget {
  const AssessmentResultFooter({super.key, required this.onViewHistory});

  final VoidCallback onViewHistory;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      OutlinedButton.icon(
        onPressed: () {
          Navigator.of(context).pop();
          onViewHistory();
        },
        icon: const LucideIcon(Lucide.rotateCcwClock, size: 16),
        label: Text(context.t('viewHistoryButton')),
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.emerald700,
          side: const BorderSide(color: AppColors.emerald600, width: 2),
          minimumSize: const Size.fromHeight(50),
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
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
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
        child: Text(context.t('done')),
      ),
    ],
  );
}

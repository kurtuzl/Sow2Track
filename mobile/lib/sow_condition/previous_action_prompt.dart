import '../shared/widgets/scroll_hint.dart';
import 'package:flutter/material.dart';
import '../core/motion.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../services/vaccination_record_api.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/snack.dart';
import '../state/auth_controller.dart';
import 'action_taken.dart';
import 'assessment_display.dart';
import 'widgets/assessment_view_body.dart';
import '../core/assessment.dart';

/// Her last check was risky and nothing was written about what was done.
bool needsPreviousActionPrompt(HealthAssessment? previous) =>
    previous != null &&
    previous.riskLevel != 'low' &&
    previous.actionTaken.trim().isEmpty;

/// Before a new health check (same as Web): when her last risky check has
/// nothing written, ask what happened after it — optional, never blocks.
/// Your own check: her last result with its signs, the quick choices (and
/// "What did you give?"), then Skip for now / Save and continue (Save only
/// once something is picked or written). Someone else's: it just tells you.
/// Returns false only when it's closed without going on.
Future<bool> askPreviousAction(
  BuildContext context,
  HealthAssessment? previous, {
  required Future<void> Function(String id, String actionTaken) save,

  /// Who's asking (default: the signed-in account).
  String? myUid,

  /// Her current cycle, when she's In Gestation / After Farrowing: "Also
  /// add to her care records" shows.
  String? careBreedingId,
  VaccinationRecordApi? careApi,
}) async {
  if (!needsPreviousActionPrompt(previous)) return true;
  final p = previous!;
  final mine = (myUid ?? context.read<AuthController>().uid) == p.submittedBy;
  final canCare = careApi != null &&
      careBreedingId != null &&
      careBreedingId.isNotEmpty &&
      p.breedingId == careBreedingId;
  final result = await showModalBottomSheet<bool>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _PreviousActionSheet(
      previous: p,
      mine: mine,
      save: save,
      careBreedingId: canCare ? careBreedingId : null,
      careApi: canCare ? careApi : null,
    ),
  );
  return result ?? false;
}

class _PreviousActionSheet extends StatefulWidget {
  const _PreviousActionSheet({
    required this.previous,
    required this.mine,
    required this.save,
    this.careBreedingId,
    this.careApi,
  });

  final HealthAssessment previous;
  final bool mine;
  final Future<void> Function(String id, String actionTaken) save;
  final String? careBreedingId;
  final VaccinationRecordApi? careApi;

  @override
  State<_PreviousActionSheet> createState() => _PreviousActionSheetState();
}

class _PreviousActionSheetState extends State<_PreviousActionSheet> {
  // Owned here, so it lives until the sheet has fully closed.
  final draft = TextEditingController();
  final scroll = ScrollController();
  bool saving = false;
  bool addCare = false;

  @override
  void dispose() {
    draft.dispose();
    scroll.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final text = draft.text.trim();
    if (text.isEmpty || saving) return;
    setState(() => saving = true);
    try {
      await widget.save(widget.previous.id, text);
      if (mounted && addCare && widget.careApi != null) {
        try {
          final added = await addGivenToCare(
            context,
            widget.careApi!,
            actionText: text,
            sowId: widget.previous.sowId,
            breedingId: widget.careBreedingId!,
          );
          if (added && mounted) showSnack(context, context.tRead('givenSavedAlsoCare'));
        } catch (_) {
          if (mounted) showSnack(context, context.tRead('givenCareFailed'), isError: true);
        }
      }
    } catch (_) {
      // Not saved: they still go on, and can add it later.
    }
    if (mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.previous;
    final mine = widget.mine;
    final media = MediaQuery.of(context);
    final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(11));
    const text = TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600);
    final signs = assessmentSigns(context, p);
    return Padding(
      key: const Key('previousNoAction'),
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: media.size.height * 0.92),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header — "Health Assessment" and the sow.
            Container(
              padding: const EdgeInsets.fromLTRB(18, 14, 6, 10),
              decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.neutral100))),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('healthAssessmentTitle'),
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          p.sowNumber,
                          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    tooltip: context.t('close'),
                    visualDensity: VisualDensity.compact,
                    icon: const LucideIcon(Lucide.x, size: 20, color: AppColors.neutral400),
                  ),
                ],
              ),
            ),
            Flexible(
              child: ScrollHint(
              controller: scroll,
              child: SingleChildScrollView(
                controller: scroll,
                padding: const EdgeInsets.fromLTRB(18, 14, 18, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Her last check: its result, its signs — nothing written yet.
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      decoration: BoxDecoration(
                        color: AppColors.neutral50,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.neutral200),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Wrap(
                            spacing: 8,
                            runSpacing: 4,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              checkSignChip(
                                p.riskLevel,
                                '● ${context.t(riskStyle(p.riskLevel).labelKey)}',
                                size: 11.5,
                                key: const Key('previousRisk'),
                              ),
                              Text(
                                mine
                                    ? context.t('prevLastCheckYours', {'date': formatDate(p.assessmentDate)})
                                    : context.t('prevLastCheckTheirs', {
                                        'name': p.submittedByName,
                                        'date': formatDate(p.assessmentDate),
                                      }),
                                style: const TextStyle(fontSize: 12.5, color: AppColors.neutral700),
                              ),
                            ],
                          ),
                          if (signs.isNotEmpty) ...[
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [
                                for (final s in signs) checkSignChip(p.riskLevel, signText(context, s), size: 11.5),
                              ],
                            ),
                          ],
                          const SizedBox(height: 6),
                          Text(
                            context.t('prevNoActionNothing'),
                            style: const TextStyle(fontSize: 12.5, color: AppColors.amber800),
                          ),
                        ],
                      ),
                    ),
                    if (mine) ...[
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(child: checkLabelText(context.t('actionWhatDidYouDo'))),
                          Text(
                            context.t('optional').toLowerCase(),
                            style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      ActionPicksAndNote(
                        controller: draft,
                        enabled: !saving,
                        care: widget.careApi == null
                            ? null
                            : CareChoice(checked: addCare, onChanged: (v) => setState(() => addCare = v)),
                      ),
                    ],
                  ],
                ),
              ),
              ),
            ),
            // Skip for now / Save and continue along the bottom.
            Container(
              padding: EdgeInsets.fromLTRB(18, 12, 18, 16 + media.padding.bottom),
              decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.neutral100))),
              child: mine
                  ? Row(
                      children: [
                        Expanded(
                          flex: 10,
                          child: OutlinedButton(
                            key: const Key('previousSkip'),
                            onPressed: saving ? null : () => Navigator.of(context).pop(true),
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size.fromHeight(42),
                              shape: shape,
                              textStyle: text,
                              foregroundColor: AppColors.neutral900,
                              side: const BorderSide(color: AppColors.neutral300),
                            ),
                            child: Text(context.t('prevNoActionSkip')),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          flex: 14,
                          // Nothing picked or written yet: nothing to save.
                          child: ValueListenableBuilder<TextEditingValue>(
                            valueListenable: draft,
                            builder: (context, value, _) => FilledButton(
                              key: const Key('previousSave'),
                              onPressed: saving || value.text.trim().isEmpty ? null : _save,
                              style: FilledButton.styleFrom(
                                minimumSize: const Size.fromHeight(42),
                                shape: shape,
                                textStyle: text,
                                backgroundColor: AppColors.emerald600,
                                disabledBackgroundColor: AppColors.emerald200,
                                disabledForegroundColor: AppColors.white,
                              ),
                              child: Text(context.t('prevNoActionSave')),
                            ),
                          ),
                        ),
                      ],
                    )
                  : FilledButton(
                      key: const Key('previousContinue'),
                      onPressed: () => Navigator.of(context).pop(true),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(42),
                        shape: shape,
                        textStyle: text,
                        backgroundColor: AppColors.emerald600,
                      ),
                      child: Text(context.t('prevNoActionContinue')),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

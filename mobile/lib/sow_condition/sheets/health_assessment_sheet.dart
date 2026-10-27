import 'package:flutter/material.dart';
import '../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/highlight_frame.dart';
import '../../models/assessment_recheck.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../models/sow.dart';
import '../../state/health_assessment_controller.dart';
import '../../state/task_controller.dart';
import '../../state/vaccination_controller.dart';
import 'assessment_view_sheet.dart';
import '../widgets/assessment_audit_info.dart';
import '../widgets/assessment_view_body.dart';
import '../previous_action_prompt.dart';
import 'assessment_form_sheet.dart';

/// Figma Make `HealthAssessmentModal` for the Owner: the Health Assessment v2
/// checklist for any active sow, at any [stage] (see [AssessmentFormSheet]),
/// saved through `POST /api/health-assessments`; the result is the same
/// content as View Assessment ([AssessmentViewBody]).
Future<void> openHealthAssessmentSheet(
  BuildContext context, {
  required Sow sow,
  required String stage,
  Breeding? breeding,
  HealthAssessment? previousAssessment,
  required VoidCallback onViewHistory,
  String? taskId,
}) async {
  // Her last risky check has nothing written: ask first (optional).
  final assessments = context.read<HealthAssessmentController>();
  final careBreedingId = ownerCareBreedingId(context, sow.id);
  final go = await askPreviousAction(
    context,
    previousAssessment,
    save: (id, text) => assessments.updateAssessment(id, actionTaken: text),
    careBreedingId: careBreedingId,
    careApi: context.read<VaccinationController?>()?.api,
  );
  if (!go || !context.mounted) return;
  // Saved: once the sheet (with her result) closes, her card is outlined.
  var made = false;
  final tag = context.tRead('flashSaved');
  await showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetContext) {
      final c = sheetContext.read<HealthAssessmentController>();
      return AssessmentFormSheet(
        sowNumber: sow.tagId,
        sowBreed: sow.breed,
        stage: stage,
        breeding: breeding,
        previousAssessment: previousAssessment,
        successMessageKey: taskId != null
            ? 'assessTaskCompleted'
            : 'assessmentSavedToHistory',
        submit: (answers, notes, photos) async {
          final saved = await c.createAssessmentV2(
            sowId: sow.id,
            answers: answers,
            notes: notes,
            photos: photos,
            taskId: taskId,
          );
          // The task is done too: refresh task lists.
          if (taskId != null && sheetContext.mounted) {
            final tasks = sheetContext.read<TaskController?>();
            tasks?.load(silent: true);
            tasks?.loadCaretakerManagement(silent: true);
          }
          made = true;
          return saved;
        },
        resultBuilder: (saved) => AssessmentViewBody(
          assessment: saved,
          saveAction: (id, text) => c.updateAssessment(id, actionTaken: text),
          loadHistory: c.assessmentApi.history,
          loadSowHistory: c.assessmentApi.historyForSow,
          viewer: HistoryViewer.owner,
          recheck: RecheckActions(
            load: c.assessmentApi.recheck,
            schedule: c.assessmentApi.scheduleRecheck,
            planFromCard: true,
          ),
          next: (ctx) => ownerNextCheck(ctx, saved),
          onViewHistory: onViewHistory,
          careBreedingId: careBreedingId,
          careApi: sheetContext.read<VaccinationController?>()?.api,
        ),
      );
    },
  );
  if (made) JustDone.mark([JustDone.sow(sow.id)], tag);
}

import 'package:flutter/material.dart';
import '../../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../models/assessment_recheck.dart';
import '../../../models/breeding.dart';
import '../../../models/health_assessment.dart';
import '../../../models/sow.dart';
import '../../../models/task.dart';
import '../../../sow_condition/sheets/assessment_form_sheet.dart';
import '../../../sow_condition/widgets/assessment_audit_info.dart';
import '../../../sow_condition/widgets/assessment_view_body.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../../state/my_sow_condition_controller.dart';
import '../../../state/my_task_controller.dart';
import '../../../state/vaccination_controller.dart';
import 'caretaker_assessment_view_sheet.dart';
import '../../../shared/widgets/lucide_icons.dart';
import '../../../shared/widgets/highlight_frame.dart';
import '../../../sow_condition/previous_action_prompt.dart';

/// Caretaker's own "Start Assessment"/"Reassess" — the same Health
/// Assessment v2 form as the Owner's ([AssessmentFormSheet]), saved through
/// `POST /api/health-assessments/mine` (the backend re-verifies the sow is
/// assigned to the caller). Opened from a Health Assessment task, the task
/// strip shows on top and submitting completes it. The result is the same
/// content as View Assessment.
Future<void> openCaretakerHealthAssessmentSheet(
  BuildContext context, {
  required Sow sow,
  required String stage,
  Breeding? breeding,
  HealthAssessment? previousAssessment,
  required VoidCallback onViewHistory,
  Task? task,
}) async {
  // Her last risky check has nothing written: ask first (optional).
  final mine = context.read<MySowConditionController>();
  final careBreedingId = caretakerCareBreedingId(context, sow.id);
  final go = await askPreviousAction(
    context,
    previousAssessment,
    save: (id, text) => mine.updateAssessment(id, actionTaken: text),
    careBreedingId: careBreedingId,
    careApi: context.read<MyVaccinationController?>()?.api,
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
      final c = sheetContext.read<MySowConditionController>();
      return AssessmentFormSheet(
        sowNumber: sow.tagId,
        sowBreed: sow.breed,
        stage: stage,
        breeding: breeding,
        // With a task, its strip shows when she was last assessed instead.
        previousAssessment: task == null ? previousAssessment : null,
        successMessageKey: task != null
            ? 'taskCompletedTitle'
            : 'assessmentSavedToHistory',
        // Why this assessment: the Owner's task.
        top: task == null
            ? null
            : AssessmentTaskContext.pending(
                task: task,
                // Health Assessment tasks are only ever created by the Owner.
                assignedByName: (task.createdByName ?? '').isNotEmpty
                    ? task.createdByName
                    : sheetContext
                          .read<MyCaretakerController>()
                          .record
                          ?.ownerName,
                previousAssessmentAt: previousAssessment?.createdAt,
              ),
        submit: (answers, notes, photos) async {
          final saved = await c.createAssessmentV2(
            sowId: sow.id,
            answers: answers,
            notes: notes,
            photos: photos,
            taskId: task?.id,
          );
          // The submission completed the task server-side — refresh Tasks.
          if (task != null && sheetContext.mounted) {
            sheetContext.read<MyTaskController>().load(silent: true);
          }
          made = true;
          return saved;
        },
        resultBuilder: (saved) => AssessmentViewBody(
          assessment: saved,
          saveAction: (id, text) => c.updateAssessment(id, actionTaken: text),
          loadHistory: c.api.myAssessmentHistory,
          loadSowHistory: c.api.myHistoryForSow,
          viewer: HistoryViewer.caretaker,
          recheck: RecheckActions(
            load: c.api.myRecheck,
            schedule: c.api.scheduleMyRecheck,
            // The Owner plans her next check — shown, not scheduled here.
            planFromCard: true,
            notPlannedKey: 'nextCheckOwnerPlans',
          ),
          onViewHistory: onViewHistory,
          careBreedingId: careBreedingId,
          careApi: sheetContext.read<MyVaccinationController?>()?.api,
          // One submission did both: say so plainly.
          banner: task == null
              ? null
              : _TaskCompletedBanner(
                  taskTitle: task.title,
                  completedBy: saved.submittedByName.isNotEmpty
                      ? saved.submittedByName
                      : (sheetContext
                                .read<AuthController>()
                                .profile
                                ?.displayName
                                .trim() ??
                            ''),
                ),
        ),
      );
    },
  );
  if (made) JustDone.mark([JustDone.sow(sow.id)], tag);
}

/// "Health Assessment Completed · Task Completed: … · Completed by: …".
class _TaskCompletedBanner extends StatelessWidget {
  const _TaskCompletedBanner({
    required this.taskTitle,
    required this.completedBy,
  });

  final String taskTitle;
  final String completedBy;

  @override
  Widget build(BuildContext context) => Container(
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
        const LucideIcon(
          Lucide.circleCheck,
          color: AppColors.emerald600,
          size: 22,
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                context.t('assessmentCompletedTitle'),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.emerald700,
                ),
              ),
              Text(
                '${context.t('taskCompletedTitle')}: $taskTitle',
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.emerald700,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                '${context.t('historyCompletedBy')}: ${completedBy.isEmpty ? '—' : completedBy}',
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.emerald700,
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

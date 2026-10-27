import 'package:flutter/material.dart';
import '../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/assessment_recheck.dart';
import '../../models/caretaker.dart';
import '../../models/health_assessment.dart';
import '../../models/task.dart';
import '../../state/caretaker_controller.dart';
import '../../state/health_assessment_controller.dart';
import '../../state/task_controller.dart';
import '../../state/vaccination_controller.dart';
import '../widgets/assessment_audit_info.dart';
import '../widgets/assessment_view_body.dart';
import 'plan_health_check_sheet.dart';

/// The earliest pending Health Assessment task for [sowId] — a caretaker's,
/// or the Owner's own recheck (no assignee). The same one her card shows.
Task? pendingHealthTaskFor(TaskController? c, String sowId) {
  final tasks = [
    ...?c?.caretakerManagementTasks,
    for (final t in c?.tasks ?? const <Task>[])
      if (t.assignedTo == null) t,
  ];
  final pending = [
    for (final t in tasks)
      if (t.isHealthAssessment && !t.completed && t.sowId == sowId) t,
  ]..sort((a, b) => '${a.dueDate} ${a.dueTime}'.compareTo('${b.dueDate} ${b.dueTime}'));
  return pending.firstOrNull;
}

/// The Owner's "Next check" in the check window: her planned Health
/// Assessment task, with the same planner as her card — only on her latest
/// check. Watched, so it follows her task. Same as Web.
NextCheckView? ownerNextCheck(BuildContext context, HealthAssessment a) {
  final tasks = context.watch<TaskController?>();
  final c = context.read<HealthAssessmentController>();
  final latest = c.assessmentsForSow(a.sowId).firstOrNull;
  if (latest == null || latest.id != a.id) return null;
  final sow = c.sows.where((s) => s.id == a.sowId).firstOrNull;
  final task = pendingHealthTaskFor(tasks, a.sowId);
  final caretakers = context.read<CaretakerController?>();
  final who = task?.assignedTo == null
      ? context.t('youLabel')
      : caretakers?.byId(task!.assignedTo)?.name ?? context.t('caretakerRoleWord');
  return NextCheckView(
    when: task == null
        ? null
        : '${formatDate(task.dueDate)}${task.dueTime.isNotEmpty ? ' · ${formatTimeString12h(task.dueTime)}' : ''}',
    who: who,
    caretaker: task?.assignedTo != null,
    onPlan: sow == null || tasks == null
        ? null
        : () => openPlanHealthCheckSheet(
              context,
              sow: sow,
              caretakers: caretakers?.caretakers ?? const <Caretaker>[],
              task: pendingHealthTaskFor(tasks, a.sowId),
              riskLevel: latest.riskLevel,
              tasks: tasks,
            ),
  );
}

/// "Also add to her care records": her cycle, while she's In Gestation or
/// After Farrowing (care records exist only then).
String? ownerCareBreedingId(BuildContext context, String sowId) {
  final row = context.read<HealthAssessmentController>().rows.where((r) => r.sowId == sowId).firstOrNull;
  if (row == null || (row.assessStage != 'gestation' && row.assessStage != 'lactating')) return null;
  return row.breeding?.id;
}

/// The check window for the Owner — see [AssessmentViewBody]. What was done
/// persists through the Owner `PATCH /api/health-assessments/:id`.
Future<void> openAssessmentViewSheet(
  BuildContext context,
  HealthAssessment assessment, {
  bool lastBadge = false,
  VoidCallback? onViewHistory,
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
    builder: (sheetContext) {
      final c = sheetContext.read<HealthAssessmentController>();
      return AssessmentViewBody(
        assessment: assessment,
        saveAction: (id, text) => c.updateAssessment(id, actionTaken: text),
        loadHistory: c.assessmentApi.history,
        loadSowHistory: c.assessmentApi.historyForSow,
        viewer: HistoryViewer.owner,
        recheck: RecheckActions(
          load: c.assessmentApi.recheck,
          schedule: c.assessmentApi.scheduleRecheck,
          planFromCard: true,
        ),
        next: (ctx) => ownerNextCheck(ctx, assessment),
        lastBadge: lastBadge,
        onViewHistory: onViewHistory,
        careBreedingId: ownerCareBreedingId(sheetContext, assessment.sowId),
        careApi: sheetContext.read<VaccinationController?>()?.api,
      );
    },
  );
}

import 'package:flutter/material.dart';
import '../../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../models/assessment_recheck.dart';
import '../../../models/health_assessment.dart';
import '../../../sow_condition/widgets/assessment_audit_info.dart';
import '../../../sow_condition/widgets/assessment_view_body.dart';
import '../../../state/my_sow_condition_controller.dart';
import '../../../state/vaccination_controller.dart';

/// "Also add to her care records": her cycle, while she's In Gestation or
/// After Farrowing (care records exist only then).
String? caretakerCareBreedingId(BuildContext context, String sowId) {
  final row = context.read<MySowConditionController>().rows.where((r) => r.sowId == sowId).firstOrNull;
  if (row == null || (row.assessStage != 'gestation' && row.assessStage != 'lactating')) return null;
  return row.breeding?.id;
}

/// Caretaker's own single-assessment view — the same [AssessmentViewBody] as
/// the Owner's. Action Taken persists through
/// `PATCH /api/health-assessments/mine/:id` instead of the Owner-only PATCH —
/// the backend independently re-verifies the sow is assigned to the caller.
Future<void> openCaretakerAssessmentViewSheet(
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
      final c = sheetContext.read<MySowConditionController>();
      return AssessmentViewBody(
        assessment: assessment,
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
        lastBadge: lastBadge,
        onViewHistory: onViewHistory,
        careBreedingId: caretakerCareBreedingId(sheetContext, assessment.sowId),
        careApi: sheetContext.read<MyVaccinationController?>()?.api,
      );
    },
  );
}

import 'package:flutter/material.dart';
import '../../core/motion.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../models/assessment_recheck.dart';
import '../../models/health_assessment.dart';
import '../../state/health_assessment_controller.dart';
import '../widgets/assessment_audit_info.dart';
import '../widgets/assessment_view_body.dart';

/// Figma Make `AssessmentViewModal` for the Owner: a hero view of a single
/// assessment — see [AssessmentViewBody]. Action Taken persists through the
/// Owner `PATCH /api/health-assessments/:id`.
Future<void> openAssessmentViewSheet(
  BuildContext context,
  HealthAssessment assessment,
) {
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
      );
    },
  );
}

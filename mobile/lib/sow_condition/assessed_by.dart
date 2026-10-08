import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';

import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../state/auth_controller.dart';

/// "Assessed By" from the viewer's point of view, as (translation key, name):
/// "You" when [viewerUid] submitted it; otherwise the submitter's role + name —
/// "Owner · Kurt" when the farm owner submitted it ([HealthAssessment.ownerId]),
/// "Caretaker · Maria" otherwise. Assessments carry no role field of their own.
({String key, String name}) assessedByParts(HealthAssessment a, String? viewerUid) {
  if (viewerUid != null && viewerUid.isNotEmpty && a.submittedBy == viewerUid) {
    return (key: 'assessedByYou', name: '');
  }
  final name = a.submittedByName.isNotEmpty ? a.submittedByName : '—';
  final byOwner = a.ownerId.isNotEmpty && a.submittedBy == a.ownerId;
  return (key: byOwner ? 'assessedByOwner' : 'assessedByCaretaker', name: name);
}

/// The "Assessed By" value for the signed-in viewer (Owner or Caretaker).
String assessedByText(BuildContext context, HealthAssessment a) {
  final parts = assessedByParts(a, context.read<AuthController>().user?.uid);
  return context.t(parts.key, {'name': parts.name});
}

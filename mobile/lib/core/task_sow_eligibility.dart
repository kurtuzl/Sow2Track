import '../models/sow.dart';
import '../models/task.dart';

/// Why a sow can't be a Health Monitoring task's related sow (a translation
/// key), or null when it can — same rule as Web's `taskSowIneligibility`.
/// Health Assessment is only for a caretaker's own assigned sows, and only
/// while the sow has an active gestation:
///  - with a caretaker selected, only sows assigned to that caretaker;
///  - only sows In Gestation (Open sows have nothing to assess).
/// Every other category keeps free selection (always null).
String? taskSowIneligibility(Sow sow, TaskCategory? category, String? caretakerId) {
  if (category != TaskCategory.healthMonitoring) return null;
  if (caretakerId != null && caretakerId.isNotEmpty && sow.assignedTo != caretakerId) {
    return 'sowNotThisCaretaker';
  }
  if (!sow.isInGestation) return 'healthSowNotInGestation';
  return null;
}

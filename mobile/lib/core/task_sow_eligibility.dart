import '../models/breeding.dart';
import '../models/sow.dart';
import '../models/task.dart';
import 'vaccination_timeline.dart';

/// Whether a sow can have a Health Risk Assessment now: every active (not
/// archived) sow can, at any stage — In Gestation, After Farrowing, Open, or
/// bred and waiting for her check. Same rule as the server. [stage] is kept
/// for callers that pass it.
bool canBeAssessed(Sow sow, [SowStage? stage]) => !sow.archived;

/// Why a sow can't be a Health Assessment task's related sow (a translation
/// key), or null when it can — same rule as Web's `taskSowIneligibility`.
/// A Health Assessment task is only for a caretaker's own assigned sows
/// (with a caretaker selected, only sows assigned to that caretaker), and
/// only for an active sow — at any stage.
/// Any other task (the switch off, or another category) keeps free selection
/// (always null).
String? taskSowIneligibility(
  Sow sow,
  bool healthAssessment,
  String? caretakerId, [
  SowStage? stage,
]) {
  if (!healthAssessment) return null;
  if (caretakerId != null &&
      caretakerId.isNotEmpty &&
      sow.assignedTo != caretakerId) {
    return 'sowNotThisCaretaker';
  }
  if (sow.archived) return 'healthSowNotInGestation';
  return null;
}

/// Why a sow can't be a Heat Check task's sow (a translation key), or null:
/// she must be waiting for her pregnancy check and, with a caretaker chosen,
/// be that caretaker's sow. No caretaker = the Owner's own task. Same as Web.
String? heatCheckSowIneligibility(
  Sow sow,
  String? caretakerId,
  SowStage? stage,
) {
  if (sow.archived || stage != SowStage.awaiting) return 'heatSowNotWaiting';
  if (caretakerId != null &&
      caretakerId.isNotEmpty &&
      sow.assignedTo != caretakerId) {
    return 'sowNotThisCaretaker';
  }
  return null;
}

/// The day she's on, for a Health Assessment: her gestation day (In
/// Gestation) or day after farrowing (After Farrowing); else null.
int? assessmentDayOf(List<Breeding> sowBreedings, String today) {
  final life = sowLifecycleOf(sowBreedings, today);
  final b = life.breeding;
  if (life.status == SowLifecycle.gestation && b != null) {
    final d = vaxDaysBetween(b.breedingDate, today);
    return d < 0 ? 0 : d;
  }
  if (life.status == SowLifecycle.lactating) {
    return lactationOf(sowBreedings, today)?.day;
  }
  return null;
}

/// An open Heat Check task whose sow is still waiting for her pregnancy
/// check: done by recording the check (never a tick). Unknown breedings
/// (still loading) count as waiting.
bool taskNeedsHeatCheck(Task task, List<Breeding>? breedings) {
  if (!task.isHeatCheck || task.completed) return false;
  if (breedings == null) return true;
  return breedings.any(
    (b) =>
        b.sowId == task.sowId &&
        !b.completed &&
        b.pregnancyStatus == Breeding.statusPending,
  );
}

/// An open Heat Check task whose pregnancy was already decided: "Not needed
/// any more" (it may be ticked or deleted).
bool heatCheckTaskNotNeeded(Task task, List<Breeding>? breedings) =>
    task.isHeatCheck &&
    !task.completed &&
    breedings != null &&
    !taskNeedsHeatCheck(task, breedings);

/// A Health Assessment task is done by assessing its sow — any active sow
/// can be assessed, at any stage (the server lets it be ticked done only
/// once she's archived). [breedings] / [today] are kept for callers.
bool taskNeedsAssessment(Task task, List<Breeding>? breedings, String today) =>
    task.isHealthAssessment;

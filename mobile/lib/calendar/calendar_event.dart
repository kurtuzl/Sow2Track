import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../models/breeding.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../models/vaccination_record.dart';
import '../core/vaccination_timeline.dart';

/// [vaccination]: a planned vaccine / medication / practice (a
/// `vaccination_records` row) on its scheduled date.
enum CalEventType { farrowing, task, vaccination }

/// Calendar-only category set — Figma `Calendar.tsx` `CAT_CONFIG`. Distinct from
/// [TaskCategory]: breeding-derived events are `expectedFarrowing` (emerald),
/// while the `farrowing` **task** category is green.
enum CalCategory {
  expectedFarrowing,
  farrowing,
  feeding,
  cleaning,
  healthMonitoring,
  general,

  /// Vaccination, Medication & Practice — every planned vaccine / medication
  /// / practice, and the task made for one (one category, same as Web).
  vaccination,
}

/// Pill / dot styling for a [CalCategory] — mirrors `Calendar.tsx` `CAT_CONFIG`.
class CalCategoryConfig {
  const CalCategoryConfig({
    required this.labelKey,
    required this.icon,
    required this.pillBackground,
    required this.pillForeground,
    required this.dot,
  });

  final String labelKey;
  final IconData icon;
  final Color pillBackground;
  final Color pillForeground;
  final Color dot;
}

const Map<CalCategory, CalCategoryConfig> _calConfig = {
  CalCategory.expectedFarrowing: CalCategoryConfig(
    labelKey: 'expectedFarrowingTitle',
    icon: Icons.savings_rounded,
    pillBackground: AppColors.emerald50,
    pillForeground: AppColors.emerald700,
    dot: AppColors.emerald500,
  ),
  CalCategory.farrowing: CalCategoryConfig(
    labelKey: 'categoryFarrowing',
    icon: Icons.savings_rounded,
    pillBackground: AppColors.green50,
    pillForeground: AppColors.green700,
    dot: AppColors.green500,
  ),
  CalCategory.feeding: CalCategoryConfig(
    labelKey: 'categoryFeeding',
    // Matches Web's Wheat (lucide-react) — a grain icon, not lawn grass.
    icon: Icons.grain_rounded,
    pillBackground: AppColors.blue50,
    pillForeground: AppColors.blue700,
    dot: AppColors.blue500,
  ),
  CalCategory.cleaning: CalCategoryConfig(
    labelKey: 'categoryCleaning',
    icon: Icons.water_drop_rounded,
    pillBackground: AppColors.purple50,
    pillForeground: AppColors.purple700,
    dot: AppColors.purple500,
  ),
  CalCategory.healthMonitoring: CalCategoryConfig(
    labelKey: 'categoryHealthMonitoring',
    icon: Icons.thermostat,
    pillBackground: AppColors.amber50,
    pillForeground: AppColors.amber700,
    dot: AppColors.amber500,
  ),
  CalCategory.vaccination: CalCategoryConfig(
    labelKey: 'categoryVaccination',
    icon: Icons.vaccines_rounded,
    pillBackground: AppColors.teal50,
    pillForeground: AppColors.teal700,
    dot: AppColors.teal500,
  ),
  CalCategory.general: CalCategoryConfig(
    labelKey: 'categoryGeneral',
    icon: Icons.checklist_rounded,
    pillBackground: AppColors.neutral100,
    pillForeground: AppColors.neutral600,
    dot: AppColors.neutral400,
  ),
};

CalCategoryConfig calCategoryConfig(CalCategory category) =>
    _calConfig[category]!;

CalCategory calCategoryFromTask(TaskCategory category) => switch (category) {
      TaskCategory.farrowing => CalCategory.farrowing,
      TaskCategory.feeding => CalCategory.feeding,
      TaskCategory.cleaning => CalCategory.cleaning,
      TaskCategory.healthMonitoring => CalCategory.healthMonitoring,
      TaskCategory.vaccination => CalCategory.vaccination,
      TaskCategory.general => CalCategory.general,
    };

/// One entry on the Calendar. Shape mirrors Figma `Calendar.tsx` `CalEvent`.
class CalEvent {
  const CalEvent({
    required this.id,
    required this.type,
    required this.category,
    required this.title,
    required this.sowNumber,
    required this.date,
    required this.sourceId,
    this.time,
    this.sowId,
    this.assignedTo,
    this.completed = false,
    this.planCategory,
  });

  /// A plan event's own type — `vaccine` / `medication` / `practice` —
  /// for its icon and label (its [category] is always [CalCategory.vaccination]).
  final String? planCategory;

  final String id;
  final CalEventType type;
  final CalCategory category;

  /// Card title. Farrowing: the sow number alone (the "— Expected Farrowing"
  /// suffix is appended at render time via `t('expectedFarrowingTitle')`, so
  /// this stays translation-free and unit-testable). Task: the task title.
  final String title;

  /// Sow tag shown as the pink pill, or null.
  final String? sowNumber;

  /// `yyyy-MM-dd`.
  final String date;

  /// Id of the breeding (farrowing) or task this event came from.
  final String sourceId;

  /// `HH:mm` — tasks only.
  final String? time;

  final String? sowId;

  /// The `Caretaker.id` (relationship doc id) this task is assigned to, or
  /// null for a farrowing event or an unassigned task. Resolved to a display
  /// name at render time by the screen (which already has the caretaker
  /// list loaded), not here — this stays a pure projection of `Task`.
  final String? assignedTo;

  /// Tasks only — a completed task can still become an event when
  /// [buildCalendarEvents] is called with `includeCompletedTasks: true` (the
  /// Selected Day panel), and needs this to render its muted "Completed"
  /// state. Always false for a farrowing event, which [buildCalendarEvents]
  /// never includes once completed, so there is no completed-farrowing
  /// event to represent.
  final bool completed;

  bool get isTask => type == CalEventType.task;

  /// A task or a plan — something to do, that can be overdue or done.
  bool get isToDo => type != CalEventType.farrowing;
}

/// Builds the merged event list exactly as Figma `Calendar.tsx` does:
///  - one `expected-farrowing` event per **non-completed** breeding, on its
///    `expectedFarrowingDate`, titled `"<sowNumber> — Expected Farrowing"`;
///  - one task event per task, on its `dueDate` — completed ones included
///    only when [includeCompletedTasks] is true (the Calendar screens'
///    Selected Day / All Events list, so a completed task stays visible
///    there instead of vanishing); every other caller (e.g. Home's own
///    "upcoming" projection) keeps the original completed-excluded
///    behavior by leaving this at its default.
///
/// No separate calendar-events collection — a pure projection of the live
/// `/api/breedings` and `/api/tasks` data. Sorted by date ascending.
///
/// [plans]: the farm's planned vaccines / medications / practices — one event
/// each on its scheduled date (none for an undated one, or a before-farrowing
/// plan she never reached). A task made for a plan isn't shown again: the
/// plan is the one entry (same as Web).
List<CalEvent> buildCalendarEvents({
  required List<Breeding> breedings,
  required List<Task> tasks,
  required List<Sow> sows,
  bool includeCompletedTasks = false,
  List<VaccinationRecord> plans = const [],
}) {
  final events = <CalEvent>[];

  for (final b in breedings) {
    if (b.completed) continue;
    events.add(CalEvent(
      id: 'breeding-${b.id}',
      type: CalEventType.farrowing,
      category: CalCategory.expectedFarrowing,
      title: b.sowNumber,
      sowNumber: b.sowNumber,
      date: b.expectedFarrowingDate,
      sourceId: b.id,
    ));
  }

  Sow? sowById(String? id) {
    if (id == null) return null;
    for (final s in sows) {
      if (s.id == id) return s;
    }
    return null;
  }

  final shownPlans = <String>{};
  for (final r in plans) {
    final date = r.scheduledDate;
    if (date == null || date.isEmpty) continue;
    Breeding? breeding;
    for (final b in breedings) {
      if (b.id == r.breedingId) breeding = b;
    }
    if (isMissedBeforeFarrowing(r, breeding)) continue;
    shownPlans.add(r.id);
    if (r.completed && !includeCompletedTasks) continue;
    events.add(CalEvent(
      id: 'plan-${r.id}',
      type: CalEventType.vaccination,
      category: CalCategory.vaccination,
      title: r.name,
      sowNumber: sowById(r.sowId)?.tagId,
      date: date,
      sourceId: r.id,
      completed: r.completed,
      sowId: r.sowId,
      assignedTo: r.task?.assignedTo,
      planCategory: r.category,
    ));
  }

  for (final t in tasks) {
    if (t.completed && !includeCompletedTasks) continue;
    // Shown once — as its plan.
    final planId = t.vaccinationRecordId;
    if (planId != null && shownPlans.contains(planId)) continue;
    final sow = sowById(t.sowId);
    events.add(CalEvent(
      id: 'task-${t.id}',
      type: CalEventType.task,
      category: calCategoryFromTask(t.category),
      title: t.title,
      sowNumber: sow?.tagId,
      date: t.dueDate,
      time: t.dueTime,
      sourceId: t.id,
      completed: t.completed,
      sowId: t.sowId,
      assignedTo: t.assignedTo,
    ));
  }

  events.sort((a, b) => a.date.compareTo(b.date));
  return events;
}

/// Whether [event] passes the active category filter (`null` = "All Events").
bool eventMatchesFilter(CalEvent event, CalCategory? filter) =>
    filter == null || event.category == filter;

/// Display priority for the Calendar's event list — lower sorts first:
/// overdue tasks, then upcoming tasks, then farrowing/other active events,
/// with completed tasks sinking to their own group at the bottom regardless
/// of type. Delegates to the shared [taskStatus] (core/date_utils.dart) —
/// the same "overdue" definition TaskController/MyTaskController/TasksPage
/// already use — rather than a separate Calendar-only calculation. Shared by
/// both calendar_screen.dart (Owner) and caretaker_calendar_screen.dart.
int calendarEventTier(CalEvent event) {
  if (event.isToDo) {
    switch (taskStatus(completed: event.completed, dueDate: event.date)) {
      case TaskStatus.overdue:
        return 0;
      case TaskStatus.upcoming:
        return 1;
      case TaskStatus.completed:
        return 3;
    }
  }
  return 2;
}

/// Sorts [events] for display: by [calendarEventTier] first, then by date
/// within each tier. A stable sort, so same-tier/same-date events keep their
/// original relative order.
List<CalEvent> sortCalendarEventsForDisplay(List<CalEvent> events) {
  final sorted = [...events];
  sorted.sort((a, b) {
    final tierCompare = calendarEventTier(a).compareTo(calendarEventTier(b));
    if (tierCompare != 0) return tierCompare;
    return a.date.compareTo(b.date);
  });
  return sorted;
}

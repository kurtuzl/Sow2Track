import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../shared/widgets/lucide_icons.dart';
import '../core/date_utils.dart';
import '../core/owner_work.dart' show planWritable;
import '../models/breeding.dart';
import '../models/sow.dart';
import '../models/task.dart';
import '../models/vaccination_record.dart';
import '../core/vaccination_timeline.dart';
import '../core/heat_calendar.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../shared/widgets/pig_icons.dart';
import '../shared/widgets/health_icon.dart';

/// [vaccination]: a planned vaccine / medication / practice (a
/// `vaccination_records` row) on its scheduled date.
/// [heat]: a heat check window (Day 18–24 / 38–45) of a bred sow.
enum CalEventType { farrowing, task, vaccination, heat }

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

  /// Heat Check tasks (guided pregnancy check).
  heatCheck,
}

/// Pill / dot styling for a [CalCategory] — mirrors `Calendar.tsx` `CAT_CONFIG`.
class CalCategoryConfig {
  const CalCategoryConfig({
    required this.labelKey,
    required this.icon,
    required this.glyph,
    required this.pillBackground,
    required this.pillForeground,
    required this.pillBorder,
    required this.dot,
  });

  final String labelKey;
  final LucideGlyph icon;

  /// The same icon Web shows (Lucide).
  final LucideGlyph glyph;
  final Color pillBackground;
  final Color pillForeground;

  /// A soft border in the text's colour.
  final Color pillBorder;
  final Color dot;
}

// Same colours as Web: Heat Check yellow, Health Assessment green, Care
// pink, Expected Farrowing green (same as gestation), Health Assessment
// a deeper green (#047857), farm tasks blue / cyan / orange.
const Map<CalCategory, CalCategoryConfig> _calConfig = {
  CalCategory.expectedFarrowing: CalCategoryConfig(
    labelKey: 'expectedFarrowingTitle',
    icon: Lucide.clipboardList,
    glyph: Lucide.clipboardList,
    pillBackground: AppColors.emerald50,
    pillForeground: AppColors.emerald700,
    pillBorder: AppColors.emerald200,
    dot: AppColors.emerald500,
  ),
  CalCategory.farrowing: CalCategoryConfig(
    labelKey: 'categoryFarrowing',
    icon: Lucide.clipboardList,
    glyph: Lucide.clipboardList,
    pillBackground: AppColors.blue50,
    pillForeground: AppColors.blue700,
    pillBorder: AppColors.blue200,
    dot: AppColors.blue500,
  ),
  CalCategory.feeding: CalCategoryConfig(
    labelKey: 'categoryFeeding',
    icon: Lucide.clipboardList,
    glyph: Lucide.clipboardList,
    pillBackground: AppColors.orange50,
    pillForeground: AppColors.orange700,
    pillBorder: AppColors.orange200,
    dot: AppColors.orange500,
  ),
  CalCategory.cleaning: CalCategoryConfig(
    labelKey: 'categoryCleaning',
    icon: Lucide.clipboardList,
    glyph: Lucide.clipboardList,
    pillBackground: AppColors.cyan50,
    pillForeground: AppColors.cyan700,
    pillBorder: AppColors.cyan200,
    dot: AppColors.cyan500,
  ),
  CalCategory.healthMonitoring: CalCategoryConfig(
    labelKey: 'categoryHealthMonitoring',
    icon: healthGlyph,
    glyph: healthGlyph,
    pillBackground: AppColors.emerald100,
    pillForeground: AppColors.emerald800,
    pillBorder: AppColors.emerald300,
    dot: AppColors.emerald700,
  ),
  CalCategory.vaccination: CalCategoryConfig(
    labelKey: 'categoryVaccination',
    icon: Lucide.syringe,
    glyph: Lucide.syringe,
    pillBackground: AppColors.pink50,
    pillForeground: AppColors.pink700,
    pillBorder: AppColors.pink200,
    dot: AppColors.pink500,
  ),
  CalCategory.heatCheck: CalCategoryConfig(
    labelKey: 'categoryHeatCheck',
    icon: Lucide.clipboardCheck,
    glyph: Lucide.clipboardCheck,
    pillBackground: AppColors.amber50,
    pillForeground: AppColors.amber700,
    pillBorder: AppColors.amber200,
    dot: AppColors.amber500,
  ),
  // Farm Task — every everyday job (General, Cleaning, Feeding…), cyan.
  CalCategory.general: CalCategoryConfig(
    labelKey: 'kindFarmTask',
    icon: Lucide.clipboardList,
    glyph: Lucide.clipboardList,
    pillBackground: AppColors.cyan50,
    pillForeground: AppColors.cyan700,
    pillBorder: AppColors.cyan200,
    dot: AppColors.cyan500,
  ),
};

CalCategoryConfig calCategoryConfig(CalCategory category) =>
    _calConfig[category]!;

/// A kind's icon. Expected Farrowing is the sow head (same as the Sows &
/// Boars cards, and Web).
Widget calCategoryIcon(
  CalCategory category, {
  double size = 20,
  Color? color,
}) => category == CalCategory.expectedFarrowing
    ? PigIcon(PigIconKind.sow, size: size + 2, color: color)
    : LucideIcon(calCategoryConfig(category).glyph, size: size, color: color);

CalCategory calCategoryFromTask(TaskCategory category) => switch (category) {
  // Old Farrowing tasks read as General (Expected Farrowing is its own).
  TaskCategory.farrowing => CalCategory.general,
  // Farm Task: one kind for every everyday job.
  TaskCategory.feeding => CalCategory.general,
  TaskCategory.cleaning => CalCategory.general,
  TaskCategory.healthMonitoring => CalCategory.healthMonitoring,
  TaskCategory.vaccination => CalCategory.vaccination,
  TaskCategory.heatCheck => CalCategory.heatCheck,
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
    this.heat,
    this.tentative = false,
    this.heatOpenUntil,
  });

  /// A late Heat Check task whose window is still open: its last day —
  /// shown "Still time until …" in amber, not Overdue.
  final String? heatOpenUntil;

  /// A heat check window ([CalEventType.heat]).
  final HeatWindowEntry? heat;

  /// Expected farrowing of a breeding not yet confirmed — "if pregnant".
  final bool tentative;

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
  // Heat check windows — from the farm's (or the caretaker's) recorded checks.
  List<PregnancyCheck>? checks,
}) {
  final events = <CalEvent>[];

  for (final b in breedings) {
    // Never for a breeding marked unsuccessful (she won't farrow from it).
    if (b.completed || b.pregnancyStatus == Breeding.statusUnsuccessful) {
      continue;
    }
    events.add(
      CalEvent(
        tentative: b.pregnancyStatus == Breeding.statusPending,
        id: 'breeding-${b.id}',
        type: CalEventType.farrowing,
        category: CalCategory.expectedFarrowing,
        title: b.sowNumber,
        sowNumber: b.sowNumber,
        date: b.expectedFarrowingDate,
        sourceId: b.id,
      ),
    );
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
    // Not needed any more (pregnancy lost, sow died…): history only.
    if (r.isNotNeeded) continue;
    Breeding? breeding;
    for (final b in breedings) {
      if (b.id == r.breedingId) breeding = b;
    }
    if (isMissedBeforeFarrowing(r, breeding)) continue;
    // Dated from her actual farrowing day — no fixed day until she farrows.
    if (waitsForFarrowingDay(r, breeding)) continue;
    // Open care that can't be done any more (its cycle ended) is history —
    // on Vaccination & Care, not the calendar.
    if (!r.completed &&
        (breeding?.completed ?? false) &&
        !planWritable(r, breedings, todayString())) {
      continue;
    }
    shownPlans.add(r.id);
    if (r.completed && !includeCompletedTasks) continue;
    events.add(
      CalEvent(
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
      ),
    );
  }

  // An open Heat Check task is drawn as its check's window (any day in it
  // does the check) — below, with the windows — not on its due day.
  final today = todayString();
  final heatTaskByCheck = <String, Task>{};
  if (checks != null) {
    for (final t in tasks) {
      if (!t.isHeatCheck || t.completed) continue;
      final w = heatTaskWindow(sowId: t.sowId, dueDate: t.dueDate, breedings: breedings, checks: checks, today: today);
      if (w != null && today.compareTo(w.to) <= 0) heatTaskByCheck['${t.sowId}#${w.round}'] = t;
    }
  }

  for (final t in tasks) {
    if (t.completed && !includeCompletedTasks) continue;
    // Shown once — as its plan.
    final planId = t.vaccinationRecordId;
    if (planId != null && shownPlans.contains(planId)) continue;
    if (heatTaskByCheck.containsValue(t)) continue;
    final sow = sowById(t.sowId);
    events.add(
      CalEvent(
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
        heatOpenUntil: t.isHeatCheck && checks != null
            ? heatTaskOpenUntil(
                sowId: t.sowId,
                completed: t.completed,
                breedings: breedings,
                checks: checks,
                today: todayString(),
              )
            : null,
      ),
    );
  }

  // Heat check windows — the same rules as the Gestation card. A check with
  // an open Heat Check task is that task, drawn over the same days; her other
  // check still shows as usual.
  if (checks != null) {
    for (final h in heatWindowEntries(breedings, checks, const {}, today)) {
      if (h.state == 'done' && !includeCompletedTasks) continue;
      final task = h.state == 'upcoming' || h.state == 'due' ? heatTaskByCheck['${h.sowId}#${h.round}'] : null;
      if (task != null) {
        events.add(
          CalEvent(
            id: h.id,
            type: CalEventType.task,
            category: CalCategory.heatCheck,
            title: task.title,
            sowNumber: h.sowNumber,
            date: h.date,
            time: task.dueTime,
            sourceId: task.id,
            completed: false,
            sowId: h.sowId,
            assignedTo: task.assignedTo,
            heat: h,
          ),
        );
        continue;
      }
      events.add(
        CalEvent(
          id: h.id,
          type: CalEventType.heat,
          category: CalCategory.heatCheck,
          title: h.sowNumber,
          sowNumber: h.sowNumber,
          date: h.date,
          sourceId: h.breedingId,
          sowId: h.sowId,
          // Nobody has this check yet (a Heat Check task would replace it).
          assignedTo: null,
          completed: h.state == 'done',
          heat: h,
        ),
      );
    }
  }

  events.sort((a, b) => a.date.compareTo(b.date));
  return events;
}

/// "1st heat check · Oct 9 – Oct 15", "… missed …", or what was found.
String heatEventLabel(BuildContext context, HeatWindowEntry h) {
  String short(String d) =>
      context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
  final round = context.t(h.round == 1 ? 'heatRowFirst' : 'heatRowSecond');
  if (h.state == 'done' && h.doneKey != null) {
    return '$round · ${context.t(h.doneKey!, {'day': h.doneDay ?? 0})}';
  }
  return context.t(h.state == 'missed' ? 'heatCalMissed' : 'heatCalWindow', {
    'round': round,
    'from': short(h.from),
    'to': short(h.to),
  });
}

/// Overdue on the calendar: a past-due open task / plan, or a missed heat
/// check window — not a late heat check task while her window is still open.
bool calendarEventOverdue(CalEvent event) {
  final heat = event.heat;
  if (heat != null) return heat.state == 'missed';
  // Confirmed pregnant, past her expected date, not farrowed yet.
  if (event.type == CalEventType.farrowing) {
    return !event.tentative && event.date.compareTo(todayString()) < 0;
  }
  if (event.heatOpenUntil != null) return false;
  return event.isToDo &&
      !event.completed &&
      event.date.compareTo(todayString()) < 0;
}

/// Where an open event sits in the list (no day picked): past its day →
/// 'overdue' (one group, first) — except an open heat check window, which is
/// today's; else its own day. Same as Web.
String calendarListKey(CalEvent event, [String? today]) {
  final t = today ?? todayString();
  if (event.date.compareTo(t) >= 0) return event.date;
  final heat = event.heat;
  final stillOpen = (heat != null && heat.to.compareTo(t) >= 0) || event.heatOpenUntil != null;
  return stillOpen ? t : 'overdue';
}

/// The counts beside the month: Overdue · Due today · Next 7 days (open
/// events only). Same as Web.
({int overdue, int today, int week}) calendarQuickCounts(Iterable<CalEvent> events) {
  final t = todayString();
  final weekEnd = dateString(parseDate(t)!.add(const Duration(days: 7)));
  var overdue = 0, today = 0, week = 0;
  for (final e in events) {
    if (e.isToDo && e.completed) continue;
    final key = calendarListKey(e, t);
    if (key == 'overdue') {
      overdue++;
    } else if (key == t) {
      today++;
    } else if (key.compareTo(weekEnd) <= 0) {
      week++;
    }
  }
  return (overdue: overdue, today: today, week: week);
}

/// Whether [event] is in the picked count ('overdue' / 'today' / 'week';
/// null — all).
bool calendarQuickMatch(CalEvent event, String? quick) {
  if (quick == null) return true;
  if (event.isToDo && event.completed) return false;
  final t = todayString();
  final key = calendarListKey(event, t);
  return switch (quick) {
    'overdue' => key == 'overdue',
    'today' => key == t,
    _ => key != 'overdue' &&
        key.compareTo(t) > 0 &&
        key.compareTo(dateString(parseDate(t)!.add(const Duration(days: 7)))) <= 0,
  };
}

/// An open heat check window (upcoming / due) — shown as a line under each of
/// its days and listed once, not as one item per day.
bool isOpenHeatWindow(CalEvent event) {
  final h = event.heat;
  return h != null && (h.state == 'upcoming' || h.state == 'due');
}

/// Whether [event] belongs on [iso]'s day: an open heat window on any of its
/// days, everything else on its own date.
bool calendarEventOnDay(CalEvent event, String iso) {
  final h = event.heat;
  if (h != null && isOpenHeatWindow(event)) {
    return iso.compareTo(h.from) >= 0 && iso.compareTo(h.to) <= 0;
  }
  return event.date == iso;
}

/// Whether [event] passes the active category filter (`null` = "All Events").
bool eventMatchesFilter(CalEvent event, CalCategory? filter) =>
    filter == null || calKindOf(event.category) == filter;

/// The Calendar "Kind of work" an item belongs to: General stands for Farm
/// tasks — General, Cleaning and the old kinds (each keeps its own label).
CalCategory calKindOf(CalCategory c) => switch (c) {
  CalCategory.feeding ||
  CalCategory.cleaning ||
  CalCategory.farrowing => CalCategory.general,
  _ => c,
};

/// Calendar "Kind of work" chips: All, Expected Farrowing, Heat Check,
/// Health Assessment, Care, Farm Tasks (same as Web).
const List<({String labelKey, CalCategory? value})> calendarKindOptions = [
  (labelKey: 'filterAll', value: null),
  (labelKey: 'expectedFarrowingTitle', value: CalCategory.expectedFarrowing),
  (labelKey: 'kindHeatCheck', value: CalCategory.heatCheck),
  (labelKey: 'kindHealthCheck', value: CalCategory.healthMonitoring),
  (labelKey: 'kindCare', value: CalCategory.vaccination),
  (labelKey: 'kindFarmTasks', value: CalCategory.general),
];

/// The chip's name for a kind of work.
String calKindLabelKey(CalCategory c) => calendarKindOptions
    .firstWhere(
      (o) => o.value == c,
      orElse: () => (labelKey: calCategoryConfig(c).labelKey, value: c),
    )
    .labelKey;

/// Display priority for the Calendar's event list — lower sorts first:
/// overdue tasks, then upcoming tasks, then farrowing/other active events,
/// with completed tasks sinking to their own group at the bottom regardless
/// of type. Delegates to the shared [taskStatus] (core/date_utils.dart) —
/// the same "overdue" definition TaskController/MyTaskController/TasksPage
/// already use — rather than a separate Calendar-only calculation. Shared by
/// both calendar_screen.dart (Owner) and caretaker_calendar_screen.dart.
int calendarEventTier(CalEvent event) {
  final heat = event.heat;
  if (heat != null) {
    return heat.state == 'missed'
        ? 0
        : heat.state == 'done'
        ? 3
        : 1;
  }
  if (event.isToDo) {
    switch (taskStatus(
      completed: event.completed,
      dueDate: event.date,
      dueTime: event.time,
    )) {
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

/// The month grid's heat lines for one day: one slot per lane (null — no
/// window in that lane today; false — in her window; true — her last day),
/// and how many more windows than the lanes shown.
typedef HeatDayLines = ({List<bool?> lanes, int more});

/// Most heat lines a day shows; more windows read "+N".
const int maxHeatLanes = 3;

/// A lane (row of lines) for each open heat window in [events] that touches
/// [from]–[to] (the visible month): the first lane free over all its days, so
/// a sow keeps her own line across the week.
Map<String, int> heatWindowLanes(Iterable<CalEvent> events, String from, String to) {
  final open = [
    for (final e in events)
      if (isOpenHeatWindow(e) && e.heat!.from.compareTo(to) <= 0 && e.heat!.to.compareTo(from) >= 0) e,
  ]..sort((a, b) {
      final byStart = a.heat!.from.compareTo(b.heat!.from);
      return byStart != 0 ? byStart : (a.sowNumber ?? '').compareTo(b.sowNumber ?? '');
    });
  final laneEnds = <String>[];
  final out = <String, int>{};
  for (final e in open) {
    var lane = laneEnds.indexWhere((end) => end.compareTo(e.heat!.from) < 0);
    if (lane == -1) {
      lane = laneEnds.length;
      laneEnds.add(e.heat!.to);
    } else {
      laneEnds[lane] = e.heat!.to;
    }
    out[e.id] = lane;
  }
  return out;
}

/// [iso]'s heat lines: [laneCount] slots (the month's lanes, at most
/// [maxHeatLanes]) so every day's lines line up.
HeatDayLines heatLinesForDay(Iterable<CalEvent> events, Map<String, int> lanes, int laneCount, String iso) {
  final slots = List<bool?>.filled(laneCount, null);
  var more = 0;
  for (final e in events) {
    final lane = lanes[e.id];
    if (lane == null || !calendarEventOnDay(e, iso)) continue;
    if (lane < laneCount) {
      slots[lane] = iso == e.heat!.to;
    } else {
      more++;
    }
  }
  return (lanes: slots, more: more);
}

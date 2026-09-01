import '../core/task_categories.dart';
import '../models/breeding.dart';
import '../models/sow.dart';
import '../models/task.dart';

enum CalEventType { farrowing, task }

/// One entry on the calendar — a farrowing-due date derived from a breeding, or
/// a task due date. Mirrors the Web `CalEvent` shape in
/// `web/src/pages/calendar/CalendarPage.tsx`.
class CalEvent {
  const CalEvent({
    required this.id,
    required this.type,
    required this.date,
    required this.primary,
    required this.secondary,
    required this.category,
    required this.sourceId,
    this.sowId,
  });

  final String id;
  final CalEventType type;

  /// `yyyy-MM-dd`.
  final String date;
  final String primary;
  final String secondary;
  final TaskCategory category;

  /// Id of the breeding (farrowing) or task this event came from.
  final String sourceId;
  final String? sowId;
}

/// Builds the merged event list exactly as the Web Calendar does:
///  - one `farrowing` event per **non-completed** breeding, on its
///    `expectedFarrowingDate`;
///  - one `task` event per **non-completed** task, on its `dueDate`, whose
///    primary line is the related sow's tag (if any) else the task title.
///
/// No separate calendar-events collection — the calendar is a pure projection
/// of the live `/api/breedings` and `/api/tasks` data.
List<CalEvent> buildCalendarEvents({
  required List<Breeding> breedings,
  required List<Task> tasks,
  required List<Sow> sows,
}) {
  final events = <CalEvent>[];

  for (final b in breedings) {
    if (b.completed) continue;
    events.add(CalEvent(
      id: 'f-${b.id}',
      type: CalEventType.farrowing,
      date: b.expectedFarrowingDate,
      primary: b.sowNumber,
      secondary: 'Farrowing Due',
      category: TaskCategory.farrowing,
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

  for (final t in tasks) {
    if (t.completed) continue;
    final relatedSow = sowById(t.sowId);
    events.add(CalEvent(
      id: 't-${t.id}',
      type: CalEventType.task,
      date: t.dueDate,
      primary: relatedSow != null ? relatedSow.tagId : t.title,
      secondary: relatedSow != null
          ? t.title
          : categoryConfig(t.category).label,
      category: t.category,
      sourceId: t.id,
      sowId: t.sowId,
    ));
  }

  return events;
}

/// Whether [event] passes the active category filter (`null` = "All").
bool eventMatchesFilter(CalEvent event, TaskCategory? filter) =>
    filter == null || event.category == filter;

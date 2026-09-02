import '../models/breeding.dart';
import '../models/sow.dart';
import '../models/task.dart';

enum CalEventType { farrowing, task }

/// One entry on the Calendar — a farrowing-due date derived from a breeding, or
/// a task due date. Shape mirrors the Figma Make `pages/Calendar.tsx` `CalEvent`
/// (`title`, `sowNumber`, `date`, optional `time`, `isTask`).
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
  });

  final String id;
  final CalEventType type;
  final TaskCategory category;

  /// Card title. Farrowing: `"<sow> — Expected Farrowing"`. Task: the task title.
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

  bool get isTask => type == CalEventType.task;
}

/// Builds the merged event list exactly as the Figma `Calendar.tsx` does:
///  - one `farrowing` event per **non-completed** breeding, on its
///    `expectedFarrowingDate`, titled `"<sowNumber> — Expected Farrowing"`;
///  - one `task` event per **non-completed** task, on its `dueDate`.
///
/// No separate calendar-events collection — a pure projection of the live
/// `/api/breedings` and `/api/tasks` data. Sorted by date ascending.
List<CalEvent> buildCalendarEvents({
  required List<Breeding> breedings,
  required List<Task> tasks,
  required List<Sow> sows,
}) {
  final events = <CalEvent>[];

  for (final b in breedings) {
    if (b.completed) continue;
    events.add(CalEvent(
      id: 'breeding-${b.id}',
      type: CalEventType.farrowing,
      category: TaskCategory.farrowing,
      title: '${b.sowNumber} — Expected Farrowing',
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

  for (final t in tasks) {
    if (t.completed) continue;
    final sow = sowById(t.sowId);
    events.add(CalEvent(
      id: 'task-${t.id}',
      type: CalEventType.task,
      category: t.category,
      title: t.title,
      sowNumber: sow?.tagId,
      date: t.dueDate,
      time: t.dueTime,
      sourceId: t.id,
      sowId: t.sowId,
    ));
  }

  events.sort((a, b) => a.date.compareTo(b.date));
  return events;
}

/// Whether [event] passes the active category filter (`null` = "All").
bool eventMatchesFilter(CalEvent event, TaskCategory? filter) =>
    filter == null || event.category == filter;

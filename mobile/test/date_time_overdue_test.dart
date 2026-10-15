// A task is Overdue once its day is over — or, on its day, once its time
// has passed. A task with no time waits until the day ends. Same as Web.

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/date_utils.dart';

String _hhmm(DateTime d) => '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

void main() {
  test('today: a time already passed is Overdue; a later time is not', () {
    final now = nowInManila();
    final today = todayString();
    final earlier = now.subtract(const Duration(minutes: 2));
    final later = now.add(const Duration(minutes: 2));
    // Skip the edges of the day, where ±2 minutes crosses midnight.
    if (earlier.day == now.day) {
      expect(taskStatus(completed: false, dueDate: today, dueTime: _hhmm(earlier)), TaskStatus.overdue);
    }
    if (later.day == now.day) {
      expect(taskStatus(completed: false, dueDate: today, dueTime: _hhmm(later)), TaskStatus.upcoming);
    }
    expect(taskStatus(completed: false, dueDate: today), TaskStatus.upcoming);
    expect(taskStatus(completed: true, dueDate: today, dueTime: '00:00'), TaskStatus.completed);
  });
}

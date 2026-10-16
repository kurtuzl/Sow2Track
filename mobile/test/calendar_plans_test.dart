// Calendar — planned vaccines / medications / practices are ONE category,
// "Vaccination, Medication & Practice", each keeping its own type; a plan
// handed to a caretaker as a task shows once, as the plan.

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/calendar/calendar_event.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/models/vaccination_record.dart';

Sow _sow() => Sow.fromJson({
  'id': 's1',
  'tagId': 'SW-001',
  'breed': 'Yorkshire',
  'weight': '',
  'status': 'In Gestation',
  'notes': '',
  'archived': false,
  'ownerId': 'owner-1',
});

VaccinationRecord _plan(
  String id,
  String category, {
  String? date = '2026-12-04',
  String timingKey = '3w-bf',
  bool completed = false,
  Map<String, Object?>? task,
}) => VaccinationRecord.fromJson({
  'id': id,
  'sowId': 's1',
  'breedingId': 'b1',
  'type': 'sow',
  'name': 'Plan $id',
  'category': category,
  'notes': '',
  'timingKey': timingKey,
  'scheduledDate': date,
  'completed': completed,
  'isAdHoc': false,
  'task': task,
});

Task _task(String id, {String? planId, String category = 'vaccination'}) =>
    Task.fromJson({
      'id': id,
      'title': 'Task $id',
      'category': category,
      'sowId': 's1',
      'dueDate': '2026-12-04',
      'completed': false,
      'ownerId': 'owner-1',
      'assignedTo': 'c1',
      'action': planId == null ? null : 'vaccination_record',
      'vaccinationRecordId': planId,
    });

Breeding _breeding({String? farrowingDate}) => Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'SW-001',
  'breed': 'Yorkshire',
  'breedingDate': '2026-08-15',
  'gestationDays': 114,
  'expectedFarrowingDate': '2026-12-07',
  'boarId': 'BR-1',
  'notes': '',
  'pregnancyStatus': 'confirmed',
  'breedingAttempts': const [],
  'completed': farrowingDate != null,
  'farrowingDate': ?farrowingDate,
  'ownerId': 'owner-1',
});

void main() {
  test('every plan is one "Vaccination, Medication & Practice" event, keeping its own type', () {
    final events = buildCalendarEvents(
      breedings: [_breeding()],
      tasks: const [],
      sows: [_sow()],
      plans: [
        _plan('v1', 'vaccine'),
        _plan('v2', 'medication'),
        _plan('v3', 'practice'),
      ],
    );
    final plans = events
        .where((e) => e.type == CalEventType.vaccination)
        .toList();
    expect(plans, hasLength(3));
    expect(plans.every((e) => e.category == CalCategory.vaccination), isTrue);
    expect(plans.map((e) => e.planCategory), [
      'vaccine',
      'medication',
      'practice',
    ]);
    expect(plans.first.sowNumber, 'SW-001');
    expect(plans.first.isToDo, isTrue);
    // One filter chip shows all three.
    expect(
      plans.where((e) => eventMatchesFilter(e, CalCategory.vaccination)),
      hasLength(3),
    );
    expect(
      plans.where((e) => eventMatchesFilter(e, CalCategory.healthMonitoring)),
      isEmpty,
    );
  });

  test("a plan handed to a caretaker shows ONCE — as the plan, with who's doing it", () {
    final events = buildCalendarEvents(
      breedings: [_breeding()],
      tasks: [
        _task('t1', planId: 'v1'),
        _task('t2', category: 'feeding'),
      ],
      sows: [_sow()],
      plans: [
        _plan(
          'v1',
          'vaccine',
          task: {
            'id': 't1',
            'assignedTo': 'c1',
            'assigneeName': 'Maria',
            'completed': false,
          },
        ),
      ],
    );
    expect(events.where((e) => e.sourceId == 't1'), isEmpty);
    final plan = events.singleWhere((e) => e.sourceId == 'v1');
    expect(plan.assignedTo, 'c1');
    expect(
      events.where((e) => e.sourceId == 't2'),
      hasLength(1),
    ); // other tasks stay
  });

  test(
    'a plan task whose plan is not shown still appears, in that category',
    () {
      final events = buildCalendarEvents(
        breedings: [_breeding()],
        tasks: [_task('t1', planId: 'v-unknown')],
        sows: [_sow()],
      );
      expect(
        events.singleWhere((e) => e.isTask).category,
        CalCategory.vaccination,
      );
    },
  );

  test('no event for an undated plan, or a before-farrowing plan she never reached', () {
    // She farrowed 5 days ago and is nursing (her after-farrowing care is
    // still open).
    final farrowed = vaxAddDays(todayString(), -5);
    final events = buildCalendarEvents(
      breedings: [_breeding(farrowingDate: farrowed)],
      tasks: const [],
      sows: [_sow()],
      includeCompletedTasks: true,
      plans: [
        _plan('undated', 'vaccine', date: null, timingKey: '1w-af'),
        _plan('missed', 'vaccine', date: vaxAddDays(farrowed, -21)), // 3 weeks before, never done, she farrowed
        _plan('after', 'medication', date: vaxAddDays(farrowed, 7), timingKey: '1w-af'),
      ],
    );
    expect(events.map((e) => e.sourceId), ['after']);
  });
}

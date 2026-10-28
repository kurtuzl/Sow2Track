// Mobile calendar, styled like Web's Gestation Calendar: coloured category
// filter chips, a colour legend, a Today button, and the event list grouped
// under date headings with Web-style cards (OVERDUE tag, category badge,
// time · assignee), completed tasks in their own group.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/calendar/calendar_event.dart';
import 'package:mobile/calendar/widgets/calendar_controls.dart';
import 'package:mobile/calendar/widgets/upcoming_events.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Widget _wrap(Widget child) => ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child))),
    );

CalEvent _task(String id, String date, {String? sow, bool done = false, CalCategory cat = CalCategory.feeding}) =>
    CalEvent(
      id: 'task-$id',
      type: CalEventType.task,
      category: cat,
      title: 'Task $id',
      sowNumber: sow,
      date: date,
      sourceId: id,
      time: '09:00',
      completed: done,
    );

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('events are grouped under date headings; completed ones in their own group', (tester) async {
    await tester.pumpWidget(_wrap(CalendarEventList(
      heading: 'Upcoming Events',
      events: [
        _task('a', '2000-09-02', sow: 'SOW TEST'),
        _task('b', '2099-09-21'),
        _task('c', '2099-09-21'),
        _task('d', '2099-09-24', done: true),
      ],
      onTap: (_) {},
      assigneeName: (e) => e.id == 'task-b' ? 'Kurtaker' : null,
    )));

    // Past its day: in the one Overdue group, first (same as Web).
    expect(find.text('Overdue (1)'), findsOneWidget);
    expect(find.text('Sat, September 2, 2000'), findsNothing);
    expect(find.text('Mon, September 21, 2099'), findsOneWidget);
    // Completed task: under "Completed", not under its own date heading.
    expect(find.byKey(const Key('calendarCompletedHeading')), findsOneWidget);
    expect(find.byKey(const Key('calendarDateHeading-2099-09-24')), findsNothing);
    // Order: Overdue → Sep 21 heading → Completed.
    double y(Finder f) => tester.getTopLeft(f).dy;
    expect(y(find.text('Overdue (1)')), lessThan(y(find.text('Mon, September 21, 2099'))));
    expect(y(find.text('Mon, September 21, 2099')), lessThan(y(find.byKey(const Key('calendarCompletedHeading')))));

    // Web-style card: sow tag first with the task title as its badge, the
    // OVERDUE tag on a past open task, and "time · Assigned to".
    expect(find.text('SOW TEST'), findsOneWidget);
    expect(find.text('Task a'), findsOneWidget);
    expect(find.byKey(const Key('calendarOverdueTag')), findsOneWidget);
    expect(find.text('9:00 AM · Assigned to: Kurtaker'), findsOneWidget);
  });

  testWidgets('filter chips: calm white with a colour dot, the selected one tinted with its colour; tapping selects', (tester) async {
    CalCategory? picked = CalCategory.general;
    await tester.pumpWidget(_wrap(StatefulBuilder(
      builder: (context, setState) => CalendarFilterChips(
        value: picked,
        options: const [
          (label: 'All', value: null),
          (label: 'Feeding', value: CalCategory.feeding),
          (label: 'General', value: CalCategory.general),
        ],
        onChanged: (v) => setState(() => picked = v),
      ),
    )));
    Material chip(String key) =>
        tester.widget<Material>(find.descendant(of: find.byKey(Key('calendarChip-$key')), matching: find.byType(Material)).first);

    expect(chip('feeding').color, AppColors.white);
    expect(chip('general').color, calCategoryConfig(CalCategory.general).pillBackground);
    await tester.tap(find.text('Feeding'));
    await tester.pumpAndSettle();
    expect(picked, CalCategory.feeding);
    expect(chip('feeding').color, calCategoryConfig(CalCategory.feeding).pillBackground);
    expect(chip('all').color, AppColors.white);
  });

  testWidgets('legend lists the category colours; Today button renders', (tester) async {
    var tapped = false;
    await tester.pumpWidget(_wrap(Column(children: [
      const CalendarLegend(),
      CalendarTodayButton(onTap: () => tapped = true),
    ])));
    expect(find.text('Expected Farrowing'), findsOneWidget);
    expect(find.text('Farrowing (Task)'), findsNothing);
    await tester.tap(find.byKey(const Key('calendarTodayButton')));
    expect(tapped, isTrue);
  });
}

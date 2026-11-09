// Pregnancy check, part 2 on Mobile (same rules as the server and Web): the
// clearer card (rows, Record button with its reason, reminder line), a
// caretaker's Confirm / Unsuccessful when the Owner allows it, Heat Check
// tasks, who decided, the reminder setting and the new notifications.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/core/task_sow_eligibility.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/pregnancy_check/heat_check_sheet.dart';
import 'package:mobile/pregnancy_check/pregnancy_check_panel.dart';
import 'package:mobile/services/user_api.dart';
import 'package:mobile/sow/widgets/reproductive_history.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/tasks/widgets/heat_check_task_fields.dart';

import 'test_helpers/fake_auth.dart';

String _plusDays(int n) {
  final t = parseDate(todayString())!;
  return dateString(DateTime(t.year, t.month, t.day + n));
}

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key] ?? key;
  return values == null ? template : formatTranslation(template, values);
}

Breeding _breeding(String bred, {String status = 'pending', Map<String, Object?>? decidedBy}) => Breeding.fromJson({
      'id': 'b1',
      'sowId': 'sow-1',
      'sowNumber': 'BELLA',
      'breed': 'Landrace',
      'breedingDate': bred,
      'gestationDays': 114,
      'expectedFarrowingDate': addCheckDays(bred, 114),
      'boarId': '',
      'notes': '',
      'pregnancyStatus': status,
      'breedingAttempts': [
        {'date': bred, 'boarId': '', 'result': status},
      ],
      'completed': false,
      'ownerId': 'owner-1',
      'decidedBy': ?decidedBy,
    });

PregnancyCheck _check(String bred, int day, String result) => PregnancyCheck(
      id: 'c$day',
      breedingId: 'b1',
      sowId: 'sow-1',
      attemptDate: bred,
      checkDate: addCheckDays(bred, day),
      day: day,
      method: 'boar',
      result: result,
      checkedByUid: 'ct-1',
      checkedByRole: 'Caretaker',
      checkedByName: 'Juan',
    );

Widget _wrap(Widget child) => ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child))),
    );

Future<void> _pumpPanel(
  WidgetTester tester,
  int daysAgo, {
  List<PregnancyCheck> Function(String bred)? checks,
  bool? remindersOn,
  VoidCallback? onAssign,
  Future<void> Function()? onConfirm,
  Future<void> Function()? onUnsuccessful,
}) async {
  final bred = _plusDays(-daysAgo);
  await tester.pumpWidget(_wrap(PregnancyCheckPanel(
    breeding: _breeding(bred),
    checks: checks?.call(bred) ?? const [],
    onRecord: (_) async => true,
    remindersOn: remindersOn,
    onAssign: onAssign,
    onConfirm: onConfirm,
    onUnsuccessful: onUnsuccessful,
  )));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  // ── Rules ──────────────────────────────────────────────────────────────

  test('rows, Record button reason and next reminder (same as Web)', () {
    const bred = '2026-10-01';
    final before = statusOfChecks(bred, const [], '2026-10-10');
    expect([for (final r in checkRowsOf(before, const [])) r.kind], ['upcoming', 'upcoming']);
    expect(recordBlockOf(before), (key: 'recordAvailableFrom', date: '2026-10-19'));
    expect(nextReminderDate(before, '2026-10-10'), '2026-10-19');

    final due = statusOfChecks(bred, const [], '2026-10-20');
    expect(checkRowsOf(due, const []).first.kind, 'due');
    expect(recordBlockOf(due), isNull);
    expect(nextReminderDate(due, '2026-10-20'), '2026-10-25'); // the last-day nudge

    final one = [_check(bred, 20, 'no-heat')];
    final waiting = statusOfChecks(bred, one, '2026-10-30');
    final rows = checkRowsOf(waiting, one);
    expect((rows[0].kind, rows[0].doneKey, rows[0].day), ('done', 'heatRowNoHeat', 20));
    expect(rows[1].kind, 'upcoming');
    expect(nextReminderDate(waiting, '2026-10-30'), '2026-11-08');

    final heat = [_check(bred, 21, 'heat')];
    final seen = statusOfChecks(bred, heat, '2026-10-22');
    expect(checkRowsOf(seen, heat)[1].kind, 'not-needed');
    expect(recordBlockOf(seen)?.key, 'recordHeatSeen');
    expect(nextReminderDate(seen, '2026-10-22'), isNull);

    expect(checkRowsOf(statusOfChecks(bred, const [], '2026-10-30'), const []).first.kind, 'missed');
  });

  test('Heat Check tasks: waiting sows only; the task is "done by recording" while she waits', () {
    final sow = Sow.fromJson({'id': 'sow-1', 'tagId': 'BELLA', 'breed': 'L', 'status': 'Open', 'assignedTo': 'c1'});
    expect(heatCheckSowIneligibility(sow, null, SowStage.awaiting), isNull);
    expect(heatCheckSowIneligibility(sow, 'c1', SowStage.awaiting), isNull);
    expect(heatCheckSowIneligibility(sow, 'c2', SowStage.awaiting), isNull);
    expect(heatCheckSowIneligibility(sow, null, SowStage.none), 'heatSowNotWaiting');

    final task = Task.fromJson({
      'id': 't1', 'title': 'Heat check - BELLA', 'description': '', 'category': 'heat-check', 'sowId': 'sow-1',
      'dueDate': todayString(), 'dueTime': '09:00', 'completed': false, 'completedAt': null, 'ownerId': 'owner-1',
      'action': 'heat_check',
    });
    expect(task.category, TaskCategory.heatCheck);
    expect(task.isHeatCheck, isTrue);
    final pending = _breeding(_plusDays(-20));
    final decided = _breeding(_plusDays(-20), status: 'confirmed');
    expect(taskNeedsHeatCheck(task, [pending]), isTrue);
    expect(taskNeedsHeatCheck(task, null), isTrue);
    expect(taskNeedsHeatCheck(task, [decided]), isFalse);
    expect(heatCheckTaskNotNeeded(task, [decided]), isTrue);
    expect(heatCheckTaskNotNeeded(task, [pending]), isFalse);
  });

  test('settings: Heat check reminders round-trips and is on by default', () {
    expect(NotificationPreferences.defaults.heatCheckReminders, isTrue);
    expect(NotificationPreferences.fromJson(const {}).heatCheckReminders, isTrue);
    final off = NotificationPreferences.fromJson(const {'heatCheckReminders': false});
    expect(off.heatCheckReminders, isFalse);
    expect(off.toJson()['heatCheckReminders'], isFalse);
    expect(off.copyWith(heatCheckReminders: true).heatCheckReminders, isTrue);
  });

  test('caretaker record and notifications carry the new fields', () {
    final c = Caretaker.fromJson({
      'id': 'c1', 'email': 'j@farm.com', 'name': 'Juan', 'status': 'active', 'ownerId': 'o', 'canDecidePregnancy': true,
    });
    expect(c.canDecidePregnancy, isTrue);
    final last = AppNotification.fromJson({
      'id': 'n1', 'type': 'heatCheckLastDay', 'data': {'sowNumber': 'BELLA', 'round': 2},
    });
    expect((last.type, last.checkRound), (AppNotificationType.heatCheckLastDay, 2));
    expect(AppNotification.fromJson({'id': 'n2', 'type': 'pregnancyConfirmedByCaretaker'}).type,
        AppNotificationType.pregnancyConfirmedByCaretaker);
    expect(AppNotification.fromJson({'id': 'n3', 'type': 'pregnancyDecisionChanged', 'data': {'allowed': true}})
        .carePlanningAllowed, isTrue);
  });

  // ── The card ───────────────────────────────────────────────────────────

  testWidgets('Day 10: rows upcoming; Record can be opened; next reminder', (tester) async {
    await _pumpPanel(tester, 10);
    expect(find.byKey(const Key('heatRow-1-upcoming')), findsOneWidget);
    expect(find.byKey(const Key('heatRow-2-upcoming')), findsOneWidget);
    expect(tester.widget<OutlinedButton>(find.byKey(const Key('recordHeatCheck'))).onPressed, isNotNull);
    // Said once, in the line above the button ("… (Day 18)") — no repeat under it.
    expect(find.textContaining('(Day 18)'), findsOneWidget);
    expect(find.byKey(const Key('recordHeatCheckReason')), findsNothing);
    expect(find.textContaining(RegExp(r'^Reminder: .+, 6:00 AM$')), findsOneWidget);
  });

  testWidgets('before Day 18 the form opens to look at, says when, and cannot save', (tester) async {
    await tester.pumpWidget(_wrap(HeatCheckSheet(breedingDate: _plusDays(-10))));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('heatSheetEarly')), findsOneWidget);
    expect(find.textContaining('(Day 18)'), findsOneWidget);
    for (final key in ['heatMethod-boar', 'heatResult-no-heat']) {
      await tester.ensureVisible(find.byKey(Key(key)));
      await tester.tap(find.byKey(Key(key)));
      await tester.pumpAndSettle();
    }
    expect(find.byKey(const Key('heatCheckError')), findsNothing);
    expect(tester.widget<ElevatedButton>(find.byKey(const Key('saveHeatCheck'))).onPressed, isNull);
  });

  testWidgets('from Day 18 the form can save', (tester) async {
    await tester.pumpWidget(_wrap(HeatCheckSheet(breedingDate: _plusDays(-20))));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('heatSheetEarly')), findsNothing);
    expect(tester.widget<ElevatedButton>(find.byKey(const Key('saveHeatCheck'))).onPressed, isNotNull);
    // A scan before Day 25: a warning, and it can still be saved.
    await tester.ensureVisible(find.byKey(const Key('heatMethod-ultrasound')));
    await tester.tap(find.byKey(const Key('heatMethod-ultrasound')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('heatScanEarlyNote')), findsOneWidget);
    expect(tester.widget<ElevatedButton>(find.byKey(const Key('saveHeatCheck'))).onPressed, isNotNull);
  });

  testWidgets('reminders off: the card says so', (tester) async {
    await _pumpPanel(tester, 10, remindersOn: false);
    expect(find.text(_en('heatReminderOff')), findsOneWidget);
  });

  testWidgets('Day 21 after a no-heat check: ✓ row, 2nd upcoming, assign offered', (tester) async {
    var assigned = false;
    await _pumpPanel(tester, 21, checks: (bred) => [_check(bred, 20, 'no-heat')], onAssign: () => assigned = true);
    expect(find.text('✓ No heat · Day 20'), findsOneWidget);
    expect(find.byKey(const Key('heatRow-2-upcoming')), findsOneWidget);
    await tester.tap(find.byKey(const Key('assignHeatCheck')));
    expect(assigned, isTrue);
  });

  testWidgets('caretaker with Decide Pregnancy: Confirm asks first when no check is recorded', (tester) async {
    var confirmed = 0;
    await _pumpPanel(tester, 20, onConfirm: () async => confirmed++, onUnsuccessful: () async {});
    await tester.ensureVisible(find.byKey(const Key('caretakerConfirmPregnant')));
    await tester.tap(find.byKey(const Key('caretakerConfirmPregnant')));
    await tester.pumpAndSettle();
    expect(find.text(_en('confirmWithoutCheckTitle')), findsOneWidget);
    await tester.tap(find.text(_en('confirmAnyway')));
    await tester.pumpAndSettle();
    expect(confirmed, 1);
  });

  testWidgets('caretaker without the switch: only Record', (tester) async {
    await _pumpPanel(tester, 20);
    expect(find.byKey(const Key('caretakerConfirmPregnant')), findsNothing);
    expect(find.byKey(const Key('caretakerUnsuccessful')), findsNothing);
  });

  testWidgets('Reproductive History: who decided', (tester) async {
    final bred = _plusDays(-40);
    await tester.pumpWidget(_wrap(ReproductiveHistory(
      breedings: [
        _breeding(bred, status: 'confirmed', decidedBy: {
          'role': 'Caretaker',
          'userId': 'ct-1',
          'name': 'Juan',
          'at': '2026-10-12T01:00:00.000Z',
        }),
      ],
      dayOf: (_) => 40,
      progressOf: (_) => 35,
      onViewAssessments: (_, _) {},
    )));
    await tester.pumpAndSettle();
    expect(find.textContaining('Confirmed by Juan (Caretaker)'), findsOneWidget);
  });

  test('nextCheckWindow: the 1st window until a no-heat check, then the 2nd', () {
    const bred = '2026-10-01';
    expect(nextCheckWindow(bred, const [], '2026-10-10'), (round: 1, from: '2026-10-19', to: '2026-10-25'));
    expect(nextCheckWindow(bred, [_check(bred, 20, 'no-heat')], '2026-10-22'), (round: 2, from: '2026-11-08', to: '2026-11-15'));
    expect(OpenHeatTask.fromJson({'taskId': 't1', 'sowId': 's1', 'assignedTo': 'c1', 'assigneeName': 'Juan', 'dueDate': '2026-10-19'})
        .assigneeName, 'Juan');
  });

  testWidgets('an open Heat Check task shows who and when instead of Assign', (tester) async {
    final bred = _plusDays(-20);
    await tester.pumpWidget(_wrap(PregnancyCheckPanel(
      breeding: _breeding(bred),
      checks: const [],
      onRecord: (_) async => true,
      onAssign: () {},
      openTask: OpenHeatTask(taskId: 't1', sowId: 'sow-1', assignedTo: 'c1', assigneeName: 'Juan', dueDate: todayString()),
    )));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('assignHeatCheck')), findsNothing);
    expect(find.textContaining('Juan · by '), findsOneWidget);
  });

  testWidgets('Heat Check task form: waiting sows; one with a task is locked; her caretaker by default', (tester) async {
    final bella = Sow.fromJson({'id': 's1', 'tagId': 'BELLA', 'breed': 'L', 'status': 'Open', 'assignedTo': 'c1'});
    final cora = Sow.fromJson({'id': 's2', 'tagId': 'CORA', 'breed': 'L', 'status': 'Open', 'assignedTo': 'c1'});
    final juan = Caretaker.fromJson({'id': 'c1', 'email': 'j@farm.com', 'name': 'Juan', 'status': 'active', 'ownerId': 'o'});
    var selected = <String>[];
    String? who;
    await tester.pumpWidget(_wrap(StatefulBuilder(
      builder: (context, setState) => HeatCheckTaskFields(
        sows: [bella, cora],
        caretakers: [juan],
        openTasks: [OpenHeatTask(taskId: 't9', sowId: 's2', assignedTo: 'c1', assigneeName: 'Juan', dueDate: todayString())],
        selectedIds: selected,
        onChanged: (ids) => setState(() => selected = ids),
        who: who,
        onWho: (v) => setState(() => who = v),
        windowHint: selected.length == 1 ? (round: 1, from: '2026-10-19', to: '2026-10-25') : null,
        dayOf: (_) => 15,
      ),
    )));
    await tester.pumpAndSettle();
    expect(tester.widget<CheckboxListTile>(find.byKey(const Key('heatSow-s2'))).onChanged, isNull);
    expect(find.textContaining('Already has a task · Juan'), findsOneWidget);
    await tester.tap(find.byKey(const Key('heatSow-s1')));
    await tester.pumpAndSettle();
    expect(selected, ['s1']);
    // Who: Me (default) or any caretaker.
    expect(find.byKey(const Key('who-me')), findsOneWidget);
    expect(find.byKey(const Key('heatWindowHint')), findsOneWidget);
    await tester.tap(find.byKey(const Key('who-c1')));
    await tester.pumpAndSettle();
    expect(who, 'c1');
  });

  test('reminder line (same as Web) and the reminder time', () {
    const bred = '2026-10-01';
    ({String key, String? date})? at(String today, [List<PregnancyCheck> checks = const []]) =>
        reminderLineOf(statusOfChecks(bred, checks, today), today);
    expect(at('2026-10-10'), (key: 'heatReminderAt', date: '2026-10-19'));
    expect(at('2026-10-19'), (key: 'heatReminderTodayAndLast', date: '2026-10-25'));
    expect(at('2026-10-21'), (key: 'heatReminderLastDay', date: '2026-10-25'));
    expect(at('2026-10-25'), (key: 'heatReminderLastDayToday', date: null));
    expect(at('2026-10-22', [_check(bred, 20, 'no-heat')]), (key: 'heatReminderAt', date: '2026-11-08'));
    expect(at('2026-10-22', [_check(bred, 20, 'heat')]), isNull);
    expect([reminderHourLabel(6), reminderHourLabel(0), reminderHourLabel(13)], ['6:00 AM', '12:00 AM', '1:00 PM']);
    final prefs = NotificationPreferences.fromJson(const {'heatCheckReminderHour': 8});
    expect(prefs.heatCheckReminderHour, 8);
    expect(NotificationPreferences.defaults.heatCheckReminderHour, 6);
    expect(prefs.toJson()['heatCheckReminderHour'], 8);
  });

  testWidgets('card: reminder at the Settings time; a task reminder; Confirm outlined until confirmable', (tester) async {
    await _pumpPanel(tester, 18, onConfirm: () async {}, onUnsuccessful: () async {});
    expect(find.textContaining(RegExp(r'^Reminder: today · .+ \(last day\)$')), findsOneWidget);
    expect(tester.widget(find.byKey(const Key('caretakerConfirmPregnant'))), isA<OutlinedButton>());

    final bred = _plusDays(-20);
    await tester.pumpWidget(_wrap(PregnancyCheckPanel(
      breeding: _breeding(bred),
      checks: const [],
      onRecord: (_) async => true,
      remindersOn: false,
      reminderHour: 7,
      openTask: OpenHeatTask(taskId: 't1', sowId: 'sow-1', assignedTo: 'c1', assigneeName: 'Juan', dueDate: todayString(), dueTime: '07:00'),
    )));
    await tester.pumpAndSettle();
    expect(find.textContaining(RegExp(r'^Reminder: .+, 7:00 AM$')), findsOneWidget);
    expect(find.text(_en('heatReminderOff')), findsNothing);

    await _pumpPanel(tester, 40,
        checks: (b) => [_check(b, 20, 'no-heat'), _check(b, 39, 'no-heat')],
        onConfirm: () async {},
        onUnsuccessful: () async {});
    expect(tester.widget(find.byKey(const Key('caretakerConfirmPregnant'))), isA<ElevatedButton>());
  });
}

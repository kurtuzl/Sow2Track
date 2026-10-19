// "Who will check her for heat?" on the caretaker's card, from THEIR side:
// "You" only for their own task, else "The farm owner" (read-only); only
// their own task's reminder; who decides her pregnancy. And a late task says
// so (red) on both sides, with no past reminder.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/pregnancy_check/pregnancy_check_panel.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Breeding _pending() {
  final bred = addCheckDays(todayString(), -20);
  return Breeding.fromJson({
    'id': 'b1',
    'sowId': 's1',
    'sowNumber': 'SEP 21',
    'breed': 'Landrace',
    'breedingDate': bred,
    'gestationDays': 114,
    'expectedFarrowingDate': addCheckDays(bred, 114),
    'boarId': '',
    'notes': '',
    'pregnancyStatus': 'pending',
    'breedingAttempts': [
      {'date': bred, 'boarId': '', 'result': 'pending'},
    ],
    'completed': false,
    'ownerId': 'owner-1',
  });
}

OpenHeatTask _task({String? to, String? name, required int dueInDays}) => OpenHeatTask(
      taskId: 't1',
      sowId: 's1',
      assignedTo: to,
      assigneeName: name,
      dueDate: addCheckDays(todayString(), dueInDays),
    );

Future<void> _pump(WidgetTester tester, Widget child) async {
  await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
    value: fakeAuthController(),
    child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child))),
  ));
  await tester.pumpAndSettle();
}

String _text(WidgetTester tester, String key) => tester.widget<Text>(find.byKey(Key(key))).data!;

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets("caretaker, the owner's task: \"The farm owner\", no Change, no reminder; the owner decides",
      (tester) async {
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        openTask: _task(dueInDays: 2),
        viewerCaretakerId: 'c1',
      ),
    );
    expect(find.text('Who will check her for heat?'), findsOneWidget);
    expect(_text(tester, 'heatOpenTask'), 'The farm owner');
    expect(_text(tester, 'heatWhoNote'), "It's on the owner's task list");
    expect(find.byKey(const Key('changeHeatTask')), findsNothing);
    expect(find.byKey(const Key('assignHeatCheck')), findsNothing);
    expect(find.byKey(const Key('heatReminderLine')), findsNothing);
    expect(find.text('The owner confirms her pregnancy.'), findsOneWidget);
    // They can still record a heat check they saw.
    expect(find.byKey(const Key('recordHeatCheck')), findsOneWidget);
  });

  testWidgets('caretaker, their own task: "You · by …" in green, "It\'s on your task list", its reminder',
      (tester) async {
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        openTask: _task(to: 'c1', name: 'Kurtaker', dueInDays: 2),
        viewerCaretakerId: 'c1',
      ),
    );
    expect(_text(tester, 'heatOpenTask'), startsWith('You · by '));
    expect(_text(tester, 'heatWhoNote'), "It's on your task list");
    final box = tester.widget<Container>(find.byKey(const Key('heatWho'))).decoration! as BoxDecoration;
    expect(box.color, AppColors.emerald50);
    expect(find.byKey(const Key('heatReminderLine')), findsOneWidget);
  });

  testWidgets('caretaker, their own task a day late: red "You · 1 day late (was due …)", no reminder',
      (tester) async {
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        openTask: _task(to: 'c1', name: 'Kurtaker', dueInDays: -1),
        viewerCaretakerId: 'c1',
      ),
    );
    expect(_text(tester, 'heatOpenTask'), startsWith('You · 1 day late (was due '));
    expect(tester.widget<Text>(find.byKey(const Key('heatOpenTask'))).style!.color, AppColors.red700);
    expect(find.byKey(const Key('heatReminderLine')), findsNothing);
  });

  testWidgets('caretaker, tasks still loading (or failed): no "Who will check" box — never a wrong guess',
      (tester) async {
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        viewerCaretakerId: 'c1',
        openTaskKnown: false,
      ),
    );
    expect(find.byKey(const Key('heatWho')), findsNothing);
    expect(find.text('The farm owner'), findsNothing);
    expect(find.byKey(const Key('recordHeatCheck')), findsOneWidget);
  });

  testWidgets('owner, their own task 3 days late: red "You · 3 days late (was due …)", no past reminder',
      (tester) async {
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        onAssign: () {},
        openTask: _task(dueInDays: -3),
        onChangeTask: () {},
      ),
    );
    expect(_text(tester, 'heatOpenTask'), startsWith('You · 3 days late (was due '));
    expect(tester.widget<Text>(find.byKey(const Key('heatOpenTask'))).style!.color, AppColors.red700);
    expect(find.byKey(const Key('heatReminderLine')), findsNothing);
    // The owner can still give it (or move it): "Give to caretaker".
    expect(find.byKey(const Key('assignHeatCheck')), findsOneWidget);
    expect(find.text('The owner confirms her pregnancy.'), findsNothing);
  });
}

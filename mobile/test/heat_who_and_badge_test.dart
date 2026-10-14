// Plain words on the Awaiting / Gestation cards (Owner): "Who will check her
// for heat?" with one clear button (Choose who / Change), and an easy-to-see
// caretaker badge. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/home/widgets/farrowing_handler_line.dart';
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

Future<void> _pump(WidgetTester tester, Widget child) async {
  await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
    value: fakeAuthController(),
    child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child))),
  ));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('nobody chosen: "Who will check her for heat?" · You · Give to caretaker', (tester) async {
    var chose = 0;
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        onAssign: () => chose++,
      ),
    );
    expect(find.text('Who will check her for heat?'), findsOneWidget);
    expect(find.text('You'), findsOneWidget);
    expect(find.text('Give to caretaker'), findsOneWidget);
    await tester.tap(find.byKey(const Key('assignHeatCheck')));
    expect(chose, 1);
  });

  testWidgets('no caretaker: "You · She has no caretaker yet" — no button', (tester) async {
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        onAssign: () {},
        hasCaretaker: false,
      ),
    );
    expect(find.text('You · She has no caretaker yet'), findsOneWidget);
    expect(find.byKey(const Key('assignHeatCheck')), findsNothing);
  });

  testWidgets('given to someone: their name and date, and Change', (tester) async {
    await _pump(
      tester,
      PregnancyCheckPanel(
        breeding: _pending(),
        checks: const [],
        onRecord: (_) async => true,
        onAssign: () {},
        openTask: OpenHeatTask(taskId: 't1', sowId: 's1', assignedTo: 'c1', assigneeName: 'Kurtaker', dueDate: todayString()),
        onChangeTask: () {},
      ),
    );
    expect(find.textContaining('Kurtaker · by '), findsOneWidget);
    expect(find.byKey(const Key('changeHeatTask')), findsOneWidget);
    expect(find.byKey(const Key('assignHeatCheck')), findsNothing);
    // Green box = given to her caretaker, with what it means.
    final box = tester.widget<Container>(find.byKey(const Key('heatWho'))).decoration! as BoxDecoration;
    expect(box.color, AppColors.emerald50);
    expect(find.text("It's on Kurtaker's task list"), findsOneWidget);
  });

  testWidgets('caretaker badge: her caretaker by name, or "No caretaker yet"', (tester) async {
    await _pump(tester, const CaretakerBadge(name: 'Kurtaker'));
    expect(find.text('Caretaker: Kurtaker'), findsOneWidget);
    await _pump(tester, const CaretakerBadge(name: null));
    expect(find.text('No caretaker yet'), findsOneWidget);
  });
}

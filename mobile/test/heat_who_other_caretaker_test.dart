// 1 Owner, 2 caretakers: the Owner gives the heat check to Kurt. Ana's card
// says "Kurt" (not "The farm owner"), and the reminders go to Kurt.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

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
    'sowNumber': 'TEST-CHECK-DUE',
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

Future<void> _pump(WidgetTester tester, OpenHeatTask? task) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: PregnancyCheckPanel(
              breeding: _pending(),
              checks: const [],
              onRecord: (_) async => true,
              openTask: task,
              viewerCaretakerId: 'ana',
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets("Ana sees Kurt's heat check as Kurt's, with his reminders", (
    tester,
  ) async {
    await _pump(
      tester,
      OpenHeatTask(
        taskId: 't1',
        sowId: 's1',
        assignedTo: 'kurt',
        assigneeName: 'Kurt',
        dueDate: addCheckDays(todayString(), 2),
      ),
    );
    expect(find.text('The farm owner'), findsNothing);
    expect(find.textContaining('Kurt · by '), findsOneWidget);
    expect(find.textContaining('Reminders go to Kurt'), findsOneWidget);
    expect(find.textContaining('No more heat check reminders'), findsNothing);
  });

  testWidgets(
    "nobody given it: the farm owner checks her, and gets the reminders",
    (tester) async {
      await _pump(tester, null);
      expect(
        find.textContaining('The farm owner', findRichText: true),
        findsWidgets,
      );
      expect(
        find.textContaining('Reminders go to the farm owner'),
        findsOneWidget,
      );
    },
  );
}

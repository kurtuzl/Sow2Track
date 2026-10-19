// No sow assignment: any caretaker can record, so two people may check the
// same sow. Before a second heat check on the same day the app asks first
// ("Already checked today"). Leave requests count the farrowings given.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/pregnancy_check/pregnancy_check_panel.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

final _bred = addCheckDays(todayString(), -20);

Breeding _pending() => Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'SEP 21',
  'breed': 'Landrace',
  'breedingDate': _bred,
  'gestationDays': 114,
  'expectedFarrowingDate': addCheckDays(_bred, 114),
  'boarId': '',
  'notes': '',
  'pregnancyStatus': 'pending',
  'breedingAttempts': [
    {'date': _bred, 'boarId': '', 'result': 'pending'},
  ],
  'completed': false,
  'ownerId': 'owner-1',
});

PregnancyCheck _today() => PregnancyCheck.fromJson({
  'id': 'k1',
  'breedingId': 'b1',
  'sowId': 's1',
  'attemptDate': _bred,
  'checkDate': todayString(),
  'day': 20,
  'method': 'boar',
  'result': 'no-heat',
  'checkedByUid': 'someone-else',
  'checkedByRole': 'Caretaker',
  'checkedByName': 'Maria',
});

Future<void> _pump(WidgetTester tester, List<PregnancyCheck> checks) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: PregnancyCheckPanel(
              breeding: _pending(),
              checks: checks,
              currentUid: 'me',
              onRecord: (_) async => true,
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

  testWidgets(
    'a heat check already recorded today: asks first, naming who did it',
    (tester) async {
      await _pump(tester, [_today()]);
      await tester.tap(find.byKey(const Key('recordHeatCheck')));
      await tester.pumpAndSettle();
      expect(find.text('Already checked today'), findsOneWidget);
      expect(
        find.text(
          'Maria already recorded a heat check for SEP 21 today. Record another one?',
        ),
        findsOneWidget,
      );
      // "Yes, record another" opens the form.
      await tester.tap(find.text('Yes, record another'));
      await tester.pumpAndSettle();
      expect(find.text('Already checked today'), findsNothing);
    },
  );

  testWidgets('no check today: the form opens straight away', (tester) async {
    await _pump(tester, const []);
    await tester.tap(find.byKey(const Key('recordHeatCheck')));
    await tester.pumpAndSettle();
    expect(find.text('Already checked today'), findsNothing);
  });

  test('a leave request counts the farrowings the Owner gave them', () {
    final n = AppNotification.fromJson({
      'id': 'n1',
      'type': 'caretakerLeaveRequested',
      'title': '',
      'message': '',
      'read': false,
      'createdAt': '2026-10-18T00:00:00.000Z',
      'data': {
        'caretakerName': 'Maria',
        'farrowingCount': 2,
        'activeTaskCount': 1,
      },
    });
    expect(n.farrowingCount, 2);
  });
}

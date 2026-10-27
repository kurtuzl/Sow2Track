// Plans never done and not needed any more: one folded row under the
// timeline, tap to see each by name, with why and the day it was planned.
// Same as Web's VaxNotNeededFold.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/sow_condition/vaccination/vax_not_needed_fold.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

VaccinationRecord _plan(String id, String name, String reason) =>
    VaccinationRecord.fromJson({
      'id': id,
      'sowId': 's1',
      'breedingId': 'b1',
      'type': VaccinationRecord.typePiglet,
      'name': name,
      'category': VaccinationRecord.categoryVaccine,
      'timingKey': 'd28',
      'scheduledDate': '2026-11-23',
      'completed': false,
      'notNeededReason': reason,
    });

Widget _app(Widget child) => ChangeNotifierProvider<AuthController>.value(
  value: fakeAuthController(),
  child: MaterialApp(
    home: Scaffold(body: SingleChildScrollView(child: child)),
  ),
);

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('folded: how many and why; tap → each plan by name, view only', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        VaxNotNeededFold(
          sectionKey: 'piglets',
          records: [
            _plan('a', 'Hog Cholera Vaccine', 'sow-died'),
            _plan('b', 'Deworming', 'sow-died'),
          ],
        ),
      ),
    );
    expect(find.text('2 plans not needed'), findsOneWidget);
    expect(find.text('Sow died'), findsOneWidget);
    expect(find.text('Hog Cholera Vaccine'), findsNothing);

    await tester.tap(find.byKey(const Key('vaxNotNeededToggle-piglets')));
    await tester.pumpAndSettle();
    expect(find.text('Hog Cholera Vaccine'), findsOneWidget);
    expect(find.textContaining('Not needed · sow died'), findsNWidgets(2));
    expect(find.textContaining('Was planned'), findsNWidgets(2));
  });

  testWidgets('one plan: "1 plan not needed"; none: nothing shown', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        VaxNotNeededFold(
          sectionKey: 'piglets',
          records: [_plan('a', 'Iron Injection', 'piglets-sold')],
        ),
      ),
    );
    expect(find.text('1 plan not needed'), findsOneWidget);
    expect(find.text('Piglets sold'), findsOneWidget);

    await tester.pumpWidget(
      _app(const VaxNotNeededFold(sectionKey: 'piglets', records: [])),
    );
    expect(find.byKey(const Key('vaxNotNeeded-piglets')), findsNothing);
  });
}

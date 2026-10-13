// Sow Details → Reproductive History: the Owner's quiet "Edit farrowing" on
// a farrowed cycle; the Caretaker's view has none. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/breeding.dart';
import 'package:mobile/sow/widgets/reproductive_history.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Breeding _farrowed() => Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'BELLA',
      'breed': 'Landrace',
      'breedingDate': '2026-05-01',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-08-23',
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': true,
      'farrowingDate': '2026-08-23',
      'totalBorn': 12,
      'bornAlive': 11,
      'stillborn': 1,
      'mummified': 0,
      'ownerId': 'owner-1',
    });

Future<void> _pump(WidgetTester tester, {void Function(Breeding)? onEdit}) async {
  await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
    value: fakeAuthController(),
    child: MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: ReproductiveHistory(
            breedings: [_farrowed()],
            dayOf: (_) => 0,
            progressOf: (_) => 0,
            onViewAssessments: (_, _) {},
            onEditFarrowing: onEdit,
          ),
        ),
      ),
    ),
  ));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('Owner: "Edit farrowing" on a farrowed cycle opens the edit', (tester) async {
    Breeding? edited;
    await _pump(tester, onEdit: (b) => edited = b);
    await tester.tap(find.byKey(const Key('editFarrowing-b1')));
    expect(edited?.id, 'b1');
  });

  testWidgets('Caretaker view (no onEditFarrowing): no edit link', (tester) async {
    await _pump(tester);
    expect(find.byKey(const Key('editFarrowing-b1')), findsNothing);
  });
}

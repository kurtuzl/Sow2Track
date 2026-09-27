// Issue 11A — Owner Caretaker Management's Pending Invitation card (Mobile).
// Must show only Resend/Cancel — no Create Task/Assign Task.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/widgets/caretaker_card.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Caretaker _pendingCaretaker() => Caretaker.fromJson({
      'id': 'inv-1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'status': 'pending',
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': null,
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('shows only Resend and Cancel — no Create Task or Assign Task', (tester) async {
    var resendTapped = false;
    var cancelTapped = false;

    await tester.pumpWidget(
      ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: PendingCaretakerCard(
              caretaker: _pendingCaretaker(),
              busy: false,
              farmName: 'Green Valley Farm',
              onResend: () => resendTapped = true,
              onCancel: () => cancelTapped = true,
            ),
          ),
        ),
      ),
    );

    expect(find.text('Resend'), findsOneWidget);
    expect(find.text('Cancel'), findsOneWidget);
    expect(find.textContaining('Green Valley Farm'), findsOneWidget);
    expect(find.text('Create Task'), findsNothing);
    expect(find.text('Assign Task'), findsNothing);
    expect(find.byType(OutlinedButton), findsNWidgets(2));

    await tester.tap(find.text('Resend'));
    expect(resendTapped, isTrue);

    await tester.tap(find.text('Cancel'));
    expect(cancelTapped, isTrue);
  });
}

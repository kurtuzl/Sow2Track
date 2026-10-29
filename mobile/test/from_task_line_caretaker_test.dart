// View Assessment → "From task", seen by a caretaker: their own task says
// who gave it ("Assigned by Ramon"); another caretaker's says whose it was
// ("Assigned to Kurt") — never as if it were theirs.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/assessment_history.dart';
import 'package:mobile/sow_condition/widgets/assessment_audit_info.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

AssessmentHistoryEntry _entry({required String assignedToUid, required String name}) =>
    AssessmentHistoryEntry.fromJson({
      'id': 'a1',
      'sowId': 's1',
      'assessmentDate': '2026-10-28',
      'submittedBy': assignedToUid,
      'submittedByName': name,
      'answers': const <String, dynamic>{},
      'task': {
        'id': 't1',
        'title': 'Health check - TEST-CHECK-DUE',
        'createdAt': '2026-10-27T01:00:00.000Z',
        'createdByName': 'Ramon',
        'assignedToName': name,
        'assignedTo': 'ct-$assignedToUid',
        'assignedToUid': assignedToUid,
      },
    });

Future<void> _pump(WidgetTester tester, AssessmentHistoryEntry entry) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: AssessmentFromTaskLine(
            entry: entry,
            viewer: HistoryViewer.caretaker,
            viewerUid: 'ana-uid',
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets("Ana, Kurt's task: Assigned to Kurt", (tester) async {
    await _pump(tester, _entry(assignedToUid: 'kurt-uid', name: 'Kurt'));
    expect(find.textContaining('Assigned to Kurt'), findsOneWidget);
    expect(find.textContaining('Assigned by Ramon'), findsNothing);
  });

  testWidgets('Ana, her own task: Assigned by Ramon', (tester) async {
    await _pump(tester, _entry(assignedToUid: 'ana-uid', name: 'Ana Reyes'));
    expect(find.textContaining('Assigned by Ramon'), findsOneWidget);
  });
}

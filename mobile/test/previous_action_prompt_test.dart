// Before a new health check: when her last risky check has nothing written,
// a popup asks what happened (optional, never blocks) — same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/previous_action_prompt.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

HealthAssessment _check({
  String risk = 'high',
  String action = '',
  String by = 'owner-uid',
}) => HealthAssessment.fromJson({
  'id': 'p1',
  'breedingId': 'b1',
  'sowId': 's1',
  'sowNumber': 'AYUNS',
  'assessmentDate': '2026-10-12',
  'riskLevel': risk,
  'actionTaken': action,
  'submittedBy': by,
  'submittedByName': by == 'owner-uid' ? 'Kurt' : 'Kurtaker',
  'ownerId': 'owner-uid',
});

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('only a risky check with nothing written asks', () {
    expect(needsPreviousActionPrompt(_check()), isTrue);
    expect(needsPreviousActionPrompt(_check(risk: 'low')), isFalse);
    expect(needsPreviousActionPrompt(_check(action: 'Gave medicine')), isFalse);
    expect(needsPreviousActionPrompt(null), isFalse);
  });

  Future<({bool? result, List<String> saved})> run(
    WidgetTester tester,
    HealthAssessment previous,
    Future<void> Function() act,
  ) async {
    bool? result;
    final saved = <String>[];
    await tester.pumpWidget(
      ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () async {
                result = await askPreviousAction(
                  context,
                  previous,
                  myUid: 'owner-uid',
                  save: (id, text) async => saved.add('$id:$text'),
                );
              },
              child: const Text('new check'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('new check'));
    await tester.pumpAndSettle();
    await act();
    await tester.pumpAndSettle();
    return (result: result, saved: saved);
  }

  testWidgets(
    'your own: a quick pick + Save and continue writes it on the last check',
    (tester) async {
      final r = await run(tester, _check(), () async {
        expect(find.byKey(const Key('previousNoAction')), findsOneWidget);
        // Picks are about the sow — no 'Told the caretaker' / 'Informed the owner'.
        expect(
          find.byKey(const Key('actionPick-actionPickToldCaretaker')),
          findsNothing,
        );
        expect(
          find.byKey(const Key('actionPick-actionPickInformedOwner')),
          findsNothing,
        );
        await tester.tap(
          find.byKey(const Key('actionPick-actionPickCalledVet')),
        );
        await tester.pump();
        await tester.tap(find.byKey(const Key('previousSave')));
      });
      expect(r.result, isTrue);
      expect(r.saved, ['p1:Called the vet']);
    },
  );

  testWidgets(
    'Save and continue stays off until something is picked or written',
    (tester) async {
      final r = await run(tester, _check(), () async {
        final save = find.byKey(const Key('previousSave'));
        expect(tester.widget<FilledButton>(save).onPressed, isNull);
        await tester.enterText(
          find.byKey(const Key('actionNote')),
          'Gave water',
        );
        await tester.pump();
        expect(tester.widget<FilledButton>(save).onPressed, isNotNull);
        await tester.tap(save);
      });
      expect(r.saved, ['p1:Gave water']);
    },
  );

  testWidgets('your own: Skip goes straight on, nothing saved', (tester) async {
    final r = await run(
      tester,
      _check(),
      () => tester.tap(find.byKey(const Key('previousSkip'))),
    );
    expect(r.result, isTrue);
    expect(r.saved, isEmpty);
  });

  testWidgets("someone else's: it just tells you, then continue", (
    tester,
  ) async {
    final r = await run(tester, _check(by: 'ct-uid'), () async {
      expect(find.textContaining("Kurtaker's last check"), findsOneWidget);
      expect(find.byKey(const Key('actionNote')), findsNothing);
      await tester.tap(find.byKey(const Key('previousContinue')));
    });
    expect(r.result, isTrue);
  });
}

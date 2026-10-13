// Owner Health card: a caretaker's pending Health Assessment task line, and
// After Farrowing sows (day of lactation + weaning date instead of the
// gestation progress).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/widgets/condition_sow_card.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/health_assessment_controller.dart';

import 'test_helpers/fake_auth.dart';

Breeding _breeding({bool completed = false, String? farrowingDate}) => Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUN',
      'breed': 'Landrace',
      'breedingDate': '2026-05-01',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-08-23',
      'pregnancyStatus': 'confirmed',
      'completed': completed,
      'farrowingDate': farrowingDate,
      'breedingAttempts': const [],
      'boarId': '',
      'notes': '',
      'createdAt': '2026-05-01T00:00:00.000Z',
    });

Future<void> _pump(WidgetTester tester, ConditionRow row, {String? pendingTaskText}) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: ConditionSowCard(
              row: row,
              gestationDay: 72,
              progressPercent: 63,
              onView: (_) {},
              onHistory: () {},
              onAssess: () {},
              pendingTaskText: pendingTaskText,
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

  testWidgets('In Gestation: gestation day and progress; the pending task line when there is one', (tester) async {
    await _pump(
      tester,
      ConditionRow(breeding: _breeding(), sow: null, latest: null, assessedToday: false, assessmentCount: 0),
      pendingTaskText: 'Pending task: Health Assessment - AYUN · Maria',
    );
    expect(find.textContaining('72'), findsWidgets);
    expect(find.text('63%'), findsOneWidget);
    expect(find.byKey(const Key('sowPendingTask-s1')), findsOneWidget);
    expect(find.textContaining('Health Assessment - AYUN'), findsOneWidget);
    expect(find.byKey(const Key('lactation-b1')), findsNothing);
  });

  testWidgets('no pending task: no task line', (tester) async {
    await _pump(
      tester,
      ConditionRow(breeding: _breeding(), sow: null, latest: null, assessedToday: false, assessmentCount: 0),
    );
    expect(find.byKey(const Key('sowPendingTask-s1')), findsNothing);
  });

  testWidgets('After Farrowing: day of lactation and weaning date, no gestation progress', (tester) async {
    await _pump(
      tester,
      ConditionRow(
        breeding: _breeding(completed: true, farrowingDate: '2026-10-07'),
        sow: null,
        latest: null,
        assessedToday: false,
        assessmentCount: 0,
        stage: SowLifecycle.lactating,
        lactation: (day: 5, total: 37, weaningDate: '2026-11-13'),
      ),
    );
    expect(find.byKey(const Key('lactation-b1')), findsOneWidget);
    expect(find.text('Day 5 of 37'), findsOneWidget);
    expect(find.textContaining('After Farrowing'), findsOneWidget);
    expect(find.textContaining('Weaning'), findsWidgets);
    expect(find.text('63%'), findsNothing);
  });

  HealthAssessment latest(String risk, String action) => HealthAssessment.fromJson({
        'id': 'a1', 'breedingId': 'b1', 'sowId': 's1', 'assessmentDate': '2026-10-10',
        'riskLevel': risk, 'riskIndicators': risk == 'low' ? const [] : const ['No appetite'], 'actionTaken': action,
      });
  ConditionRow withLatest(HealthAssessment a) =>
      ConditionRow(breeding: _breeding(), sow: null, latest: a, assessedToday: false, assessmentCount: 1);

  testWidgets('Needs Attention with no Action Taken: "No action recorded yet"', (tester) async {
    await _pump(tester, withLatest(latest('high', '')));
    expect(find.byKey(const Key('sowNoAction-s1')), findsOneWidget);
    expect(find.text('No action recorded yet.'), findsOneWidget);
  });

  testWidgets('followed up, or Normal: no such line', (tester) async {
    await _pump(tester, withLatest(latest('medium', 'Called the vet')));
    expect(find.byKey(const Key('sowNoAction-s1')), findsNothing);
    await _pump(tester, withLatest(latest('low', '')));
    expect(find.byKey(const Key('sowNoAction-s1')), findsNothing);
  });
}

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

Future<void> _pump(WidgetTester tester, ConditionRow row, {({String text, bool late, bool given, String who})? nextCheck, VoidCallback? onPlanCheck}) async {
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
              nextCheck: nextCheck,
              onPlanCheck: onPlanCheck,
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

  testWidgets('never checked: the same rows, with "Not assessed yet" in the signs row', (tester) async {
    await _pump(
      tester,
      ConditionRow(breeding: _breeding(), sow: null, latest: null, assessedToday: false, assessmentCount: 0),
    );
    expect(
      find.descendant(of: find.byKey(const Key('cardNoSignsLine')), matching: find.text('Not assessed yet')),
      findsOneWidget,
    );
    expect(find.byKey(const Key('healthSubLine-s1')), findsOneWidget);
    // The follow-up line fills its row too.
    expect(
      find.descendant(of: find.byKey(const Key('sowFollowUp-s1')), matching: find.text('No health checks yet this cycle')),
      findsOneWidget,
    );
  });

  testWidgets('signs on one line (count + first two + more); See all lists every sign', (tester) async {
    final latest = HealthAssessment.fromJson({
      'id': 'a1', 'breedingId': 'b1', 'sowId': 's1', 'sowNumber': 'AYUN',
      'assessmentDate': '2026-10-12', 'gestationDay': 72, 'riskLevel': 'high',
      'riskIndicators': ['Not eating', 'Limping', 'Thin', 'Restless'],
      'recommendation': '', 'actionTaken': '', 'submittedBy': 'u', 'submittedByName': 'U', 'ownerId': 'u',
    });
    await _pump(
      tester,
      ConditionRow(breeding: _breeding(), sow: null, latest: latest, assessedToday: false, assessmentCount: 1),
    );
    final line = find.byKey(const Key('cardSignsLine'));
    expect(find.descendant(of: line, matching: find.textContaining('4 signs:', findRichText: true)), findsOneWidget);
    expect(find.descendant(of: line, matching: find.textContaining('+2 more', findRichText: true)), findsOneWidget);
    expect(find.textContaining('Restless', findRichText: true), findsNothing);
    await tester.tap(find.byKey(const Key('cardSignsSeeAll')));
    await tester.pumpAndSettle();
    final sheet = find.byKey(const Key('cardSignsSheet'));
    for (final sign in ['Not eating', 'Limping', 'Thin', 'Restless']) {
      expect(find.descendant(of: sheet, matching: find.text(sign)), findsOneWidget);
    }
  });

  testWidgets('In Gestation: gestation day and progress; Next check with Change when one is planned', (tester) async {
    await _pump(
      tester,
      ConditionRow(breeding: _breeding(), sow: null, latest: null, assessedToday: false, assessmentCount: 0),
      nextCheck: (text: 'Oct 23, 2026 · Maria', late: false, given: true, who: 'Maria'),
      onPlanCheck: () {},
    );
    expect(find.textContaining('72'), findsWidgets);
    expect(find.textContaining('63% · Week'), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const Key('sowNextCheckValue-s1'))).data, 'Oct 23, 2026 · Maria');
    expect(find.descendant(of: find.byKey(const Key('planCheck-s1')), matching: find.text('Change')), findsOneWidget);
    // Given to Maria: the green box, and where the task lives.
    expect(find.text("It's on Maria's task list"), findsOneWidget);
    expect(find.byKey(const Key('lactation-b1')), findsNothing);
  });

  testWidgets('nothing planned: Not planned yet · Plan check', (tester) async {
    await _pump(
      tester,
      ConditionRow(breeding: _breeding(), sow: null, latest: null, assessedToday: false, assessmentCount: 0),
      onPlanCheck: () {},
    );
    expect(tester.widget<Text>(find.byKey(const Key('sowNextCheckValue-s1'))).data, 'Not planned yet');
    expect(find.descendant(of: find.byKey(const Key('planCheck-s1')), matching: find.text('Plan check')), findsOneWidget);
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

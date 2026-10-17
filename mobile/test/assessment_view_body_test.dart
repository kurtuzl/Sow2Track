// View Assessment (Owner and Caretaker share AssessmentViewBody): the result
// first on two clean lines, the day after farrowing for an After Farrowing
// assessment, and Action Taken — who recorded it ("Recorded by You" /
// "Recorded by Kurtaker (Caretaker)"), "Will be saved under your name" while
// typing, quick picks, and just "Add a note" for a Normal result.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/widgets/assessment_audit_info.dart';
import 'package:mobile/sow_condition/widgets/assessment_view_body.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

HealthAssessment _a({
  String riskLevel = 'high',
  String actionTaken = '',
  String actionTakenBy = '',
  String? actionTakenByUid,
  int? daysAfterFarrowing,
}) => HealthAssessment.fromJson({
  'id': 'a1',
  'breedingId': 'b1',
  'sowId': 's1',
  'sowNumber': 'AYUN',
  'assessmentDate': '2026-10-08',
  'gestationDay': 29,
  'appetite': 'no-appetite',
  'activityLevel': 'normal',
  'movement': 'normal',
  'physicalCondition': 'no-concern',
  'behavior': 'normal',
  'otherSigns': 'none',
  'notes': '',
  'photos': const [],
  'riskLevel': riskLevel,
  'riskIndicators': riskLevel == 'low'
      ? const []
      : const ['No appetite', 'Very inactive'],
  'recommendation': 'Watch her closely.',
  'actionTaken': actionTaken,
  'actionTakenBy': actionTakenBy,
  'actionTakenByUid': actionTakenByUid,
  'daysAfterFarrowing': daysAfterFarrowing,
  'submittedBy': 'ct-1',
  'submittedByName': 'Kurtaker',
  'ownerId': 'owner-1',
});

Future<List<String>> _pump(
  WidgetTester tester,
  HealthAssessment a, {
  String viewerUid = 'owner-1',
}) async {
  final saved = <String>[];
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeCaretakerAuthController(uid: viewerUid),
      child: MaterialApp(
        home: Scaffold(
          body: AssessmentViewBody(
            assessment: a,
            loadHistory: (_) async => const [],
            viewer: HistoryViewer.owner,
            saveAction: (id, text) async {
              saved.add(text);
              return HealthAssessment.fromJson({
                'id': id,
                'riskLevel': a.riskLevel,
                'actionTaken': text,
                'actionTakenBy': 'Kurt • Owner',
                'actionTakenByUid': viewerUid,
              });
            },
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return saved;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);
  severalTips();

  testWidgets(
    'the hero: date · gestation day on one line, Assessed By on its own',
    (tester) async {
      await _pump(tester, _a());
      final when = find.byKey(const Key('assessmentWhen'));
      expect(
        find.descendant(
          of: when,
          matching: find.textContaining('Gestation Day 29'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byKey(const Key('assessedBy')),
          matching: find.textContaining('Kurtaker'),
        ),
        findsOneWidget,
      );
      expect(find.byKey(const Key('riskIndicatorChips')), findsOneWidget);
    },
  );

  testWidgets('After Farrowing: the day after farrowing, not a gestation day', (
    tester,
  ) async {
    await _pump(tester, _a(daysAfterFarrowing: 5));
    final when = find.byKey(const Key('assessmentWhen'));
    expect(
      find.descendant(
        of: when,
        matching: find.textContaining('After Farrowing · Day 5'),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(of: when, matching: find.textContaining('Gestation Day')),
      findsNothing,
    );
  });

  testWidgets(
    'a caretaker\'s Action Taken: "Recorded by Kurtaker (Caretaker)"',
    (tester) async {
      await _pump(
        tester,
        _a(
          actionTaken: 'Called the vet',
          actionTakenBy: 'Kurtaker • Caretaker',
          actionTakenByUid: 'ct-1',
        ),
      );
      expect(find.text('Recorded by Kurtaker (Caretaker)'), findsOneWidget);
    },
  );

  testWidgets('the viewer\'s own Action Taken: "Recorded by You"', (
    tester,
  ) async {
    await _pump(
      tester,
      _a(
        actionTaken: 'Called the vet',
        actionTakenBy: 'Kurt • Owner',
        actionTakenByUid: 'owner-1',
      ),
    );
    expect(find.text('Recorded by You'), findsOneWidget);
  });

  testWidgets(
    'adding one: "Will be saved under your name"; picks toggle, the note stays separate; saved as You and shown as tags + note',
    (tester) async {
      final saved = await _pump(tester, _a());
      expect(
        find.textContaining('Not recorded yet', findRichText: true),
        findsOneWidget,
      );
      await tester.ensureVisible(find.text('Record action'));
      await tester.tap(find.text('Record action'));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('actionSavedAsYou')), findsOneWidget);
      await tester.ensureVisible(
        find.byKey(const Key('actionPick-actionPickCalledVet')),
      );
      final vet = find.byKey(const Key('actionPick-actionPickCalledVet'));
      await tester.tap(vet);
      await tester.tap(
        find.byKey(const Key('actionPick-actionPickGaveMedication')),
      );
      // Tap again: off.
      await tester.tap(vet);
      await tester.pump();
      // The note box only has what you type.
      final note = find.byKey(const Key('actionNote'));
      expect(tester.widget<TextField>(note).controller!.text, '');
      await tester.enterText(note, 'Vet comes tomorrow');
      await tester.pump();

      await tester.ensureVisible(find.text('Save'));
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(saved, ['Gave medication — Vet comes tomorrow']);
      expect(find.text('Recorded by You'), findsOneWidget);
    },
  );

  testWidgets('Normal with nothing recorded: just "Add a note"', (
    tester,
  ) async {
    await _pump(tester, _a(riskLevel: 'low'));
    expect(find.byKey(const Key('addActionNote')), findsOneWidget);
    expect(
      find.textContaining('Not recorded yet', findRichText: true),
      findsNothing,
    );
    expect(find.text('Record action'), findsNothing);
  });
}

void severalTips() {
  testWidgets(
    'a high-risk check with several tips draws fully (each tip its own key)',
    (tester) async {
      final a = HealthAssessment.fromJson({
        'id': 'a2', 'breedingId': 'b1', 'sowId': 's1', 'sowNumber': '115 YEANR',
        'assessmentDate': '2026-10-17',
        'gestationDay': 3,
        'formVersion': 2,
        'stage': 'bred',
        'appetite': 'normal',
        'activityLevel': 'less-active',
        'movement': 'difficulty-walking',
        'behavior': 'restless',
        'bodyCondition': 'thin',
        'bodySigns': ['skin-redness'],
        'pregnancySigns': ['pus-discharge'],
        'udderSigns': [],
        'riskLevel': 'high',
        'riskIndicators': [
          'Less active than usual',
          'Limping',
          'Thin',
          'Skin redness or spots',
          'Pus-like or bad-smelling discharge',
          'Restless',
        ],
        'recommendation': 'Needs attention today.',
        // Real 115 YEANR check: four tips.
        'advice': {
          'tips': ['tip.discharge', 'tip.footing', 'tip.skin', 'tip.bodyThin'],
        },
        'submittedBy': 'ct-1',
        'submittedByName': 'Kurtaker',
        'ownerId': 'owner-1',
      });
      await _pump(tester, a);
      expect(tester.takeException(), isNull);
      // Why this result: the answers it's based on.
      expect(
        find.textContaining('Based on: ', findRichText: true),
        findsOneWidget,
      );
      // Suggestions are removed: no tips at all.
      expect(find.byKey(const Key('assessmentRecommendation')), findsNothing);
    },
  );
}

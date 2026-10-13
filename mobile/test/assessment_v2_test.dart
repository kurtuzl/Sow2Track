// Health Assessment v2 on Mobile — the stage-aware checklist (Owner and
// Caretaker share it), its live preview, the result shown like View
// Assessment, the Suggested next step written for who's reading it, and the
// "From task" line (own recheck / done by someone else instead).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/assessment_rules.dart';
import 'package:mobile/models/assessment_history.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/sheets/assessment_form_sheet.dart';
import 'package:mobile/sow_condition/widgets/assessment_audit_info.dart';
import 'package:mobile/sow_condition/widgets/assessment_common.dart';
import 'package:mobile/sow_condition/widgets/assessment_view_body.dart';
import 'package:mobile/sow_condition/widgets/health_stage_filter.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Map<String, dynamic> _json({String riskLevel = 'medium', Map<String, dynamic> extra = const {}}) => {
      'id': 'a1',
      'breedingId': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUN',
      'assessmentDate': '2026-10-12',
      'gestationDay': 60,
      'appetite': 'reduced',
      'activityLevel': 'normal',
      'movement': 'normal',
      'behavior': 'normal',
      'riskLevel': riskLevel,
      'riskIndicators': const ['Eating less'],
      'recommendation': '',
      'submittedBy': 'ct-1',
      'submittedByName': 'Kurtaker',
      'ownerId': 'owner-1',
      'formVersion': 2,
      'stage': 'gestation',
      'indicatorCodes': const ['appetite.reduced'],
      'advice': const {'tips': ['tip.feedWater'], 'softCodes': [], 'nearFarrowing': false, 'earlyPostpartum': false},
      ...extra,
    };

Breeding _breeding({int daysAgo = 60}) => Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUN',
      'breed': 'Landrace',
      'breedingDate': DateTime.now().subtract(Duration(days: daysAgo)).toIso8601String().substring(0, 10),
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-12-01',
      'pregnancyStatus': 'confirmed',
      'completed': false,
    });

Widget _wrap(Widget child, {bool caretaker = false}) => ChangeNotifierProvider<AuthController>.value(
      value: caretaker ? fakeCaretakerAuthController(uid: 'ct-1') : fakeAuthController(),
      child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child))),
    );

Future<void> _pick(WidgetTester tester, String key) async {
  final f = find.byKey(Key(key));
  await tester.ensureVisible(f);
  await tester.pump();
  await tester.tap(f);
  await tester.pump();
}

Future<void> _answerAllNormal(WidgetTester tester, {String stageList = 'pregnancySigns'}) async {
  for (final key in [
    'opt-appetite-normal',
    'opt-activityLevel-normal',
    'opt-movement-normal',
    'opt-bodyCondition-good',
    'opt-bodySigns-none',
    if (stageList.isNotEmpty) 'opt-$stageList-none',
    'opt-behavior-normal',
  ]) {
    await _pick(tester, key);
  }
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('rules (mirror of the server)', () {
    ChecklistForm normal({Map<String, String> singles = const {}, Map<String, List<String>> lists = const {}}) =>
        ChecklistForm(
          singles: {
            'appetite': 'normal',
            'activityLevel': 'normal',
            'movement': 'normal',
            'bodyCondition': 'good',
            'behavior': 'normal',
            ...singles,
          },
          lists: {'bodySigns': [], 'pregnancySigns': [], 'udderSigns': [], ...lists},
        );

    test('a warning sign alone → Needs Attention; 3 Monitor signs → Needs Attention', () {
      expect(previewChecklistRisk(normal(singles: {'movement': 'cannot-stand'}), stage: 'gestation').riskLevel, 'high');
      expect(previewChecklistRisk(normal(singles: {'appetite': 'reduced'}), stage: 'gestation').riskLevel, 'medium');
      expect(
        previewChecklistRisk(normal(singles: {'appetite': 'reduced', 'activityLevel': 'less-active', 'bodyCondition': 'thin'}), stage: 'gestation')
            .riskLevel,
        'high',
      );
    });

    test('close to farrowing: eating less is listed as possibly normal, not counted', () {
      final r = previewChecklistRisk(normal(singles: {'appetite': 'reduced'}), stage: 'gestation', gestationDay: 112);
      expect(r.riskLevel, 'low');
      expect(r.softCodes, ['appetite.reduced']);
    });

    test('the stage-only section: pregnancy signs / udder & nursing / none when Open', () {
      List<String> keys(String stage) => [for (final s in checklistSectionsFor(stage)) for (final q in s.questions) q.key];
      expect(keys('gestation'), contains('pregnancySigns'));
      // Waiting for her check: "After breeding" — pus-like discharge only.
      expect(keys('bred'), contains('pregnancySigns'));
      final after = checklistSectionsFor('bred').firstWhere((s) => s.titleKey == 'secAfterBreeding');
      expect(after.questions.single.options.map((o) => o.value), ['pus-discharge']);
      expect(keys('lactating'), contains('udderSigns'));
      expect(keys('open'), isNot(anyOf(contains('pregnancySigns'), contains('udderSigns'))));
    });

    test('pregnancy signs: 3 clear options; pus-like discharge is Monitor, bleeding / early farrowing Needs Attention (not from day 110)', () {
      final q = checklistSectionsFor('gestation').expand((s) => s.questions).firstWhere((q) => q.key == 'pregnancySigns');
      expect(q.options.map((o) => o.value), ['pus-discharge', 'bleeding', 'early-farrowing']);
      String risk(List<String> signs, int day) =>
          previewChecklistRisk(normal(lists: {'pregnancySigns': signs}), stage: 'gestation', gestationDay: day).riskLevel;
      expect(risk(['pus-discharge'], 60), HealthAssessment.riskMedium);
      expect(risk(['bleeding'], 60), HealthAssessment.riskHigh);
      expect(risk(['early-farrowing'], 60), HealthAssessment.riskHigh);
      expect(risk(['early-farrowing'], 112), HealthAssessment.riskLow);
      expect(previewChecklistRisk(normal(lists: {'pregnancySigns': ['pus-discharge']}), stage: 'bred').riskLevel, HealthAssessment.riskMedium);
      expect(checklistBody(normal(lists: {'pregnancySigns': ['bleeding']}), 'open')['pregnancySigns'], isEmpty);
    });

    test('only the RRL-supported questions: no water, breathing, manure or temperature', () {
      final keys = [for (final s in checklistSectionsFor('gestation')) for (final q in s.questions) q.key];
      expect(keys, ['appetite', 'activityLevel', 'movement', 'bodyCondition', 'bodySigns', 'pregnancySigns', 'behavior']);
      final body = checklistBody(normal(lists: {'bodySigns': ['sores', 'vulva-injury']}), 'gestation');
      expect(body.keys, isNot(anyOf(contains('waterIntake'), contains('manure'), contains('breathing'), contains('temperatureC'))));
      expect(body['bodySigns'], ['sores', 'vulva-injury']);
      expect(previewChecklistRisk(normal(lists: {'bodySigns': ['vulva-injury']}), stage: 'gestation').codes, ['signs.vulvaInjury']);
    });
  });

  group('the form', () {
    Future<List<Map<String, dynamic>>> pumpForm(WidgetTester tester, {String stage = 'gestation', Breeding? breeding}) async {
      final sent = <Map<String, dynamic>>[];
      tester.view.physicalSize = const Size(900, 4000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(_wrap(AssessmentFormSheet(
        sowNumber: 'AYUN',
        sowBreed: 'Landrace',
        stage: stage,
        breeding: breeding,
        submit: (answers, notes, photos) async {
          sent.add(answers);
          return HealthAssessment.fromJson(_json());
        },
        resultBuilder: (saved) => const Text('result', key: Key('resultProbe')),
      )));
      await tester.pumpAndSettle();
      return sent;
    }

    testWidgets('Open (never bred): general questions only — submits the answers, then shows the result', (tester) async {
      final sent = await pumpForm(tester, stage: 'open');
      expect(find.byKey(const Key('q-pregnancySigns')), findsNothing);
      expect(find.byKey(const Key('q-udderSigns')), findsNothing);
      expect(tester.widget<Text>(find.byKey(const Key('assessmentStageLine'))).data, 'Open');
      final submit = find.byKey(const Key('submitAssessment'));
      expect(tester.widget<ElevatedButton>(submit).onPressed, isNull);
      await _answerAllNormal(tester, stageList: '');
      await _pick(tester, 'opt-bodySigns-sores');
      await _pick(tester, 'opt-bodySigns-vulva-injury');
      expect(find.byKey(const Key('assessmentTemperature')), findsNothing);
      expect(find.text('Shoulder or body sores'), findsOneWidget);
      expect(find.text('Vulva injury or bite'), findsOneWidget);
      expect(find.byKey(const Key('assessmentRiskPreview')), findsOneWidget);
      await _pick(tester, 'submitAssessment');
      await tester.pumpAndSettle();
      expect(sent.single['bodySigns'], ['sores', 'vulva-injury']);
      expect(sent.single['pregnancySigns'], isEmpty);
      expect(sent.single.containsKey('temperatureC'), isFalse);
      expect(find.byKey(const Key('resultProbe')), findsOneWidget);
    });

    testWidgets('"None" clears the ticked signs', (tester) async {
      await pumpForm(tester, breeding: _breeding());
      await _pick(tester, 'opt-bodySigns-swelling');
      await _pick(tester, 'opt-bodySigns-none');
      final none = tester.widget<Text>(find.descendant(of: find.byKey(const Key('opt-bodySigns-none')), matching: find.byType(Text)));
      expect(none.style?.color, isNot(isNull));
      await _answerAllNormal(tester);
      await _pick(tester, 'submitAssessment');
    });

    testWidgets('close to farrowing: the note, and eating less listed as possibly normal', (tester) async {
      await pumpForm(tester, breeding: _breeding(daysAgo: 112));
      expect(find.byKey(const Key('stageNote')), findsOneWidget);
      await _answerAllNormal(tester);
      await _pick(tester, 'opt-appetite-reduced');
      expect(
        tester.widget<Text>(find.byKey(const Key('assessmentPreviewSigns'))).data,
        'Eating less (can be normal now)',
      );
    });
  });

  group('the result / View Assessment', () {
    Future<void> pumpView(WidgetTester tester, HealthAssessment a, {bool caretaker = false, List<AssessmentHistoryEntry> history = const []}) async {
      tester.view.physicalSize = const Size(900, 3000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
        value: caretaker ? fakeCaretakerAuthController(uid: 'ct-1') : fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: AssessmentViewBody(
              assessment: a,
              saveAction: (id, text) async => a,
              loadHistory: (_) async => history,
              viewer: caretaker ? HistoryViewer.caretaker : HistoryViewer.owner,
            ),
          ),
        ),
      ));
      await tester.pumpAndSettle();
    }

    testWidgets('the Owner never reads "tell the farm owner"; tips and the guide note follow', (tester) async {
      await pumpView(tester, HealthAssessment.fromJson(_json(riskLevel: 'high')));
      final s = find.byKey(const Key('assessmentRecommendation'));
      expect(find.descendant(of: s, matching: find.textContaining('contact your veterinarian')), findsOneWidget);
      expect(find.descendant(of: s, matching: find.textContaining('Tell the farm owner')), findsNothing);
      expect(find.descendant(of: s, matching: find.textContaining('feeder and drinker')), findsOneWidget);
      expect(find.descendant(of: s, matching: find.textContaining('not a diagnosis')), findsOneWidget);
      expect(find.text('Eating less'), findsOneWidget);
    });

    testWidgets('a Caretaker is told to tell the farm owner', (tester) async {
      await pumpView(tester, HealthAssessment.fromJson(_json(riskLevel: 'high')), caretaker: true);
      expect(
        find.descendant(of: find.byKey(const Key('assessmentRecommendation')), matching: find.textContaining('Tell the farm owner now')),
        findsOneWidget,
      );
    });

    testWidgets('not improving since her last check', (tester) async {
      await pumpView(tester, HealthAssessment.fromJson(_json(riskLevel: 'high', extra: {'notImproving': true})));
      expect(find.byKey(const Key('assessmentNotImproving')), findsOneWidget);
    });

    AssessmentHistoryEntry entryWith(Map<String, dynamic> task, {String submittedBy = 'ct-1'}) =>
        AssessmentHistoryEntry.fromJson({
          ..._json(extra: {'taskId': 't1', 'submittedBy': submittedBy, 'submittedByName': submittedBy == 'ct-1' ? 'Kurtaker' : 'Kurt'}),
          'completedAt': '2026-10-12T01:00:00.000Z',
          'completedByName': 'Kurt',
          'undone': false,
          'task': {'id': 't1', 'title': 'Health Assessment Recheck - AYUN', 'createdAt': '2026-10-12T04:34:00.000Z', 'createdByName': 'Kurt', ...task},
          'activities': const [],
        });

    testWidgets("the Owner's own recheck: \"Your own recheck\", not \"Assigned to —\"", (tester) async {
      final a = HealthAssessment.fromJson(_json(extra: {'taskId': 't1', 'submittedBy': 'owner-1'}));
      await pumpView(tester, a, history: [
        entryWith({'assignedTo': null, 'assignedToName': '', 'assignedToUid': null}, submittedBy: 'owner-1'),
      ]);
      final line = find.byKey(const Key('assessmentTaskContext'));
      expect(find.descendant(of: line, matching: find.textContaining('Your own recheck')), findsOneWidget);
      expect(find.descendant(of: line, matching: find.textContaining('—')), findsNothing);
    });

    testWidgets("a caretaker's task someone else did: \"Done by … instead\"", (tester) async {
      final a = HealthAssessment.fromJson(_json(extra: {'taskId': 't1', 'submittedBy': 'owner-9', 'submittedByName': 'Kurt'}));
      await pumpView(tester, a, history: [
        entryWith({'assignedTo': 'c1', 'assignedToName': 'Kurtaker', 'assignedToUid': 'ct-1'}, submittedBy: 'owner-9'),
      ]);
      final line = find.byKey(const Key('assessmentTaskContext'));
      expect(find.descendant(of: line, matching: find.textContaining('Assigned to Kurtaker · Done by Kurt instead')), findsOneWidget);
    });
  });

  testWidgets('an assessment saved with the earlier checklist still shows water, breathing, manure and temperature', (tester) async {
    final old = HealthAssessment.fromJson(_json(extra: {
      'waterIntake': 'less',
      'breathing': ['coughing'],
      'manure': 'hard',
      'temperatureC': 39.6,
      'bodyCondition': 'good',
    }));
    await tester.pumpWidget(_wrap(ObservationGrid(assessment: old)));
    await tester.pumpAndSettle();
    expect(find.text('Drinking less'), findsOneWidget);
    expect(find.text('Coughing'), findsOneWidget);
    expect(find.text('Hard / dry'), findsOneWidget);
    expect(find.text('39.6 °C'), findsOneWidget);
  });

  testWidgets('pregnancy signs saved with the earlier options keep their names', (tester) async {
    final old = HealthAssessment.fromJson(_json(extra: {'stage': 'bred', 'bodyCondition': 'good', 'pregnancySigns': ['discharge']}));
    await tester.pumpWidget(_wrap(ObservationGrid(assessment: old)));
    await tester.pumpAndSettle();
    expect(find.text('Discharge'), findsOneWidget);
  });

  test('Not in Gestation: sows waiting for their check first, then Open', () {
    expect(waitingForCheckFirst(['open1', 'bred1', 'open2', 'bred2'], (r) => r.startsWith('bred')), ['bred1', 'bred2', 'open1', 'open2']);
  });

  test('a check that said "not pregnant" (Needs Rebreeding) makes her Open, filed under that breeding', () {
    final failed = Breeding.fromJson({
      'id': 'b9', 'sowId': 's9', 'sowNumber': 'DORA', 'breedingDate': '2026-09-01', 'gestationDays': 114,
      'expectedFarrowingDate': '2026-12-24', 'pregnancyStatus': 'unsuccessful', 'completed': false,
    });
    final st = assessmentStageOf([failed], '2026-10-12');
    expect(st.stage, 'open');
    expect(st.breeding?.id, 'b9');
  });
}

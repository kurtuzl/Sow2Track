// View Assessment layout (Owner and Caretaker): the sow in the header, the
// result with how it compares with her previous assessment, Normal's "No
// risk indicators" in the hero, the Follow-up box (amber until recorded, Add
// Action Taken + Schedule recheck side by side) and the task as a last line.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/app_colors.dart';
import 'package:mobile/models/assessment_history.dart';
import 'package:mobile/models/assessment_recheck.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/assessment_trend.dart';
import 'package:mobile/sow_condition/widgets/assessment_audit_info.dart';
import 'package:mobile/sow_condition/widgets/assessment_view_body.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Map<String, dynamic> _json(String id, String riskLevel, String date, {String? taskId}) => {
      'id': id,
      'breedingId': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUNS',
      'assessmentDate': date,
      'gestationDay': 103,
      'riskLevel': riskLevel,
      'riskIndicators': riskLevel == 'low' ? const [] : const ['Reduced appetite'],
      'recommendation': 'Continue monitoring the sow closely.',
      'actionTaken': '',
      'actionTakenBy': '',
      'submittedBy': 'ct-1',
      'submittedByName': 'Kurtaker',
      'ownerId': 'owner-1',
      'createdAt': '${date}T01:00:00.000Z',
      'taskId': ?taskId,
    };

AssessmentHistoryEntry _entry(String id, String riskLevel, String date, {bool undone = false, Map<String, dynamic>? task}) =>
    AssessmentHistoryEntry.fromJson({
      ..._json(id, riskLevel, date, taskId: task == null ? null : 't1'),
      'completedAt': '${date}T01:00:00.000Z',
      'completedByName': 'Kurtaker',
      'undone': undone,
      'task': task,
      'activities': const [],
    });

Future<void> _pump(
  WidgetTester tester,
  HealthAssessment a, {
  List<AssessmentHistoryEntry> history = const [],
  AssessmentRecheckState recheckState = const AssessmentRecheckState(canSchedule: true, today: '2026-10-12'),
  bool planFromCard = false,
}) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeCaretakerAuthController(uid: 'owner-1'),
      child: MaterialApp(
        home: Scaffold(
          body: AssessmentViewBody(
            assessment: a,
            saveAction: (id, text) async => a,
            loadHistory: (_) async => history,
            viewer: HistoryViewer.owner,
            recheck: RecheckActions(
              load: (_) async => recheckState,
              schedule: (id, {required dueDate, required dueTime, required title, required description, assignTo}) async =>
                  throw UnimplementedError(),
              planFromCard: planFromCard,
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

  test('compareWithPrevious: worse / better / same; undone skipped; null for the first', () {
    final current = HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12'));
    expect(compareWithPrevious(current, [_entry('a1', 'low', '2026-10-05')])?.trend, AssessmentTrend.worse);
    expect(compareWithPrevious(current, [_entry('a1', 'high', '2026-10-05')])?.trend, AssessmentTrend.better);
    expect(compareWithPrevious(current, [_entry('a1', 'medium', '2026-10-05')])?.trend, AssessmentTrend.same);
    final skipped = compareWithPrevious(current, [
      _entry('a0', 'high', '2026-10-01'),
      _entry('a1', 'low', '2026-10-08', undone: true),
    ]);
    expect(skipped?.previous.id, 'a0');
    expect(compareWithPrevious(current, [_entry('a2', 'medium', '2026-10-12')]), isNull);
  });

  testWidgets('the sow in the header; worse than last time, with the previous result', (tester) async {
    await _pump(
      tester,
      HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12')),
      history: [_entry('a1', 'low', '2026-10-05'), _entry('a2', 'medium', '2026-10-12')],
    );
    expect(tester.widget<Text>(find.byKey(const Key('assessmentSow'))).data, 'AYUNS');
    expect(find.text('Health Assessment'), findsNothing);
    final trend = find.byKey(const Key('assessmentTrend'));
    expect(find.descendant(of: trend, matching: find.textContaining('Worse than her last check', findRichText: true)), findsOneWidget);
    expect(find.descendant(of: trend, matching: find.textContaining('Last check: Normal · Oct 5, 2026', findRichText: true)), findsOneWidget);
  });

  testWidgets('Normal: "No risk indicators" in the hero, no separate panel, no comparison for her first', (tester) async {
    await _pump(tester, HealthAssessment.fromJson(_json('a1', 'low', '2026-10-12')));
    expect(find.byKey(const Key('noRiskIndicators')), findsOneWidget);
    expect(find.text('RISK INDICATORS'), findsNothing);
    expect(find.byKey(const Key('assessmentTrend')), findsNothing);
  });

  testWidgets('Monitor without a follow-up: an amber checklist — What was done? / Check her again, 0 of 2 done', (tester) async {
    await _pump(tester, HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12')));
    final box = find.byKey(const Key('assessmentFollowUp'));
    expect(find.descendant(of: box, matching: find.text('FOLLOW-UP')), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const Key('followUpProgress'))).data, '0 of 2 done');
    expect(find.text('What was done?'), findsOneWidget);
    expect(find.text('Check her again'), findsOneWidget);
    expect(find.byKey(const Key('recordAction')), findsOneWidget);
    expect(find.byKey(const Key('scheduleRecheck')), findsOneWidget);
    // "Check her again" sits below "What was done?".
    expect(
      tester.getTopLeft(find.text('Check her again')).dy > tester.getTopLeft(find.text('What was done?')).dy,
      isTrue,
    );
    final decoration = tester.widget<Container>(box).decoration! as BoxDecoration;
    expect((decoration.border! as Border).top.color, AppColors.amber200);
  });

  testWidgets('the header keeps the result; Signs noticed and the app\'s Suggested next step', (tester) async {
    await _pump(tester, HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12')));
    expect(find.descendant(of: find.byKey(const Key('assessmentHeaderResult')), matching: find.text('Needs Monitoring')), findsOneWidget);
    expect(find.text('SIGNS NOTICED (1)'), findsOneWidget);
    expect(find.text('SUGGESTED NEXT STEP'), findsOneWidget);
    expect(find.text('from the app'), findsOneWidget);
  });

  testWidgets('Normal: Signs noticed — None; no checklist', (tester) async {
    await _pump(tester, HealthAssessment.fromJson(_json('a1', 'low', '2026-10-12')));
    expect(find.descendant(of: find.byKey(const Key('noRiskIndicators')), matching: find.text('None')), findsOneWidget);
    expect(find.byKey(const Key('assessmentFollowUp')), findsNothing);
  });

  testWidgets('recheck already scheduled + action recorded: 2 of 2 done, the planned recheck in blue', (tester) async {
    const scheduled = AssessmentRecheckState(
      canSchedule: false,
      reason: 'scheduled',
      today: '2026-10-12',
      recheck: AssessmentRecheck(taskId: 't1', title: 'x', dueDate: '2026-10-15', dueTime: '08:00', assignedTo: 'c1', assigneeName: 'Kurtaker'),
    );
    await _pump(
      tester,
      HealthAssessment.fromJson({..._json('a2', 'medium', '2026-10-12'), 'actionTaken': 'Called the vet', 'actionTakenBy': 'Kurt • Owner'}),
      recheckState: scheduled,
    );
    expect(tester.widget<Text>(find.byKey(const Key('followUpProgress'))).data, '2 of 2 done');
    final line = tester.widget<Container>(find.byKey(const Key('recheckScheduled'))).decoration! as BoxDecoration;
    expect(line.color, AppColors.blue50);
  });

  testWidgets('an older assessment (no recheck): just "What was done?", no count', (tester) async {
    await _pump(
      tester,
      HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12')),
      recheckState: const AssessmentRecheckState(canSchedule: false, reason: 'notLatest', today: '2026-10-12'),
    );
    expect(find.byKey(const Key('followUpProgress')), findsNothing);
    expect(find.text('Check her again'), findsNothing);
  });

  testWidgets('Owner: the next check is read-only (planned from her card) — no Schedule button, no count', (tester) async {
    await _pump(tester, HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12')), planFromCard: true);
    expect(find.byKey(const Key('scheduleRecheck')), findsNothing);
    expect(find.byKey(const Key('followUpProgress')), findsNothing);
    expect(find.text('Check her again'), findsNothing);
    expect(find.text('Next check'), findsOneWidget);
    expect(
      tester.widget<Text>(find.byKey(const Key('nextCheckNotPlanned'))).data,
      'Not planned yet. Plan it from her card on the Health page.',
    );
    // Still amber until What was done? is recorded.
    final decoration = tester.widget<Container>(find.byKey(const Key('assessmentFollowUp'))).decoration! as BoxDecoration;
    expect((decoration.border! as Border).top.color, AppColors.amber200);
  });

  testWidgets('Owner: a planned check shows when and who', (tester) async {
    const scheduled = AssessmentRecheckState(
      canSchedule: false,
      reason: 'scheduled',
      today: '2026-10-12',
      recheck: AssessmentRecheck(taskId: 't1', title: 'x', dueDate: '2026-10-15', dueTime: '08:00', assignedTo: 'c1', assigneeName: 'Kurtaker'),
    );
    await _pump(tester, HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12')), recheckState: scheduled, planFromCard: true);
    expect(find.byKey(const Key('recheckScheduled')), findsOneWidget);
    expect(find.text('Assigned to Kurtaker'), findsOneWidget);
  });

  testWidgets('the task it completed is the last line: From task, assigned to, created', (tester) async {
    final task = {'id': 't1', 'title': 'Health Assessment - AYUNS', 'createdAt': '2026-10-08T12:02:00.000Z', 'createdByName': 'Kurt', 'assignedToName': 'Kurtaker'};
    await _pump(
      tester,
      HealthAssessment.fromJson(_json('a2', 'medium', '2026-10-12', taskId: 't1')),
      history: [_entry('a2', 'medium', '2026-10-12', task: task)],
    );
    final line = find.byKey(const Key('assessmentTaskContext'));
    expect(find.descendant(of: line, matching: find.text('From task: Health Assessment - AYUNS')), findsOneWidget);
    expect(find.descendant(of: line, matching: find.textContaining('Assigned to Kurtaker · Created ')), findsOneWidget);
    expect(tester.getTopLeft(line).dy > tester.getTopLeft(find.byKey(const Key('assessmentFollowUp'))).dy, isTrue);
  });
}

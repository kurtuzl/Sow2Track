// Schedule recheck (View Assessment, Owner and Caretaker): a follow-up Health
// Assessment task for a Monitor / Needs Attention result; the open one shows
// instead of the button; disabled without a caretaker; nothing for Normal.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/assessment_recheck.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/widgets/assessment_audit_info.dart';
import 'package:mobile/sow_condition/widgets/assessment_view_body.dart';
import 'package:mobile/sow_condition/widgets/schedule_recheck.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

HealthAssessment _a({String riskLevel = 'medium'}) => HealthAssessment.fromJson({
      'id': 'a1',
      'breedingId': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUNS',
      'assessmentDate': '2026-10-12',
      'gestationDay': 103,
      'riskLevel': riskLevel,
      'riskIndicators': riskLevel == 'low' ? const [] : const ['Reduced appetite'],
      'recommendation': 'Watch her.',
      'actionTaken': '',
      'actionTakenBy': '',
      'submittedBy': 'owner-1',
      'submittedByName': 'Kurt',
      'ownerId': 'owner-1',
    });

const _none = AssessmentRecheckState(canSchedule: true, today: '2026-10-12');

class _Calls {
  int loads = 0;
  final scheduled = <Map<String, String>>[];
}

Future<_Calls> _pump(WidgetTester tester, HealthAssessment a, AssessmentRecheckState state) async {
  final calls = _Calls();
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeCaretakerAuthController(uid: 'owner-1'),
      child: MaterialApp(
        home: Scaffold(
          body: AssessmentViewBody(
            assessment: a,
            loadHistory: (_) async => const [],
            viewer: HistoryViewer.owner,
            saveAction: (id, text) async => a,
            recheck: RecheckActions(
              load: (id) async {
                calls.loads++;
                return state;
              },
              schedule: (id, {required dueDate, required dueTime, required title, required description, assignTo}) async {
                calls.scheduled.add({'dueDate': dueDate, 'dueTime': dueTime, 'title': title, 'description': description, 'assignTo': ?assignTo});
                return AssessmentRecheck(
                  taskId: 't9',
                  title: title,
                  dueDate: dueDate,
                  dueTime: dueTime,
                  assignedTo: 'c1',
                  assigneeName: 'Kurtaker',
                );
              },
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return calls;
}

Future<void> _tap(WidgetTester tester, Key key) async {
  await tester.ensureVisible(find.byKey(key));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(key));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('default date: tomorrow for Needs Attention, 3 days for Monitor, never past weaning', () {
    expect(defaultRecheckDate('high', '2026-10-12', null), '2026-10-13');
    expect(defaultRecheckDate('medium', '2026-10-12', null), '2026-10-15');
    expect(defaultRecheckDate('medium', '2026-10-12', '2026-10-14'), '2026-10-14');
    expect(addDaysIso('2026-10-30', 3), '2026-11-02');
  });

  testWidgets('Monitor: schedules a recheck in 3 days, then shows it', (tester) async {
    final calls = await _pump(tester, _a(), _none);
    await _tap(tester, const Key('scheduleRecheck'));
    expect(find.byKey(const Key('scheduleRecheckForm')), findsOneWidget);
    await _tap(tester, const Key('confirmScheduleRecheck'));

    expect(calls.scheduled, [
      {
        'dueDate': '2026-10-15',
        'dueTime': '08:00',
        'title': 'Health Assessment Recheck - AYUNS',
        'description': 'Follow-up of the Oct 12, 2026 assessment (Needs Monitoring).',
      }
    ]);
    expect(find.byKey(const Key('recheckScheduled')), findsOneWidget);
    expect(find.textContaining('Recheck scheduled · Oct 15, 2026, 8:00 AM'), findsOneWidget);
    expect(find.text('Assigned to Kurtaker'), findsOneWidget);
  });

  testWidgets('presets past weaning are hidden', (tester) async {
    await _pump(
      tester,
      _a(riskLevel: 'high'),
      const AssessmentRecheckState(canSchedule: true, today: '2026-10-12', lastDay: '2026-10-14'),
    );
    await _tap(tester, const Key('scheduleRecheck'));
    expect(find.byKey(const Key('recheckPreset-1')), findsOneWidget);
    expect(find.byKey(const Key('recheckPreset-7')), findsNothing);
    expect(find.textContaining('Until weaning'), findsOneWidget);
  });

  testWidgets('an open Health Assessment task shows instead of the button', (tester) async {
    await _pump(
      tester,
      _a(),
      const AssessmentRecheckState(
        canSchedule: false,
        reason: 'scheduled',
        today: '2026-10-12',
        recheck: AssessmentRecheck(taskId: 't1', title: 'x', dueDate: '2026-10-13', dueTime: '09:00', assigneeName: 'Kurtaker'),
      ),
    );
    expect(find.byKey(const Key('recheckScheduled')), findsOneWidget);
    expect(find.byKey(const Key('scheduleRecheck')), findsNothing);
  });

  testWidgets('blocked (an older server): disabled, with the reason', (tester) async {
    await _pump(tester, _a(), const AssessmentRecheckState(canSchedule: false, reason: 'noCaretaker', today: '2026-10-12'));
    expect(find.byKey(const Key('scheduleRecheckBlocked')), findsOneWidget);
    expect(find.text('No caretakers on the farm yet.'), findsOneWidget);
  });

  testWidgets('older assessment: nothing shown', (tester) async {
    final calls = await _pump(tester, _a(), const AssessmentRecheckState(canSchedule: false, reason: 'notLatest', today: '2026-10-12'));
    expect(calls.loads, 1);
    expect(find.byKey(const Key('scheduleRecheck')), findsNothing);
    expect(find.byKey(const Key('recheckScheduled')), findsNothing);
  });

  testWidgets('Normal: no recheck and no request', (tester) async {
    final calls = await _pump(tester, _a(riskLevel: 'low'), _none);
    expect(calls.loads, 0);
    expect(find.byKey(const Key('scheduleRecheck')), findsNothing);
  });
}

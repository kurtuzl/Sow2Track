// A caretaker opens their Heat Check task (Awaiting Check, her task line on
// the sheet) and taps Record heat check: the sheet opens (it once did
// nothing — a date was read with watch inside the tap).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/pregnancy_check/heat_check_sheet.dart';
import 'package:mobile/pregnancy_check/heat_task_screen.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_home_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;
ApiClient _client() => ApiClient(tokenProvider: _noToken);
final bred = addCheckDays(todayString(), -20);
final b = Breeding.fromJson({
  'id': 'a',
  'sowId': 'sow-a',
  'sowNumber': 'Rosa',
  'breed': 'Duroc',
  'breedingDate': bred,
  'gestationDays': 114,
  'expectedFarrowingDate': addCheckDays(bred, 114),
  'boarId': '',
  'notes': '',
  'pregnancyStatus': 'pending',
  'breedingAttempts': [
    {'date': bred, 'boarId': '', 'result': 'pending'},
  ],
  'completed': false,
  'ownerId': 'owner-1',
});

class _Home extends MyHomeApi {
  _Home() : super(_client());
  @override
  Future<List<Sow>> mySows() async => const [];
  @override
  Future<List<Breeding>> myBreedings() async => [b];
  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => const [];
}

class _Checks extends PregnancyCheckApi {
  _Checks() : super(_client());
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})>
  overview() async => (
    checks: <PregnancyCheck>[],
    openTasks: [
      OpenHeatTask(taskId: 't1', sowId: 'sow-a', dueDate: todayString()),
    ],
  );
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);
  testWidgets(
    'caretaker, from their Heat Check task: Record heat check opens the sheet',
    (tester) async {
      tester.view.physicalSize = const Size(393 * 3, 2400 * 3);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      final home = MyHomeController(api: _Home());
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthController>.value(
              value: fakeAuthController(),
            ),
            ChangeNotifierProvider<MyHomeController>.value(value: home),
            ChangeNotifierProvider<MyPregnancyCheckController>.value(
              value: MyPregnancyCheckController(api: _Checks()),
            ),
          ],
          child: MaterialApp(
            home: HeatTaskScreen.forTask(
              task: Task.fromJson({
                'id': 't1',
                'title': 'Heat check - Rosa',
                'category': 'breeding',
                'action': 'heat_check',
                'sowId': 'sow-a',
                'dueDate': todayString(),
                'dueTime': '06:00',
                'completed': false,
                'ownerId': 'owner-1',
              }),
              caretaker: true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final btn = find.byKey(const Key('recordHeatCheck'));
      expect(btn, findsOneWidget);
      await tester.tap(btn, warnIfMissed: true);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.byType(HeatCheckSheet), findsOneWidget);
    },
  );
}

// The Owner does the recheck: the recheck form's "Who will do it?" choice,
// "Assigned to You" once scheduled, and — on the Owner's Tasks screen — Do
// Assessment on their own Health Assessment task (ticking it while the sow
// can be assessed goes to her assessment too).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/assessment_recheck.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/farm_api.dart';
import 'package:mobile/services/notification_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/sow_condition/widgets/assessment_audit_info.dart';
import 'package:mobile/sow_condition/widgets/assessment_view_body.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/farm_controller.dart';
import 'package:mobile/state/notification_controller.dart';
import 'package:mobile/state/task_controller.dart';
import 'package:mobile/tasks/tasks_screen.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';

Future<String?> _noToken() async => null;

final _monitor = HealthAssessment.fromJson({
  'id': 'a1',
  'breedingId': 'b1',
  'sowId': 's1',
  'sowNumber': 'AYUNS',
  'assessmentDate': '2026-10-12',
  'gestationDay': 103,
  'riskLevel': 'medium',
  'riskIndicators': const ['Reduced appetite'],
  'recommendation': 'Watch her.',
  'actionTaken': '',
  'actionTakenBy': '',
  'submittedBy': 'owner-1',
  'submittedByName': 'Kurt',
  'ownerId': 'owner-1',
});

const _mine = AssessmentRecheck(taskId: 't9', title: 'x', dueDate: '2026-10-15', dueTime: '08:00');

Future<List<String?>> _pumpView(WidgetTester tester, AssessmentRecheckState state) async {
  final assignTos = <String?>[];
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeCaretakerAuthController(uid: 'owner-1'),
      child: MaterialApp(
        home: Scaffold(
          body: AssessmentViewBody(
            assessment: _monitor,
            saveAction: (id, text) async => _monitor,
            loadHistory: (_) async => const [],
            viewer: HistoryViewer.owner,
            recheck: RecheckActions(
              load: (_) async => state,
              schedule: (id, {required dueDate, required dueTime, required title, required description, assignTo}) async {
                assignTos.add(assignTo);
                return _mine;
              },
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return assignTos;
}

Future<void> _tap(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

Task _haTask() => Task.fromJson({
      'id': 'rc',
      'title': 'Health Assessment Recheck - AYUN',
      'description': '',
      'category': 'health-monitoring',
      'sowId': 's1',
      'dueDate': '2099-01-01',
      'dueTime': '08:00',
      'completed': false,
      'ownerId': 'owner-1',
      'assignedTo': null,
      'action': 'health_assessment',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Task _plainTask() => Task.fromJson({
      'id': 'plain',
      'title': 'Clean pen',
      'description': '',
      'category': 'cleaning',
      'sowId': null,
      'dueDate': '2099-01-01',
      'dueTime': '08:00',
      'completed': false,
      'ownerId': 'owner-1',
      'assignedTo': null,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeTaskApi extends TaskApi {
  _FakeTaskApi() : super(ApiClient(tokenProvider: _noToken));
  int completes = 0;
  @override
  Future<List<Task>> list() async => [_haTask(), _plainTask()];
  @override
  Future<List<Task>> listCaretakerManagement() async => [];
  @override
  Future<Task> complete(String id) async {
    completes++;
    throw StateError('should not tick a Health Assessment task');
  }
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => [];
}

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Caretaker>> list() async => [];
}

Future<(_FakeTaskApi, List<Object?>)> _pumpTasks(WidgetTester tester) async {
  tester.view.physicalSize = const Size(900, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final api = _FakeTaskApi();
  final tasks = TaskController(taskApi: api, sowApi: _FakeSowApi());
  await tasks.load();
  final launched = <Object?>[];
  final router = GoRouter(
    initialLocation: '/tasks',
    routes: [
      GoRoute(path: '/tasks', builder: (_, _) => const TasksScreen()),
      GoRoute(
        path: '/sow-condition',
        builder: (_, state) {
          launched.add(state.extra);
          return const Scaffold(body: Text('Health'));
        },
      ),
    ],
  );
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<FarmController>.value(
            value: FarmController(farmApi: FarmApi(ApiClient(tokenProvider: _noToken)))),
        ChangeNotifierProvider<NotificationController>.value(
            value: NotificationController(notificationApi: NotificationApi(ApiClient(tokenProvider: _noToken)))),
        ChangeNotifierProvider<TaskController>.value(value: tasks),
        ChangeNotifierProvider<CaretakerController>.value(
            value: CaretakerController(caretakerApi: _FakeCaretakerApi())),
      ],
      child: MaterialApp.router(routerConfig: router),
    ),
  );
  await tester.pumpAndSettle();
  return (api, launched);
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('"Who will do it?": Me (Owner) by default, or any caretaker — "Assigned to You"', (tester) async {
    final assignTos = await _pumpView(
      tester,
      const AssessmentRecheckState(
        canSchedule: true,
        today: '2026-10-12',
        caretakers: [(id: 'c1', name: 'Kurtaker')],
        canAssignToMe: true,
      ),
    );
    await _tap(tester, find.byKey(const Key('scheduleRecheck')));
    expect(find.text('Kurtaker'), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('who-me')), matching: findLucide(Lucide.circleDot)), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('who-c1')), matching: findLucide(Lucide.circleDot)), findsNothing);
    await _tap(tester, find.byKey(const Key('confirmScheduleRecheck')));
    expect(assignTos, ['me']);
    expect(find.text('Assigned to You'), findsOneWidget);
  });

  testWidgets('no caretakers on the farm: only "Me (Owner)", selected', (tester) async {
    final assignTos = await _pumpView(
      tester,
      const AssessmentRecheckState(canSchedule: true, today: '2026-10-12', canAssignToMe: true),
    );
    await _tap(tester, find.byKey(const Key('scheduleRecheck')));
    expect(find.byKey(const Key('who-c1')), findsNothing);
    expect(find.descendant(of: find.byKey(const Key('who-me')), matching: findLucide(Lucide.circleDot)), findsOneWidget);
    expect(find.text("No caretakers on the farm yet, so you'll do the check."), findsOneWidget);
    await _tap(tester, find.byKey(const Key('confirmScheduleRecheck')));
    expect(assignTos, ['me']);
  });

  testWidgets("a caretaker sees the Owner's recheck as \"Assigned to the Owner\" — no choice offered", (tester) async {
    await _pumpView(
      tester,
      const AssessmentRecheckState(canSchedule: false, reason: 'scheduled', today: '2026-10-12', recheck: _mine),
    );
    expect(find.text('Assigned to the Owner'), findsOneWidget);
  });

  testWidgets("Owner's Tasks: Do Assessment on their own recheck opens the sow's assessment with the task", (tester) async {
    final (api, launched) = await _pumpTasks(tester);
    expect(find.byKey(const Key('taskDoAssessment-plain')), findsNothing);
    await _tap(tester, find.byKey(const Key('taskDoAssessment-rc')));
    expect(launched.single, isA<HealthTaskLaunch>());
    final launch = launched.single! as HealthTaskLaunch;
    expect((launch.sowId, launch.taskId), ('s1', 'rc'));
    expect(api.completes, 0);
  });

  testWidgets('ticking it goes to the assessment instead of completing it', (tester) async {
    final (api, launched) = await _pumpTasks(tester);
    final circle = find.descendant(of: find.byKey(const Key('taskCard-rc')), matching: find.byWidgetPredicate((w) => w is LucideIcon && w.glyph == Lucide.circle));
    await _tap(tester, circle);
    expect(launched, hasLength(1));
    expect(api.completes, 0);
  });
}

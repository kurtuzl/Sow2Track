// Owner Mobile — notification tap → the notification's own record.
// Same MultiProvider + fake-API-subclass conventions as the other screen
// tests. Covers: legacy/unknown types, the Owner sheet's routes + launch
// payloads (and that the tap marks the notification read), the Tasks screen
// forwarding a caretaker's task to that caretaker's details, the Health page
// opening the notification's assessment, and the Caretaker details
// highlighting the task.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/caretaker_detail_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/models/assessment_history.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/notifications/notification_center_sheet.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/farm_api.dart';
import 'package:mobile/services/health_assessment_api.dart';
import 'package:mobile/services/notification_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow_condition/sow_condition_screen.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/farm_controller.dart';
import 'package:mobile/state/health_assessment_controller.dart';
import 'package:mobile/state/notification_controller.dart';
import 'package:mobile/state/sow_controller.dart';
import 'package:mobile/state/task_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';
import 'package:mobile/tasks/tasks_screen.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

AppNotification _n(
  String type, {
  String id = 'n1',
  String? sowId,
  String? taskId,
  String? healthAssessmentId,
  Map<String, dynamic> data = const {},
}) =>
    AppNotification.fromJson({
      'id': id,
      'type': type,
      'sowId': sowId,
      'breedingId': null,
      'taskId': taskId,
      'healthAssessmentId': healthAssessmentId,
      'caretakerId': null,
      'data': data,
      'read': false,
      'readAt': null,
      // Recent — older than 30 days sits behind "Show older".
      'createdAt': DateTime.now().toUtc().toIso8601String(),
    });

Task _task(String id, {String? assignedTo, bool completed = false}) => Task.fromJson({
      'id': id,
      'title': 'Health Assessment - AYUN',
      'category': 'health-monitoring',
      'sowId': null,
      'dueDate': '2099-01-01',
      'completed': completed,
      'completedAt': completed ? '2026-10-08T06:00:00.000Z' : null,
      'ownerId': 'owner-1',
      'assignedTo': assignedTo,
      'completedByRole': completed ? 'caretaker' : null,
      'createdAt': '2026-10-08T00:00:00.000Z',
    });

Caretaker _caretaker() => Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'name': 'Maria Santos',
      'status': 'active',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Sow _sow(String id, String tag) => Sow.fromJson({
      'id': id,
      'tagId': tag,
      'breed': 'Landrace',
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
    });

Breeding _breeding(String id, String sowId, String tag) => Breeding.fromJson({
      'id': id,
      'sowId': sowId,
      'sowNumber': tag,
      'breed': 'Landrace',
      'breedingDate': '2026-08-01',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-11-23',
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
      'createdAt': '2026-08-01T00:00:00.000Z',
    });

Map<String, dynamic> _assessmentJsonFor(String id, String recommendation) => {
      'id': id,
      'breedingId': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUN',
      'assessmentDate': '2026-09-01',
      'gestationDay': 30,
      'appetite': 'normal',
      'activityLevel': 'normal',
      'movement': 'normal',
      'physicalCondition': 'no-concern',
      'behavior': 'normal',
      'otherSigns': 'none',
      'notes': recommendation,
      'photos': const [],
      'riskLevel': 'low',
      'riskIndicators': const [],
      'recommendation': recommendation,
      'submittedBy': 'ct-uid',
      'submittedByName': 'Maria Santos',
      'ownerId': 'owner-1',
      'createdAt': '2026-09-01T00:00:00.000Z',
    };

HealthAssessment _assessment(String id, String breedingId, String sowId, String tag, String recommendation) =>
    HealthAssessment.fromJson({
      'id': id,
      'breedingId': breedingId,
      'sowId': sowId,
      'sowNumber': tag,
      'assessmentDate': id == 'a2' ? '2026-10-08' : '2026-10-01',
      'gestationDay': 60,
      'appetite': 'normal',
      'activityLevel': 'normal',
      'movement': 'normal',
      'physicalCondition': 'no-concern',
      'behavior': 'normal',
      'otherSigns': 'none',
      'notes': recommendation,
      'photos': const [],
      'riskLevel': 'low',
      'riskIndicators': const [],
      'recommendation': recommendation,
      'actionTaken': 'Checked',
      'submittedBy': 'ct-uid',
      'submittedByName': 'Maria Santos',
      'ownerId': 'owner-1',
      'createdAt': '2026-10-08T00:00:00.000Z',
      'taskId': id == 'a1' ? 't1' : null,
    });

class _FakeNotificationApi extends NotificationApi {
  _FakeNotificationApi(this.items) : super(ApiClient(tokenProvider: _noToken));
  final List<AppNotification> items;
  final List<String> marked = [];

  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async =>
      (notifications: items, unreadCount: items.where((n) => !n.read).length);

  @override
  Future<AppNotification> markRead(String id) async {
    marked.add(id);
    return items.firstWhere((n) => n.id == id).copyWith(read: true);
  }
}

class _FakeTaskApi extends TaskApi {
  _FakeTaskApi({this.caretakers = const []}) : super(ApiClient(tokenProvider: _noToken));
  final List<Task> caretakers;

  /// The Owner's own tasks — none here, so every notified task is a
  /// caretaker's (or gone).
  @override
  Future<List<Task>> list() async => [];
  @override
  Future<List<Task>> listCaretakerManagement() async => caretakers;
}

class _FakeSowApi extends SowApi {
  _FakeSowApi([this.sows = const []]) : super(ApiClient(tokenProvider: _noToken));
  final List<Sow> sows;
  @override
  Future<List<Sow>> list() async => sows;
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi([this.breedings = const []]) : super(ApiClient(tokenProvider: _noToken));
  final List<Breeding> breedings;
  @override
  Future<List<Breeding>> list() async => breedings;
}

class _FakeAssessmentApi extends HealthAssessmentApi {
  _FakeAssessmentApi([this.assessments = const []]) : super(ApiClient(tokenProvider: _noToken));
  final List<HealthAssessment> assessments;
  final List<String?> createdActions = [];
  @override
  Future<List<HealthAssessment>> list() async => assessments;

  @override
  Future<HealthAssessment> create({
    required String breedingId,
    required String appetite,
    required String activityLevel,
    required String movement,
    required String physicalCondition,
    required String behavior,
    required String otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
    String? taskId,
  }) async {
    createdActions.add(actionTaken);
    return HealthAssessment.fromJson({
      ..._assessmentJsonFor('new', 'New recommendation'),
      'actionTaken': actionTaken ?? '',
      'actionTakenBy': 'Kurt • Owner',
    });
  }

  @override
  Future<HealthAssessment> createV2({
    required String sowId,
    required Map<String, dynamic> answers,
    String? notes,
    List<String>? photos,
    String? taskId,
  }) =>
      create(
        breedingId: '',
        appetite: '',
        activityLevel: '',
        movement: '',
        physicalCondition: '',
        behavior: '',
        otherSigns: '',
      );

  /// a1 was submitted for the caretaker's Health Assessment task.
  @override
  Future<List<AssessmentHistoryEntry>> history(String breedingId) async => [
        AssessmentHistoryEntry.fromJson({
          'id': 'a1',
          'breedingId': 'b1',
          'sowId': 's1',
          'sowNumber': 'AYUN',
          'assessmentDate': '2026-10-01',
          'riskLevel': 'low',
          'taskId': 't1',
          'completedAt': '2026-10-07T23:35:00.000Z',
          'completedByName': 'Maria Santos',
          'undone': false,
          'task': {
            'id': 't1',
            'title': 'Health Assessment - AYUN',
            'createdAt': '2026-10-07T22:00:00.000Z',
            'createdByName': 'Kurt',
            'assignedToName': 'Maria Santos',
          },
          'activities': const [],
        }),
      ];
}

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Caretaker>> list() async => [_caretaker()];
}

/// Records the route + launch payload a notification tap produced.
class _Probe extends StatelessWidget {
  const _Probe(this.label, this.extra);
  final String label;
  final Object? extra;
  @override
  Widget build(BuildContext context) => Scaffold(body: Text('probe:$label'));
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('model + controller', () {
    test('the legacy "request completed" type reads as Health Assessment Created', () {
      expect(_n('healthAssessmentRequestCompleted').type, AppNotificationType.healthAssessmentCreated);
    });

    test('unknown types are dropped and the badge counts only what is shown', () async {
      final c = NotificationController(
        notificationApi: _FakeNotificationApi([
          _n('taskCompleted', id: 'a'),
          _n('somethingNew', id: 'b'),
          _n('healthAssessmentRequestCompleted', id: 'c'),
        ]),
      );
      await c.load();
      expect(c.notifications.map((n) => n.id), ['a', 'c']);
      expect(c.unreadCount, 2);
    });

    test('caretaker events expose the caretaker they are about', () {
      expect(_n('caretakerJoined', data: {'caretakerId': 'c1'}).subjectCaretakerId, 'c1');
      expect(_n('caretakerJoined').subjectCaretakerId, isNull);
    });
  });

  group('Owner notification sheet', () {
    late List<Object?> extras;

    Future<_FakeNotificationApi> pumpSheet(WidgetTester tester, AppNotification notification) async {
      extras = [];
      final api = _FakeNotificationApi([notification]);
      final controller = NotificationController(notificationApi: api);
      await controller.load();
      GoRoute probe(String path) => GoRoute(
            path: path,
            builder: (_, state) {
              extras.add(state.extra);
              return _Probe(path, state.extra);
            },
          );
      final router = GoRouter(routes: [
        GoRoute(
          path: '/',
          builder: (context, state) {
            extras.add(state.extra);
            return Scaffold(
              body: TextButton(
                onPressed: () => openNotificationCenterSheet(context),
                child: const Text('bell'),
              ),
            );
          },
        ),
        probe('/tasks'),
        probe('/sow-condition'),
        probe('/caretaker'),
        probe('/sow/:id'),
      ]);
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
            ChangeNotifierProvider<NotificationController>.value(value: controller),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.tap(find.text('bell'));
      await tester.pumpAndSettle();
      return api;
    }

    testWidgets('Task Completed (a Health Assessment task) → Tasks with that task, marked read', (tester) async {
      final api = await pumpSheet(tester, _n('taskCompleted', id: 'n7', taskId: 't42', data: {'caretakerName': 'Maria', 'taskTitle': 'HA'}));
      await tester.tap(find.text('Farm task done'));
      await tester.pumpAndSettle();

      expect(find.text('probe:/tasks'), findsOneWidget);
      expect((extras.last as TaskNotificationLaunch).taskId, 't42');
      expect(api.marked, ['n7']);
    });

    testWidgets('Health Assessment Created → Health focused on the sow + that assessment', (tester) async {
      await pumpSheet(tester, _n('healthAssessmentCreated', sowId: 's1', healthAssessmentId: 'a1'));
      await tester.tap(find.text('Health assessment done'));
      await tester.pumpAndSettle();

      expect(find.text('probe:/sow-condition'), findsOneWidget);
      final launch = extras.last as HealthNotificationLaunch;
      expect(launch.sowId, 's1');
      expect(launch.assessmentId, 'a1');
    });

    testWidgets('Sow Attention → Health focused on the sow + that assessment', (tester) async {
      await pumpSheet(tester, _n('sowAttention', sowId: 's2', healthAssessmentId: 'a2', data: {'riskLevel': 'high'}));
      await tester.tap(find.text('Sow attention'));
      await tester.pumpAndSettle();
      final launch = extras.last as HealthNotificationLaunch;
      expect((launch.sowId, launch.assessmentId), ('s2', 'a2'));
    });

    testWidgets('Leave Request → that caretaker\'s leave review', (tester) async {
      await pumpSheet(tester, _n('caretakerLeaveRequested', data: {'caretakerName': 'Maria', 'caretakerId': 'c1'}));
      await tester.tap(find.text('Leave request'));
      await tester.pumpAndSettle();
      final launch = extras.last as CaretakerNotificationLaunch;
      expect((launch.caretakerId, launch.reviewLeave, launch.taskId), ('c1', true, null));
    });

    testWidgets('Caretaker Joined → that caretaker', (tester) async {
      await pumpSheet(tester, _n('caretakerJoined', data: {'caretakerName': 'Maria', 'caretakerId': 'c1'}));
      await tester.tap(find.text('Caretaker joined'));
      await tester.pumpAndSettle();
      final launch = extras.last as CaretakerNotificationLaunch;
      expect((launch.caretakerId, launch.reviewLeave), ('c1', false));
    });

    for (final (type, title) in [
      ('heatCheckDue', 'Heat check due'),
      ('pregnancyDecisionDue', 'Decide her pregnancy'),
    ]) {
      testWidgets('$title → Home on Awaiting Check (same as Web)', (tester) async {
        await pumpSheet(tester, _n(type, sowId: 's1', data: {'sowTag': 'BELLA'}));
        await tester.tap(find.text(title));
        await tester.pumpAndSettle();
        expect(extras.last, isA<AwaitingNotificationLaunch>());
      });
    }

    testWidgets('Farrowing Recorded → that sow', (tester) async {
      await pumpSheet(tester, _n('farrowingRecorded', sowId: 's3', data: {'caretakerName': 'Maria'}));
      await tester.tap(find.text('Farrowing recorded'));
      await tester.pumpAndSettle();
      expect(find.text('probe:/sow/:id'), findsOneWidget);
    });
  });

  group('Owner Tasks screen — task notification', () {
    Future<void> pumpTasks(WidgetTester tester, String taskId, {required _FakeTaskApi api}) async {
      final tasks = TaskController(taskApi: api, sowApi: _FakeSowApi());
      final router = GoRouter(
        initialLocation: '/tasks',
        initialExtra: TaskNotificationLaunch(taskId),
        routes: [
          GoRoute(
            path: '/tasks',
            builder: (_, state) => TasksScreen(
              initialOpenTaskId: (state.extra as TaskNotificationLaunch?)?.taskId,
              openedFromNotification: state.extra is TaskNotificationLaunch,
            ),
          ),
          GoRoute(
            path: '/caretaker',
            builder: (_, state) {
              final launch = state.extra as CaretakerNotificationLaunch;
              return Scaffold(body: Text('caretaker:${launch.caretakerId}:${launch.taskId}'));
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
                value: NotificationController(notificationApi: _FakeNotificationApi([]))),
            ChangeNotifierProvider<TaskController>.value(value: tasks),
            ChangeNotifierProvider<CaretakerController>.value(
                value: CaretakerController(caretakerApi: _FakeCaretakerApi())),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets("a caretaker's task opens that caretaker's details, focused on the task", (tester) async {
      await pumpTasks(tester, 'ct-9', api: _FakeTaskApi(caretakers: [_task('ct-9', assignedTo: 'c1', completed: true)]));
      expect(find.text('caretaker:c1:ct-9'), findsOneWidget);
      expect(find.text('This task is no longer available.'), findsNothing);
    });

    testWidgets('a task that exists nowhere shows the existing message', (tester) async {
      await pumpTasks(tester, 'gone', api: _FakeTaskApi());
      expect(find.text('This task is no longer available.'), findsOneWidget);
    });
  });

  group('Owner Health — health notification', () {
    late _FakeAssessmentApi assessmentApi;

    Future<void> pumpHealth(WidgetTester tester, Widget screen, {TaskController? tasks}) async {
      tester.view.physicalSize = const Size(900, 2400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final health = HealthAssessmentController(
        assessmentApi: assessmentApi = _FakeAssessmentApi([
          _assessment('a1', 'b1', 's1', 'AYUN', 'Older recommendation'),
          _assessment('a2', 'b1', 's1', 'AYUN', 'Latest recommendation'),
          HealthAssessment.fromJson({
            ..._assessmentJsonFor('a3', 'Third recommendation'),
            'actionTaken': '',
          }),
        ]),
        breedingApi: _FakeBreedingApi([_breeding('b1', 's1', 'AYUN'), _breeding('b2', 's2', 'BELLA')]),
        sowApi: _FakeSowApi([_sow('s1', 'AYUN'), _sow('s2', 'BELLA')]),
      );
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
            ChangeNotifierProvider<FarmController>.value(
                value: FarmController(farmApi: FarmApi(ApiClient(tokenProvider: _noToken)))),
            ChangeNotifierProvider<NotificationController>.value(
                value: NotificationController(notificationApi: _FakeNotificationApi([]))),
            ChangeNotifierProvider<HealthAssessmentController>.value(value: health),
            ChangeNotifierProvider<VaccinationController>.value(
                value: VaccinationController(api: VaccinationRecordApi(ApiClient(tokenProvider: _noToken)))),
            if (tasks != null) ChangeNotifierProvider<TaskController>.value(value: tasks),
          ],
          child: MaterialApp(home: screen),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('a Health check task: only her card, the green task banner, "Do health assessment" — no form yet',
        (tester) async {
      final task = Task.fromJson({
        'id': 'ha1',
        'title': 'Health check - AYUN',
        'category': 'health-monitoring',
        'action': 'health_assessment',
        'sowId': 's1',
        'dueDate': '2099-01-01',
        'dueTime': '08:00',
        'completed': false,
        'ownerId': 'owner-1',
        'assignedTo': 'c1',
        'createdAt': '2026-10-08T00:00:00.000Z',
      });
      final tasks = TaskController(taskApi: _FakeTaskApi(caretakers: [task]), sowApi: _FakeSowApi());
      await tasks.loadCaretakerManagement();
      await pumpHealth(tester, const SowConditionScreen(focusSowId: 's1', assessTaskId: 'ha1'), tasks: tasks);
      expect(find.byKey(const Key('taskBanner')), findsOneWidget);
      expect(find.text('Health check - AYUN'), findsOneWidget);
      expect(find.textContaining('Doing this health check completes the task.'), findsOneWidget);
      // "View all sows ›" sits inside the banner.
      expect(find.text('View all sows ›'), findsOneWidget);
      expect(find.text('BELLA'), findsNothing);
      // The form waits for "Do health assessment" (on her card).
      expect(find.byType(BottomSheet), findsNothing);
      expect(find.text('Do health assessment'), findsOneWidget);
      expect(find.text('Reassess'), findsNothing);
    });

    testWidgets('focuses the sow and opens the exact assessment (not just the latest)', (tester) async {
      await pumpHealth(tester, const SowConditionScreen(focusSowId: 's1', viewAssessmentId: 'a1'));
      expect(find.textContaining('Older recommendation'), findsOneWidget);
      expect(find.textContaining('Latest recommendation'), findsNothing);
      // Only the focused sow's card, with a way back to all sows.
      expect(find.text('BELLA'), findsNothing);
      expect(find.text('View all sows'), findsOneWidget);
    });

    testWidgets('View Assessment ends with the task it completed: assigned to, created', (tester) async {
      await pumpHealth(tester, const SowConditionScreen(focusSowId: 's1', viewAssessmentId: 'a1'));
      final strip = find.byKey(const Key('assessmentTaskContext'));
      Finder inStrip(String text) => find.descendant(of: strip, matching: find.textContaining(text));
      expect(inStrip('From task: Health Assessment - AYUN'), findsOneWidget);
      expect(inStrip('Assigned to Maria Santos · Created '), findsOneWidget);
      // Who did it and when is the assessment itself (the hero).
      expect(inStrip('Completed'), findsNothing);
      // Submitted by the caretaker (not the owner-1 farm owner).
      expect(find.text('Assessed by: Caretaker · Maria Santos'), findsOneWidget);
    });

    testWidgets('View Assessment, Normal with no Action Taken: just an "Add a note" link (not an error)', (tester) async {
      await pumpHealth(tester, const SowConditionScreen(focusSowId: 's1', viewAssessmentId: 'a3'));
      expect(find.textContaining('Third recommendation'), findsOneWidget);
      expect(find.byKey(const Key('addActionNote')), findsOneWidget);
      expect(find.textContaining('Not recorded yet', findRichText: true), findsNothing);
    });

    testWidgets('Owner new assessment: no Action Taken in the form — it submits without one', (tester) async {
      await pumpHealth(tester, const SowConditionScreen(focusSowId: 's1'));
      await tester.tap(find.text('Reassess').first);
      await tester.pumpAndSettle();
      Finder inSheet(Finder f) => find.descendant(of: find.byType(BottomSheet), matching: f);
      Future<void> tap(Finder f) async {
        await tester.ensureVisible(f);
        await tester.pump();
        await tester.tap(f);
        await tester.pump();
      }

      for (final key in const [
        'opt-appetite-normal',
        'opt-activityLevel-normal',
        'opt-movement-normal',
        'opt-bodyCondition-good',
        'opt-bodySigns-none',
        'opt-pregnancySigns-none',
        'opt-behavior-normal',
      ]) {
        await tap(find.byKey(Key(key)));
      }
      expect(inSheet(find.byKey(const Key('assessmentRiskPreview'))), findsOneWidget);

      expect(inSheet(find.byKey(const Key('assessmentActionTaken'))), findsNothing);
      expect(inSheet(find.textContaining('Action Taken')), findsNothing);

      await tap(inSheet(find.text('Submit Assessment')));
      await tester.pumpAndSettle();
      expect(assessmentApi.createdActions, [null]);
    });

    testWidgets('View Assessment of a normal assessment has no task strip', (tester) async {
      await pumpHealth(tester, const SowConditionScreen(focusSowId: 's1', viewAssessmentId: 'a2'));
      expect(find.textContaining('Latest recommendation'), findsOneWidget);
      expect(find.byKey(const Key('assessmentTaskContext')), findsNothing);
      // A recorded Action Taken shows with Edit, not "Not recorded yet".
      expect(find.text('Checked'), findsOneWidget);
      expect(find.textContaining('Not recorded yet', findRichText: true), findsNothing);
    });

    testWidgets('an assessment that is gone gets a message, the sow stays focused', (tester) async {
      await pumpHealth(tester, const SowConditionScreen(focusSowId: 's1', viewAssessmentId: 'undone'));
      expect(find.textContaining('This assessment is no longer available'), findsOneWidget);
      expect(find.text('View all sows'), findsOneWidget);
    });
  });

  group('Caretaker details — focused task', () {
    Future<void> pumpDetail(WidgetTester tester, String focusTaskId) async {
      tester.view.physicalSize = const Size(900, 3000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final caretakers = CaretakerController(caretakerApi: _FakeCaretakerApi());
      await caretakers.load();
      final sows = SowController(sowApi: _FakeSowApi(), breedingApi: _FakeBreedingApi());
      await sows.load();
      final tasks = TaskController(
        taskApi: _FakeTaskApi(caretakers: [_task('done-1', assignedTo: 'c1', completed: true)]),
        sowApi: _FakeSowApi(),
      );
      await tasks.loadCaretakerManagement();
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
            ChangeNotifierProvider<CaretakerController>.value(value: caretakers),
            ChangeNotifierProvider<SowController>.value(value: sows),
            ChangeNotifierProvider<TaskController>.value(value: tasks),
          ],
          child: MaterialApp(home: CaretakerDetailScreen(caretakerId: 'c1', focusTaskId: focusTaskId)),
        ),
      );
      await tester.pump();
      await tester.pump();
    }

    bool highlighted(WidgetTester tester) => tester
        .widgetList<AnimatedContainer>(find.byType(AnimatedContainer))
        .any((w) => (w.decoration as BoxDecoration?)?.border == Border.all(color: AppColors.emerald500, width: 2));

    testWidgets('highlights the completed task in Task History', (tester) async {
      await pumpDetail(tester, 'done-1');
      expect(highlighted(tester), isTrue);
      await tester.pumpAndSettle(const Duration(seconds: 3));
      expect(highlighted(tester), isFalse);
    });

    testWidgets('a task that is gone gets the usual message', (tester) async {
      await pumpDetail(tester, 'gone');
      await tester.pumpAndSettle();
      expect(find.text('This task is no longer available.'), findsOneWidget);
      expect(highlighted(tester), isFalse);
    });
  });
}

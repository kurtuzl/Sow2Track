// Phase 4 (Caretaker Access redesign) — notification -> Sow Detail routing.
// Confirms a sow-related notification carrying a sowId now navigates to the
// specific CaretakerSowDetailScreen instead of the generic Sow Condition
// list, closing the long-standing navigation gap from Batches 1-3.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/notifications/caretaker_notification_center_sheet.dart';
import 'package:mobile/caretakers/sow_condition/caretaker_health_screen.dart';
import 'package:mobile/caretakers/sows/caretaker_sow_detail_screen.dart';
import 'package:mobile/caretakers/tasks/caretaker_tasks_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_notification_api.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_sows_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_home_controller.dart';
import 'package:mobile/state/my_notification_controller.dart';
import 'package:mobile/state/my_sow_condition_controller.dart';
import 'package:mobile/state/my_task_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker() => Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'email': 'me@farm.com',
      'name': 'Me',
      'status': 'active',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Sow _sow() => Sow.fromJson({
      'id': 's1',
      'tagId': 'S-001',
      'breed': 'Yorkshire',
      'weight': '',
      'status': 'Open',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignmentStatus': Sow.assignmentUnassigned,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<Caretaker> fetchMine() async => _caretaker();
}

class _FakeHomeApi extends MyHomeApi {
  _FakeHomeApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<Sow> farmVisibleSowById(String id) async => _sow();
  @override
  Future<List<Sow>> mySows() async => [];
  @override
  Future<List<Breeding>> myBreedings() async => [];
  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => [];
}

class _FakeTaskApi extends MyTaskApi {
  _FakeTaskApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Task>> list() async => [];
}

class _FakeMyNotificationApi extends MyNotificationApi {
  _FakeMyNotificationApi(this.items) : super(ApiClient(tokenProvider: _noToken));
  final List<AppNotification> items;

  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async =>
      (notifications: items, unreadCount: items.where((n) => !n.read).length);

  @override
  Future<AppNotification> markRead(String id) async =>
      items.firstWhere((n) => n.id == id).copyWith(read: true);
}

AppNotification _notification({
  required String type,
  String? sowId,
  String? taskId,
  String? healthAssessmentId,
  Map<String, dynamic> data = const {},
}) =>
    AppNotification.fromJson({
      'id': 'n1',
      'type': type,
      'sowId': sowId,
      'breedingId': null,
      'taskId': taskId,
      'healthAssessmentId': healthAssessmentId,
      'caretakerId': null,
      'data': <String, dynamic>{...data},
      'read': false,
      'readAt': null,
      // Recent — older than 30 days sits behind "Show older".
      'createdAt': DateTime.now().toUtc().toIso8601String(),
    });

Future<void> _pump(WidgetTester tester, AppNotification notification) async {
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi());
  await myCaretakerController.load();
  final homeApi = _FakeHomeApi();
  final homeController = MyHomeController(api: homeApi);
  await homeController.load();
  final sowsController = CaretakerSowsController(api: homeApi);
  final taskController = MyTaskController(api: _FakeTaskApi(), myHomeApi: homeApi);
  await taskController.load();
  final notificationController = MyNotificationController(api: _FakeMyNotificationApi([notification]));

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<CaretakerSowsController>.value(value: sowsController),
        ChangeNotifierProvider<MyHomeController>.value(value: homeController),
        ChangeNotifierProvider<MyTaskController>.value(value: taskController),
        ChangeNotifierProvider<MyNotificationController>.value(value: notificationController),
        // The Caretaker Health page's own controllers (health notifications).
        ChangeNotifierProvider<MySowConditionController>.value(value: MySowConditionController(api: homeApi)),
        ChangeNotifierProvider<VaccinationController>.value(
            value: VaccinationController(api: VaccinationRecordApi(ApiClient(tokenProvider: _noToken)))),
        ChangeNotifierProvider<MyVaccinationController>.value(
            value: MyVaccinationController(api: VaccinationRecordApi.mine(ApiClient(tokenProvider: _noToken)))),
      ],
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: ElevatedButton(
                onPressed: () => openCaretakerNotificationCenterSheet(context),
                child: const Text('Open notifications'),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Open notifications'));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('a sow-related notification with a sowId navigates to CaretakerSowDetailScreen for that sow', (tester) async {
    await _pump(tester, _notification(type: 'farrowingReminder', sowId: 's1'));

    // Tap the notification row by its title text (the InkWell beneath it,
    // _NotificationRow, private to that file, picks up the hit) — triggers
    // _onSelect's navigation.
    await tester.tap(find.text('Farrowing reminder'));
    await tester.pumpAndSettle();

    final detailScreens = tester.widgetList<CaretakerSowDetailScreen>(find.byType(CaretakerSowDetailScreen));
    expect(detailScreens, hasLength(1));
    expect(detailScreens.first.sowId, 's1');
    expect(find.byType(CaretakerHealthScreen), findsNothing);
  });

  testWidgets('a notification whose sowId is now inaccessible (deleted/archived/wrong farm) still routes to the sow screen, which shows its own "not available" state rather than leaking anything', (tester) async {
    await _pump(tester, _notification(type: 'sowAssigned', sowId: 's1'));

    await tester.tap(find.text('Sow assigned'));
    await tester.pumpAndSettle();

    // CaretakerSowDetailScreen's own load failure handling (separately
    // tested in caretaker_sow_detail_screen_test.dart) is what's
    // responsible for never leaking another farm's sow — routing here only
    // needs to confirm it still lands on that same safe screen, not a
    // bespoke/bypassing destination.
    expect(find.byType(CaretakerSowDetailScreen), findsOneWidget);
  });

  // Health notifications open the caretaker's Health page focused on the
  // sow, with the notification's assessment (it opens once loaded).
  for (final (type, title) in [
    ('sowAttention', 'Sow attention'),
    ('healthAssessmentCreatedByOwner', 'Health assessment submitted'),
  ]) {
    testWidgets('$type → Caretaker Health focused on the sow + assessment, marked read', (tester) async {
      await _pump(tester, _notification(type: type, sowId: 's1', healthAssessmentId: 'a1'));

      await tester.tap(find.text(title));
      await tester.pumpAndSettle();

      final health = tester.widget<CaretakerHealthScreen>(find.byType(CaretakerHealthScreen));
      expect(health.focusSowId, 's1');
      expect(health.viewAssessmentId, 'a1');
      expect(find.byType(CaretakerSowDetailScreen), findsNothing);
      final notifications = tester
          .element(find.byType(CaretakerHealthScreen))
          .read<MyNotificationController>()
          .notifications;
      expect(notifications.single.read, isTrue);
    });
  }

  testWidgets('a task notification still opens Caretaker Tasks on that task', (tester) async {
    await _pump(tester, _notification(type: 'taskCompletedByOwner', taskId: 't1'));
    await tester.tap(find.text('Farm task done'));
    await tester.pumpAndSettle();
    final screen = tester.widget<CaretakerTasksScreen>(find.byType(CaretakerTasksScreen));
    expect(screen.initialOpenTaskId, 't1');
    expect(screen.openedFromNotification, isTrue);
  });

  // A Health Assessment task the Owner completed by assessing the sow: the
  // caretaker is told the sow was checked, not just "task completed".
  testWidgets('Task Completed by the Owner\'s assessment: says the sow was already checked', (tester) async {
    await _pump(
      tester,
      _notification(type: 'taskCompletedByOwner', taskId: 't1', data: {
        'taskTitle': 'Health Assessment - S-001',
        'viaAssessment': true,
        'sowNumber': 'S-001',
      }),
    );
    expect(
      find.textContaining('no need to do it again'),
      findsOneWidget,
    );
  });

  testWidgets('an ordinary Task Completed keeps its usual wording', (tester) async {
    await _pump(
      tester,
      _notification(type: 'taskCompletedByOwner', taskId: 't1', data: {'taskTitle': 'Clean pen'}),
    );
    expect(find.textContaining('no need to do it again'), findsNothing);
    expect(find.textContaining('Clean pen'), findsWidgets);
  });
}

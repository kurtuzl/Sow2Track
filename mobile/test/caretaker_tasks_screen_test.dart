// Issue 11D — Caretaker's own "New Task" button. Must only appear for an
// ACTIVE caretaker; a pending (or declined) caretaker must not see it at all.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/tasks/caretaker_tasks_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_notification_api.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_notification_controller.dart';
import 'package:mobile/state/my_task_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker(String status) => Caretaker.fromJson({
      'id': 'c-1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'status': status,
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': status == 'active' ? '2026-01-02T00:00:00.000Z' : null,
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi(this.status) : super(ApiClient(tokenProvider: _noToken));
  final String status;

  @override
  Future<Caretaker> fetchMine() async => _caretaker(status);
}

class _FakeMyTaskApi extends MyTaskApi {
  _FakeMyTaskApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<List<Task>> list() async => [];
}

class _FakeMyHomeApi extends MyHomeApi {
  _FakeMyHomeApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<List<Sow>> mySows() async => [];
}

class _FakeMyNotificationApi extends MyNotificationApi {
  _FakeMyNotificationApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async =>
      (notifications: <AppNotification>[], unreadCount: 0);
}

Future<void> _pump(WidgetTester tester, String caretakerStatus) async {
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi(caretakerStatus));
  await myCaretakerController.load();

  final myTaskController = MyTaskController(api: _FakeMyTaskApi(), myHomeApi: _FakeMyHomeApi());
  final myNotificationController = MyNotificationController(api: _FakeMyNotificationApi());

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<MyTaskController>.value(value: myTaskController),
        ChangeNotifierProvider<MyNotificationController>.value(value: myNotificationController),
      ],
      child: const MaterialApp(home: CaretakerTasksScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('pending caretaker does not see the New Task button', (tester) async {
    await _pump(tester, 'pending');
    expect(find.text('New Task'), findsNothing);
  });

  testWidgets('declined caretaker does not see the New Task button', (tester) async {
    await _pump(tester, 'declined');
    expect(find.text('New Task'), findsNothing);
  });

  testWidgets('active caretaker sees the New Task button', (tester) async {
    await _pump(tester, 'active');
    expect(find.text('New Task'), findsOneWidget);
  });
}

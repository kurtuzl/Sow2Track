// A Heat Check task opens Awaiting Check showing ONLY that sow's card, with
// the green task banner (same as a Health check task) and "← View all
// sows"; before her window it says from when she can be checked; once her
// task is gone (check recorded) the banner says "✓ Task done".

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/state/notification_controller.dart';
import 'package:mobile/state/farm_controller.dart';
import 'package:mobile/services/notification_api.dart';
import 'package:mobile/services/farm_api.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/pregnancy_check/heat_task_screen.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;
ApiClient _client() => ApiClient(tokenProvider: _noToken);

Breeding _pending(String id, {required int bredDaysAgo}) {
  final bred = addCheckDays(todayString(), -bredDaysAgo);
  return Breeding.fromJson({
    'id': id,
    'sowId': 'sow-$id',
    'sowNumber': 'SOW-$id',
    'breed': 'Landrace',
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
}

class _BreedingApi extends BreedingApi {
  _BreedingApi(this.items) : super(_client());
  final List<Breeding> items;
  @override
  Future<List<Breeding>> list() async => items;
}

class _SowApi extends SowApi {
  _SowApi() : super(_client());
  @override
  Future<List<Sow>> list() async => const [];
}

class _BoarApi extends BoarApi {
  _BoarApi() : super(_client());
  @override
  Future<List<Boar>> list() async => const [];
}

class _CheckApi extends PregnancyCheckApi {
  _CheckApi(this.open) : super(_client());
  List<OpenHeatTask> open;
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: <PregnancyCheck>[], openTasks: open);
}

Task _task(String sowId, {int dueInDays = 3}) => Task.fromJson({
      'id': 't1',
      'title': 'Heat check - SOW-a',
      'category': 'breeding',
      'action': 'heat_check',
      'sowId': sowId,
      'dueDate': addCheckDays(todayString(), dueInDays),
      'dueTime': '06:00',
      'completed': false,
      'ownerId': 'owner-1',
    });

Future<_CheckApi> _pump(WidgetTester tester, {required List<OpenHeatTask> open, int dueInDays = 3}) async {
  tester.view.physicalSize = const Size(393 * 3, 2400 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final breedingApi = _BreedingApi([_pending('a', bredDaysAgo: 5), _pending('b', bredDaysAgo: 20)]);
  final checksApi = _CheckApi(open);
  final checks = PregnancyCheckController(api: checksApi);
  await tester.pumpWidget(MultiProvider(
    providers: [
      ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
      ChangeNotifierProvider(create: (_) => BreedingController(sowApi: _SowApi(), breedingApi: breedingApi)),
      ChangeNotifierProvider(create: (_) => BoarController(boarApi: _BoarApi(), breedingApi: breedingApi)),
      ChangeNotifierProvider<PregnancyCheckController>.value(value: checks),
      // The app bar (logo, bell, ←) reads the farm and the notifications.
      ChangeNotifierProvider<FarmController>.value(
          value: FarmController(farmApi: FarmApi(ApiClient(tokenProvider: _noToken)))),
      ChangeNotifierProvider<NotificationController>.value(
          value: NotificationController(notificationApi: NotificationApi(ApiClient(tokenProvider: _noToken)))),
    ],
    child: MaterialApp.router(
      routerConfig: GoRouter(
        initialLocation: '/heat',
        routes: [
          GoRoute(
            path: '/',
            builder: (_, state) {
              final extra = state.extra;
              return Text('home:${extra is AwaitingNotificationLaunch ? extra.highlightSowId : ''}');
            },
          ),
          GoRoute(path: '/heat', builder: (_, _) => HeatTaskScreen.forTask(task: _task('sow-a', dueInDays: dueInDays), caretaker: false)),
        ],
      ),
    ),
  ));
  await tester.pumpAndSettle();
  return checksApi;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('only her card, the task banner, from-when line; View all sows opens Awaiting Check with her outlined', (tester) async {
    await _pump(tester, open: [
      OpenHeatTask(taskId: 't1', sowId: 'sow-a', dueDate: addCheckDays(todayString(), 3)),
    ]);
    expect(find.byKey(const Key('taskBanner')), findsOneWidget);
    // "From your task", the task, and what completes it.
    expect(find.text('Heat check - SOW-a'), findsOneWidget);
    expect(find.textContaining('Recording a heat check completes this task.'), findsOneWidget);
    // Day 5: her window opens on Day 18.
    expect(find.byKey(const Key('taskBannerExtra')), findsOneWidget);
    expect(find.text('SOW-a'), findsOneWidget);
    expect(find.text('SOW-b'), findsNothing);

    // Awaiting Check itself (Home), her card outlined.
    await tester.tap(find.byKey(const Key('heatTaskViewAll')));
    await tester.pumpAndSettle();
    expect(find.text('home:sow-a'), findsOneWidget);
  });

  testWidgets('a 2nd heat check task before her 1st window: says her 1st check comes first', (tester) async {
    // Day 5 now; the task is due in her 2nd window (Day 40).
    await _pump(tester, open: [
      OpenHeatTask(taskId: 't1', sowId: 'sow-a', dueDate: addCheckDays(todayString(), 35)),
    ], dueInDays: 35);
    final extra = tester.widget<Text>(find.byKey(const Key('taskBannerExtra'))).data!;
    expect(extra, startsWith('Her 1st heat check comes first'));
  });

  testWidgets('her task is gone (check recorded): "✓ Task done"', (tester) async {
    await _pump(tester, open: const []);
    expect(find.byKey(const Key('taskBannerDone')), findsOneWidget);
    expect(find.text('✓ Task done'), findsOneWidget);
  });
}

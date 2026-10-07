// Caretaker Home personalized dashboard (Sow Assignment responsibility
// flow): Sows in Gestation + Upcoming Farrowing come only from the
// caretaker's own assigned sows (`/api/*/mine`); Tasks Due comes from their
// own tasks and keeps working with no assigned sow at all.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/home/caretaker_home_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/route_observer.dart';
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
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_sows_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_home_controller.dart';
import 'package:mobile/state/my_notification_controller.dart';
import 'package:mobile/state/my_task_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

String _inDays(int n) => dateString(parseDate(todayString())!.add(Duration(days: n)));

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

Sow _sow(String id, String tagId) => Sow.fromJson({
      'id': id,
      'tagId': tagId,
      'breed': 'Yorkshire',
      'weight': '150kg',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignedTo': 'c1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Breeding _breeding(String id, String sowId, String tag, {required int farrowsInDays}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': sowId,
      'sowNumber': tag,
      'breed': 'Yorkshire',
      'breedingDate': _inDays(farrowsInDays - 114),
      'gestationDays': 114,
      'expectedFarrowingDate': _inDays(farrowsInDays),
      'boarId': 'boar-1',
      'pregnancyStatus': 'confirmed',
      'completed': false,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
    });

Task _task(String id, String title, {required String dueDate, String? sowId, bool completed = false}) =>
    Task.fromJson({
      'id': id,
      'title': title,
      'description': '',
      'category': 'general',
      'sowId': sowId,
      'dueDate': dueDate,
      'dueTime': '',
      'completed': completed,
      'completedAt': completed ? '2026-06-01' : null,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignedTo': 'c1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<Caretaker> fetchMine() async => _caretaker();
}

class _FakeMyNotificationApi extends MyNotificationApi {
  _FakeMyNotificationApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async =>
      (notifications: <AppNotification>[], unreadCount: 0);
}

class _FakeMyTaskApi extends MyTaskApi {
  _FakeMyTaskApi(this.tasks) : super(ApiClient(tokenProvider: _noToken));
  final List<Task> tasks;

  @override
  Future<List<Task>> list() async => tasks;
}

/// Plays the backend: only ever returns this caretaker's ASSIGNED sows and
/// their breedings, exactly like `/api/sows/mine` + `/api/breedings/mine`.
class _FakeMyHomeApi extends MyHomeApi {
  _FakeMyHomeApi({this.sows = const [], this.breedings = const []})
      : super(ApiClient(tokenProvider: _noToken));

  final List<Sow> sows;
  final List<Breeding> breedings;

  @override
  Future<List<Sow>> mySows() async => sows;

  @override
  Future<List<Breeding>> myBreedings() async => breedings;

  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => [];
}

Future<void> _pump(
  WidgetTester tester, {
  List<Sow> sows = const [],
  List<Breeding> breedings = const [],
  List<Task> tasks = const [],
}) async {
  // Tall surface so the whole (lazily built) ListView is on screen.
  tester.view.physicalSize = const Size(1200, 9000);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);

  final api = _FakeMyHomeApi(sows: sows, breedings: breedings);
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi());
  await myCaretakerController.load();

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<CaretakerSowsController>.value(value: CaretakerSowsController(api: api)),
        ChangeNotifierProvider<MyHomeController>.value(value: MyHomeController(api: api)),
        ChangeNotifierProvider<MyNotificationController>.value(
            value: MyNotificationController(api: _FakeMyNotificationApi())),
        ChangeNotifierProvider<MyTaskController>.value(
            value: MyTaskController(api: _FakeMyTaskApi(tasks), myHomeApi: api)),
      ],
      child: MaterialApp(
        navigatorObservers: [caretakerRouteObserver],
        home: const CaretakerHomeScreen(),
      ),
    ),
  );
  // The Home clock ticks every second, so pumpAndSettle would never settle —
  // pump a few frames to let the post-frame loads resolve instead.
  for (var i = 0; i < 5; i++) {
    await tester.pump(const Duration(milliseconds: 50));
  }
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('no assigned sows: clean empty state, Tasks Due still works', (tester) async {
    await _pump(tester, tasks: [
      _task('t1', 'Clean pen A', dueDate: todayString()),
    ]);

    expect(find.text('Sows in Gestation'), findsOneWidget);
    expect(find.text('No Sows Assigned Yet'), findsOneWidget);
    // Upcoming Farrowing has nothing to show without assigned sows.
    expect(find.text('Upcoming Farrowing'), findsNothing);
    // The rest of the dashboard is still there.
    expect(find.text('Tasks Due'), findsOneWidget);
    expect(find.text('Clean pen A'), findsOneWidget);
    expect(find.text('View all tasks (1)'), findsOneWidget);
  });

  testWidgets('shows only the caretaker\'s assigned sows and their upcoming farrowings', (tester) async {
    await _pump(
      tester,
      sows: [_sow('s1', 'S-001'), _sow('s2', 'S-002')],
      breedings: [
        _breeding('b1', 's1', 'S-001', farrowsInDays: 3),
        _breeding('b2', 's2', 'S-002', farrowsInDays: 40),
      ],
    );

    expect(find.text('No Sows Assigned Yet'), findsNothing);
    // Both assigned gestations get a card (tag shown on each card).
    expect(find.text('Upcoming Farrowing'), findsOneWidget);
    // S-001 is due in 3 days → listed in Upcoming Farrowing as well.
    expect(find.text('S-001'), findsNWidgets(2));
    expect(find.text('In 3 days'), findsOneWidget);
    // S-002 is 40 days out → only its gestation card, not Upcoming.
    expect(find.text('S-002'), findsOneWidget);
    // A sow assigned to someone else never comes back from /mine at all.
    expect(find.text('S-999'), findsNothing);
  });

  testWidgets('overdue farrowing is flagged in Upcoming Farrowing', (tester) async {
    await _pump(
      tester,
      sows: [_sow('s1', 'S-001')],
      breedings: [_breeding('b1', 's1', 'S-001', farrowsInDays: -2)],
    );

    expect(find.text('2d overdue'), findsOneWidget);
  });

  testWidgets('no upcoming farrowing within 7 days shows the quiet message', (tester) async {
    await _pump(
      tester,
      sows: [_sow('s1', 'S-001')],
      breedings: [_breeding('b1', 's1', 'S-001', farrowsInDays: 30)],
    );

    expect(find.text('No assigned sow is due to farrow in the next 7 days.'), findsOneWidget);
  });

  testWidgets('Tasks Due lists overdue/near tasks only, never completed ones', (tester) async {
    await _pump(tester, tasks: [
      _task('t1', 'Overdue chore', dueDate: _inDays(-1)),
      _task('t2', 'Soon chore', dueDate: _inDays(2)),
      _task('t3', 'Far chore', dueDate: _inDays(30)),
      _task('t4', 'Done chore', dueDate: todayString(), completed: true),
    ]);

    expect(find.text('Overdue chore'), findsOneWidget);
    expect(find.text('Soon chore'), findsOneWidget);
    expect(find.text('Far chore'), findsNothing);
    expect(find.text('Done chore'), findsNothing);
    // "View all" counts every active task, including the far one.
    expect(find.text('View all tasks (3)'), findsOneWidget);
  });

  testWidgets('no tasks due shows the caught-up message', (tester) async {
    await _pump(tester);
    expect(find.text('No tasks due — you\'re all caught up.'), findsOneWidget);
  });
}

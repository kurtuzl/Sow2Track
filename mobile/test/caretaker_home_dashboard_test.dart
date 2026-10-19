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

  // Caretaker Home shows the stat cards and Sows in Gestation only — Today's
  // Summary, Upcoming Farrowing and Tasks Due were removed (tasks live on
  // the Tasks screen).

  testWidgets('no assigned sows: clean empty state, no summary / upcoming / tasks sections', (tester) async {
    await _pump(tester, tasks: [
      _task('t1', 'Clean pen A', dueDate: todayString()),
    ]);

    expect(find.byKey(const Key('caretakerViewTabs')), findsOneWidget);
    expect(find.text('No sows in gestation'), findsOneWidget);
    expect(find.text("Today's Summary"), findsNothing);
    expect(find.text('Upcoming Farrowing'), findsNothing);
    expect(find.text('Tasks Due'), findsNothing);
    expect(find.text('Clean pen A'), findsNothing);
  });

  testWidgets("shows only the caretaker's assigned sows, without the removed sections", (tester) async {
    await _pump(
      tester,
      sows: [_sow('s1', 'S-001'), _sow('s2', 'S-002')],
      breedings: [
        _breeding('b1', 's1', 'S-001', farrowsInDays: 3),
        _breeding('b2', 's2', 'S-002', farrowsInDays: 40),
      ],
      tasks: [_task('t1', 'Overdue chore', dueDate: _inDays(-1))],
    );

    expect(find.text('No sows in gestation'), findsNothing);
    // One gestation card per assigned sow — no second listing elsewhere.
    expect(find.text('S-001'), findsOneWidget);
    expect(find.text('S-002'), findsOneWidget);
    // A sow assigned to someone else never comes back from /mine at all.
    expect(find.text('S-999'), findsNothing);
    expect(find.text("Today's Summary"), findsNothing);
    expect(find.text('Upcoming Farrowing'), findsNothing);
    expect(find.text('Tasks Due'), findsNothing);
    expect(find.text('Overdue chore'), findsNothing);
  });
}

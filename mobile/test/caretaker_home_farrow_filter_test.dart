// Caretaker Home → Sows in Gestation: Who farrows chips — All / I farrow /
// Owner / Other caretakers (always shown, even at 0).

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
  tester.view.physicalSize = const Size(1170, 2532);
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

Breeding _handed(String id, String sowId, String tag, int farrowsInDays, String? handler) => Breeding.fromJson({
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
      'farrowingCaretakerId': handler,
    });

// The Home clock never settles — pump a few frames instead.
Future<void> _frames(WidgetTester tester) async {
  for (var i = 0; i < 6; i++) {
    await tester.pump(const Duration(milliseconds: 60));
  }
}

/// The chips scroll sideways: bring this one into view, then tap it.
Future<void> _pick(WidgetTester tester, String key) async {
  await tester.ensureVisible(find.byKey(Key(key)));
  await _frames(tester);
  await tester.tap(find.byKey(Key(key)));
  await _frames(tester);
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('Chips scroll sideways: › to the end, ‹ back to the start', (tester) async {
    await _pump(tester,
        sows: [_sow('s1', 'AYUNS')],
        breedings: [_handed('b1', 's1', 'AYUNS', 10, null)]);
    // The test font is wide, so the later chips start off to the right.
    expect(find.byKey(const Key('whoFarrowsMore')), findsOneWidget);
    expect(find.byKey(const Key('whoFarrowsBack')), findsNothing);
    for (var i = 0; i < 6 && find.byKey(const Key('whoFarrowsMore')).evaluate().isNotEmpty; i++) {
      await tester.tap(find.byKey(const Key('whoFarrowsMore')));
      await _frames(tester);
    }
    expect(find.byKey(const Key('whoFarrowsMore')), findsNothing);
    final row = tester.getRect(find.byKey(const Key('whoFarrowsScroll')));
    expect(tester.getRect(find.byKey(const Key('caretakerFarrowFilter-others'))).right,
        lessThanOrEqualTo(row.right + 0.5));
    // At the end: the ‹ button takes you back.
    expect(find.byKey(const Key('whoFarrowsBack')), findsOneWidget);
    for (var i = 0; i < 6 && find.byKey(const Key('whoFarrowsBack')).evaluate().isNotEmpty; i++) {
      await tester.tap(find.byKey(const Key('whoFarrowsBack')));
      await _frames(tester);
    }
    expect(find.byKey(const Key('whoFarrowsBack')), findsNothing);
    expect(find.byKey(const Key('whoFarrowsMore')), findsOneWidget);
    expect(tester.getRect(find.byKey(const Key('caretakerFarrowFilter-all'))).left,
        greaterThanOrEqualTo(row.left - 0.5));
  });

  testWidgets('All / I farrow / Owner / Other caretakers (shown at 0 too)', (tester) async {
    await _pump(tester,
        sows: [_sow('s1', 'AYUNS'), _sow('s2', 'AUG 31'), _sow('s3', 'AYUN')],
        breedings: [
          _handed('b1', 's1', 'AYUNS', 10, null),
          _handed('b2', 's2', 'AUG 31', 71, 'c1'),
          _handed('b3', 's3', 'AYUN', 108, null),
        ]);
    expect(find.text('All (3)'), findsOneWidget);
    expect(find.text('I farrow (1)'), findsOneWidget);
    expect(find.text('Owner (2)'), findsOneWidget);
    expect(find.text('Other caretakers (0)'), findsOneWidget);
    await _pick(tester, 'caretakerFarrowFilter-mine');
    expect(find.text('AUG 31'), findsOneWidget);
    expect(find.text('AYUNS'), findsNothing);
    await _pick(tester, 'caretakerFarrowFilter-owner');
    expect(find.text('AUG 31'), findsNothing);
    expect(find.text('AYUNS'), findsOneWidget);
  });

  testWidgets('Other caretakers: the sows another caretaker farrows', (tester) async {
    await _pump(tester,
        sows: [_sow('s1', 'AYUNS'), _sow('s2', 'AUG 31'), _sow('s3', 'AYUN')],
        breedings: [
          _handed('b1', 's1', 'AYUNS', 10, null),
          _handed('b2', 's2', 'AUG 31', 71, 'c1'),
          _handed('b3', 's3', 'AYUN', 108, 'c2'),
        ]);
    expect(find.text('I farrow (1)'), findsOneWidget);
    expect(find.text('Owner (1)'), findsOneWidget);
    expect(find.text('Other caretakers (1)'), findsOneWidget);
    await _pick(tester, 'caretakerFarrowFilter-others');
    expect(find.text('AYUN'), findsOneWidget);
    expect(find.text('AYUNS'), findsNothing);
    expect(find.text('AUG 31'), findsNothing);
  });
}

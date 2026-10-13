// Sows to Farrow (caretaker): only the sows the Owner chose them to record,
// soonest first, each with a working Farrowed. Nothing else clutters it.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/farrowing/caretaker_farrowing_screen.dart';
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
        home: const CaretakerFarrowingScreen(),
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

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('only the sows the Owner chose them for, soonest first, with Farrowed', (tester) async {
    await _pump(tester,
        sows: [_sow('s1', 'AYUNS'), _sow('s2', 'AUG 31'), _sow('s3', 'AYUN')],
        breedings: [
          _handed('b3', 's3', 'AYUN', 108, null),
          _handed('b2', 's2', 'AUG 31', 71, 'c1'),
          _handed('b1', 's1', 'AYUNS', 10, 'c1'),
        ]);
    expect(find.text('Sows to Farrow'), findsWidgets);
    expect(find.byKey(const Key('caretakerFarrowingRow-b1')), findsOneWidget);
    expect(find.byKey(const Key('caretakerFarrowingRow-b2')), findsOneWidget);
    expect(find.byKey(const Key('caretakerFarrowingRow-b3')), findsNothing); // the Owner records it
    final ayuns = tester.getTopLeft(find.byKey(const Key('caretakerFarrowingRow-b1'))).dy;
    final aug31 = tester.getTopLeft(find.byKey(const Key('caretakerFarrowingRow-b2'))).dy;
    expect(ayuns < aug31, isTrue);
    expect(find.byKey(const Key('caretakerFarrowed')), findsNWidgets(2));
    expect(find.byKey(const Key('caretakerFarrowedLocked')), findsNothing);
  });

  testWidgets('none chosen yet: a friendly empty state', (tester) async {
    await _pump(tester, sows: [_sow('s3', 'AYUN')], breedings: [_handed('b3', 's3', 'AYUN', 108, null)]);
    expect(find.text('No sows to farrow yet'), findsOneWidget);
    expect(find.byKey(const Key('caretakerFarrowingRow-b3')), findsNothing);
  });

  testWidgets('a chosen sow shows the working Farrowed button (no empty gap)', (tester) async {
    await _pump(tester, sows: [_sow('s2', 'AUG 31')], breedings: [_handed('b2', 's2', 'AUG 31', 71, 'c1')]);
    expect(find.byKey(const Key('caretakerFarrowed')), findsOneWidget);
  });
}

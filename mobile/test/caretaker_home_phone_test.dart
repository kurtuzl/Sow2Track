// Caretaker Home at phone size with Kurtaker's real mix (4 in gestation,
// 1 waiting for the heat check): both tabs, all four cards, nothing broken.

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
  Size size = const Size(390, 844),
}) async {
  tester.view.physicalSize = size * 3;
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

  testWidgets('phone size: 4 in gestation + 1 waiting — both tabs, every card, no errors', (tester) async {
    final errors = <FlutterErrorDetails>[];
    final old = FlutterError.onError;
    FlutterError.onError = (d) => errors.add(d);
    final pending = Breeding.fromJson({
      'id': 'p1', 'sowId': 's5', 'sowNumber': 'SEP 21', 'breed': 'Landrace',
      'breedingDate': _inDays(-22), 'gestationDays': 114, 'expectedFarrowingDate': _inDays(92),
      'boarId': 'boar-1', 'pregnancyStatus': 'pending', 'completed': false, 'ownerId': 'owner-1', 'farmId': 'farm-1',
    });
    await _pump(tester,
      sows: [_sow('s1', 'AYUN'), _sow('s2', 'AYUNS'), _sow('s3', '115 ngani'), _sow('s4', 'Archive Test'), _sow('s5', 'SEP 21')],
      breedings: [
        _breeding('b1', 's1', 'AYUN', farrowsInDays: 108),
        _breeding('b2', 's2', 'AYUNS', farrowsInDays: 100),
        _breeding('b3', 's3', '115 ngani', farrowsInDays: 60),
        _breeding('b4', 's4', 'Archive Test', farrowsInDays: 30),
        pending,
      ]);
    await tester.tap(find.byKey(const Key('homeTabGestation')));
    for (var i = 0; i < 5; i++) { await tester.pump(const Duration(milliseconds: 50)); }
    for (final t in ['AYUN', 'AYUNS', '115 ngani', 'Archive Test']) { await tester.scrollUntilVisible(find.text(t), 300, scrollable: find.byType(Scrollable).first); }
    FlutterError.onError = old;
    expect(errors, isEmpty);
    expect(find.byKey(const Key('homeTabAwaiting')), findsOneWidget);
  });

  for (final size in [const Size(360, 640), const Size(393, 852)]) {
    testWidgets('${size.width.toInt()} dp: same card as the Owner — one big number, "Farrows her" row, no errors',
        (tester) async {
      final errors = <FlutterErrorDetails>[];
      final old = FlutterError.onError;
      FlutterError.onError = (d) => errors.add(d);
      await _pump(tester,
          size: size,
          sows: [_sow('s1', 'SEP 21 - ASSIGN TO KURTAKER LONG NAME'), _sow('s2', 'AYUNS')],
          breedings: [
            _breeding('b1', 's1', 'SEP 21 - ASSIGN TO KURTAKER LONG NAME', farrowsInDays: 78),
            _breeding('b2', 's2', 'AYUNS', farrowsInDays: 5),
          ]);
      for (final t in ['SEP 21 - ASSIGN TO KURTAKER LONG NAME', 'AYUNS']) {
        await tester.scrollUntilVisible(find.text(t), 300, scrollable: find.byType(Scrollable).first);
      }
      FlutterError.onError = old;
      expect(errors, isEmpty);
      expect(find.byKey(const Key('gestationCardMain')), findsWidgets);
      expect(find.text('The farm owner'), findsWidgets);
      expect(find.text('You farrow this sow'), findsNothing);
    });
  }

  testWidgets('tapping Overdue shows just those sows and scrolls the list into view', (tester) async {
    await _pump(tester,
        size: const Size(360, 640),
        sows: [_sow('s1', 'LATE'), _sow('s2', 'OK1'), _sow('s3', 'OK2')],
        breedings: [
          _breeding('b1', 's1', 'LATE', farrowsInDays: -3),
          _breeding('b2', 's2', 'OK1', farrowsInDays: 40),
          _breeding('b3', 's3', 'OK2', farrowsInDays: 60),
        ]);
    final scrollable = tester.state<ScrollableState>(find.byType(Scrollable).first);
    expect(scrollable.position.pixels, 0);
    await tester.tap(find.byKey(const Key('caretakerStat-overdue')));
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(scrollable.position.pixels, greaterThan(0));
    expect(find.text('LATE'), findsOneWidget);
    expect(find.text('OK1'), findsNothing);
    await tester.tap(find.byKey(const Key('dueFilterClear')));
    for (var i = 0; i < 3; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    await tester.scrollUntilVisible(find.text('OK1'), 300, scrollable: find.byType(Scrollable).first);
    expect(find.text('OK1'), findsOneWidget);
  });

  testWidgets('the menu, used on Home, closes — coming back to Home never shows it open', (tester) async {
    await _pump(tester, sows: [_sow('s1', 'AYUN')], breedings: [_breeding('b1', 's1', 'AYUN', farrowsInDays: 60)]);
    final scaffold = tester.firstState<ScaffoldState>(find.byType(Scaffold));
    scaffold.openDrawer();
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(scaffold.isDrawerOpen, isTrue);
    await tester.tap(find.text('Tasks').last);
    for (var i = 0; i < 8; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    // Home (under Tasks) has no menu left open.
    expect(scaffold.isDrawerOpen, isFalse);
  });
}

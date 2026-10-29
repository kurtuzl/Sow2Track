// Caretaker Sow Management — replaces the earlier "All Sows / My Assigned
// Sows" tabbed screen with a single responsibility-focused list: only sows
// currently assigned to the signed-in Caretaker, via GET /api/sows/mine
// (MyHomeController) — never the farm-wide farm-visible list.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sows/caretaker_sow_detail_screen.dart';
import 'package:mobile/caretakers/sows/caretaker_sow_management_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/route_observer.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_notification_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_sows_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_home_controller.dart';
import 'package:mobile/state/my_notification_controller.dart';
import 'package:mobile/state/my_task_controller.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/models/task.dart';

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

Sow _sow({required String id, required String tagId, String status = 'In Gestation'}) => Sow.fromJson({
      'id': id,
      'tagId': tagId,
      'breed': 'Yorkshire',
      'weight': '150kg',
      'status': status,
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
  _FakeMyTaskApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Task>> list() async => [];
}

class _FakeSowManagementApi extends MyHomeApi {
  _FakeSowManagementApi({this.mine = const [], this.breedings = const []})
      : super(ApiClient(tokenProvider: _noToken));

  List<Sow> mine;
  List<Breeding> breedings;
  int mySowsCallCount = 0;

  @override
  Future<List<Sow>> mySows() async {
    mySowsCallCount++;
    return mine;
  }

  @override
  Future<List<Breeding>> myBreedings() async => breedings;

  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => [];

  @override
  Future<Sow> farmVisibleSowById(String id) async =>
      mine.firstWhere((s) => s.id == id, orElse: () => _sow(id: id, tagId: id));
}

Future<_FakeSowManagementApi> _pump(
  WidgetTester tester, {
  List<Sow> mine = const [],
  List<Breeding> breedings = const [],
}) async {
  // A phone-sized screen (≈392×873): the stat cards are a 2×2 grid, so the
  // sow list starts below the default 800×600 test surface.
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 2.75;
  addTearDown(tester.view.reset);
  final api = _FakeSowManagementApi(mine: mine, breedings: breedings);
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi());
  await myCaretakerController.load();
  final homeController = MyHomeController(api: api);
  final sowsController = CaretakerSowsController(api: api);
  final notificationController = MyNotificationController(api: _FakeMyNotificationApi());
  final taskController = MyTaskController(api: _FakeMyTaskApi(), myHomeApi: api);

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<CaretakerSowsController>.value(value: sowsController),
        ChangeNotifierProvider<MyHomeController>.value(value: homeController),
        ChangeNotifierProvider<MyNotificationController>.value(value: notificationController),
        ChangeNotifierProvider<MyTaskController>.value(value: taskController),
      ],
      child: MaterialApp(
        navigatorObservers: [caretakerRouteObserver],
        home: const CaretakerSowManagementScreen(),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('shows the Owner-style header and only sows assigned to the current caretaker', (tester) async {
    await _pump(tester, mine: [_sow(id: 's1', tagId: 'S-001')]);

    expect(find.text('Farm Sows'), findsOneWidget);
    expect(find.text('1 sow'), findsOneWidget);
    expect(find.text('S-001'), findsOneWidget);
  });

  testWidgets('never shows an All Sows tab, a Not Assigned section, or another caretaker\'s sow', (tester) async {
    await _pump(tester, mine: [_sow(id: 's1', tagId: 'S-001')]);

    expect(find.text('All Sows'), findsNothing);
    expect(find.text('My Assigned Sows'), findsNothing);
    expect(find.text('Not Assigned Sows'), findsNothing);
    expect(find.text('Not Assigned'), findsNothing);
  });

  testWidgets('a sow nursing her litter is under Lactating (not Open), with her lactation day', (tester) async {
    final farrowed = vaxAddDays(todayString(), -20);
    await _pump(
      tester,
      mine: [
        _sow(id: 's1', tagId: 'NURSING', status: 'Open'), // saved status after farrowing
        _sow(id: 's2', tagId: 'OPEN-SOW', status: 'Open'),
      ],
      breedings: [
        Breeding.fromJson({
          'id': 'b1',
          'sowId': 's1',
          'sowNumber': 'NURSING',
          'breed': 'Yorkshire',
          'breedingDate': vaxAddDays(farrowed, -114),
          'gestationDays': 114,
          'expectedFarrowingDate': farrowed,
          'farrowingDate': farrowed,
          'boarId': 'boar-1',
          'pregnancyStatus': 'confirmed',
          'completed': true,
          'ownerId': 'owner-1',
          'farmId': 'farm-1',
        }),
      ],
    );

    expect(find.byKey(const Key('sowStatLactating')), findsOneWidget);
    await tester.tap(find.text('After Farrowing').last);
    await tester.pumpAndSettle();
    expect(find.text('NURSING'), findsOneWidget);
    expect(find.text('OPEN-SOW'), findsNothing);
    expect(find.byKey(const Key('sowStage-lactating')), findsOneWidget);
  });

  testWidgets('shows gestation day and expected farrowing date for an assigned sow with an active breeding', (tester) async {
    await _pump(
      tester,
      mine: [_sow(id: 's1', tagId: 'S-001', status: 'In Gestation')],
      breedings: [
        Breeding.fromJson({
          'id': 'b1',
          'sowId': 's1',
          'sowNumber': 'S-001',
          'breed': 'Yorkshire',
          'breedingDate': '2026-01-01',
          'gestationDays': 114,
          'expectedFarrowingDate': '2026-04-25',
          'boarId': 'boar-1',
          'pregnancyStatus': 'confirmed',
          'completed': false,
          'ownerId': 'owner-1',
          'farmId': 'farm-1',
        }),
      ],
    );

    // Same card as the Owner's: day + bar + her due date (here already
    // past), her litters under her name, history as one small grey line.
    expect(find.byKey(const Key('sowCardGestation')), findsOneWidget);
    expect(find.textContaining('of 114'), findsOneWidget);
    // Her due date (here already past) in the big line: "N days late".
    expect(find.textContaining(RegExp(r'\d+ days late — not farrowed yet'), findRichText: true), findsOneWidget);
    expect(find.text('Due Apr 25'), findsOneWidget);
    expect(find.textContaining('No farrowings recorded'), findsOneWidget);
    expect(find.byKey(const Key('sowCardHistory')), findsOneWidget);
    expect(find.textContaining('Total Farrowings', findRichText: true), findsNothing);
  });

  testWidgets('a failed (unsuccessful) breeding is not a pregnancy: Ready for breeding, no farrowing date', (tester) async {
    await _pump(
      tester,
      mine: [_sow(id: 's1', tagId: 'AYUN', status: 'Open')],
      breedings: [
        Breeding.fromJson({
          'id': 'b1',
          'sowId': 's1',
          'sowNumber': 'AYUN',
          'breed': 'Landrace',
          'breedingDate': vaxAddDays(todayString(), -7),
          'gestationDays': 114,
          'expectedFarrowingDate': vaxAddDays(todayString(), 107),
          'boarId': 'boar-1',
          'pregnancyStatus': 'unsuccessful',
          'completed': false,
          'ownerId': 'owner-1',
          'farmId': 'farm-1',
        }),
      ],
    );
    await tester.ensureVisible(find.byKey(const Key('caretakerSowTabOpen')));
    await tester.tap(find.byKey(const Key('caretakerSowTabOpen')));
    await tester.pumpAndSettle();
    expect(find.text('AYUN'), findsOneWidget);
    expect(find.byKey(const Key('sowCardReady')), findsOneWidget);
    expect(find.textContaining('Expected Farrowing', findRichText: true), findsNothing);
  });

  testWidgets('waiting for her check: "Bred … · Waiting for pregnancy check", no farrowing date yet', (tester) async {
    final bred = vaxAddDays(todayString(), -10);
    await _pump(
      tester,
      mine: [_sow(id: 's1', tagId: 'WAITING', status: 'Open')],
      breedings: [
        Breeding.fromJson({
          'id': 'b1',
          'sowId': 's1',
          'sowNumber': 'WAITING',
          'breed': 'Landrace',
          'breedingDate': bred,
          'gestationDays': 114,
          'expectedFarrowingDate': vaxAddDays(bred, 114),
          'boarId': 'boar-1',
          'pregnancyStatus': 'pending',
          'completed': false,
          'ownerId': 'owner-1',
          'farmId': 'farm-1',
        }),
      ],
    );
    await tester.ensureVisible(find.byKey(const Key('caretakerSowTabAwaiting')));
    await tester.tap(find.byKey(const Key('caretakerSowTabAwaiting')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('sowCardAwaiting')), findsOneWidget);
    expect(find.textContaining('Day 10', findRichText: true), findsWidgets);
    expect(find.textContaining(RegExp(r'^Bred [A-Z]')), findsOneWidget);
    expect(find.byKey(const Key('sowCardHeatTimeline')), findsOneWidget);
    expect(find.textContaining(RegExp(r'^Check her for heat from .+ \(Day 18\)$')), findsOneWidget);
    expect(find.textContaining('Expected Farrowing', findRichText: true), findsNothing);
  });

  testWidgets('summary counts (In Gestation / Open) only use the caretaker\'s own assigned sows', (tester) async {
    await _pump(tester, mine: [
      _sow(id: 's1', tagId: 'S-001', status: 'In Gestation'),
      _sow(id: 's2', tagId: 'S-002', status: 'In Gestation'),
      _sow(id: 's3', tagId: 'S-003', status: 'Open'),
    ]);

    final inGestationValue = tester.widget<Text>(
      find.descendant(
        of: find.ancestor(of: find.text('In Gestation'), matching: find.byType(Container)).first,
        matching: find.text('2'),
      ),
    );
    expect(inGestationValue.data, '2');

    final openValue = tester.widget<Text>(
      find.descendant(
        of: find.ancestor(of: find.text('Open'), matching: find.byType(Container)).first,
        matching: find.text('1'),
      ),
    );
    expect(openValue.data, '1');
  });

  testWidgets('search only filters the caretaker\'s own assigned sows (by tag/breed), client-side', (tester) async {
    await _pump(tester, mine: [
      _sow(id: 's1', tagId: 'S-001'),
      _sow(id: 's2', tagId: 'S-002'),
    ]);

    expect(find.text('S-001'), findsOneWidget);
    expect(find.text('S-002'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'S-002');
    await tester.pumpAndSettle();

    expect(find.text('S-001'), findsNothing);
    // findsWidgets, not findsOneWidget: the search field itself also renders
    // its own current text "S-002" as an EditableText-backed Text widget.
    expect(find.text('S-002'), findsWidgets);

    await tester.enterText(find.byType(TextField), 'no-such-sow');
    await tester.pumpAndSettle();

    expect(find.text('No sows found matching your search'), findsOneWidget);
  });

  testWidgets('empty state shows "0 sows" and the clean empty message', (tester) async {
    await _pump(tester, mine: []);
    expect(find.text('Farm Sows'), findsOneWidget);
    expect(find.text('0 sows'), findsOneWidget);
    expect(find.text('No sows on the farm yet.'), findsOneWidget);
  });

  testWidgets('tapping an assigned sow opens the Sow Detail screen for that sow', (tester) async {
    await _pump(tester, mine: [_sow(id: 's1', tagId: 'S-001')]);

    await tester.tap(find.text('S-001'));
    await tester.pumpAndSettle();

    final detail = tester.widget<CaretakerSowDetailScreen>(find.byType(CaretakerSowDetailScreen));
    expect(detail.sowId, 's1');
  });

  group('In Gestation / Open status tab switch', () {
    testWidgets('defaults to All (same as the Owner): every sow, with counts on the tabs', (tester) async {
      await _pump(tester, mine: [
        _sow(id: 's1', tagId: 'GESTATING', status: 'In Gestation'),
        _sow(id: 's2', tagId: 'OPEN-SOW', status: 'Open'),
      ]);

      expect(find.text('GESTATING'), findsOneWidget);
      expect(find.text('OPEN-SOW'), findsOneWidget);
      expect(find.text('All (2)'), findsOneWidget);
      expect(find.text('Open (1)'), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('caretakerSowTabInGestation')));
      await tester.tap(find.byKey(const Key('caretakerSowTabInGestation')));
      await tester.pumpAndSettle();
      expect(find.text('GESTATING'), findsOneWidget);
      expect(find.text('OPEN-SOW'), findsNothing);
    });

    testWidgets('switching to Open shows only open assigned sows', (tester) async {
      await _pump(tester, mine: [
        _sow(id: 's1', tagId: 'GESTATING', status: 'In Gestation'),
        _sow(id: 's2', tagId: 'OPEN-SOW', status: 'Open'),
      ]);

      await tester.ensureVisible(find.byKey(const Key('caretakerSowTabOpen')));
      await tester.tap(find.byKey(const Key('caretakerSowTabOpen')));
      await tester.pumpAndSettle();

      expect(find.text('OPEN-SOW'), findsOneWidget);
      expect(find.text('GESTATING'), findsNothing);
    });

    testWidgets('a sow bred and waiting for her check is under Awaiting Check, not Open', (tester) async {
      final bred = vaxAddDays(todayString(), -10);
      await _pump(
        tester,
        mine: [
          _sow(id: 's1', tagId: 'WAITING', status: 'Open'),
          _sow(id: 's2', tagId: 'OPEN-SOW', status: 'Open'),
        ],
        breedings: [
          Breeding.fromJson({
            'id': 'b1',
            'sowId': 's1',
            'sowNumber': 'WAITING',
            'breed': 'Yorkshire',
            'breedingDate': bred,
            'gestationDays': 114,
            'expectedFarrowingDate': vaxAddDays(bred, 114),
            'boarId': 'boar-1',
            'pregnancyStatus': 'pending',
            'completed': false,
            'ownerId': 'owner-1',
            'farmId': 'farm-1',
          }),
        ],
      );

      // Its own card at the top.
      expect(find.byKey(const Key('sowStatAwaiting')), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('caretakerSowTabAwaiting')));
      await tester.tap(find.byKey(const Key('caretakerSowTabAwaiting')));
      await tester.pumpAndSettle();
      expect(find.text('WAITING'), findsOneWidget);
      expect(find.text('OPEN-SOW'), findsNothing);

      await tester.ensureVisible(find.byKey(const Key('caretakerSowTabOpen')));
      await tester.tap(find.byKey(const Key('caretakerSowTabOpen')));
      await tester.pumpAndSettle();
      expect(find.text('OPEN-SOW'), findsOneWidget);
      expect(find.text('WAITING'), findsNothing);
    });

    testWidgets('each tab shows its own empty message when no assigned sow matches', (tester) async {
      await _pump(tester, mine: [
        _sow(id: 's1', tagId: 'OPEN-SOW', status: 'Open'),
      ]);

      // Default tab is All: her only sow is there.
      expect(find.text('OPEN-SOW'), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('caretakerSowTabOpen')));
      await tester.tap(find.byKey(const Key('caretakerSowTabOpen')));
      await tester.pumpAndSettle();
      expect(find.text('OPEN-SOW'), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('caretakerSowTabInGestation')));
      await tester.tap(find.byKey(const Key('caretakerSowTabInGestation')));
      await tester.pumpAndSettle();
      expect(find.text('No sows currently in gestation.'), findsOneWidget);
    });
  });

  group('refresh on re-entry', () {
    testWidgets('returning from Sow Detail refreshes the assigned-sow list', (tester) async {
      final api = await _pump(tester, mine: [_sow(id: 's1', tagId: 'S-001')]);
      expect(api.mySowsCallCount, 1);

      await tester.tap(find.text('S-001'));
      await tester.pumpAndSettle();
      expect(api.mySowsCallCount, 1);

      await tester.tap(find.byTooltip('Back')); // the top bar's ← (an icon)
      await tester.pumpAndSettle();

      expect(api.mySowsCallCount, 2);
    });

    testWidgets('pull-to-refresh still works', (tester) async {
      final api = await _pump(tester, mine: [_sow(id: 's1', tagId: 'S-001')]);
      expect(api.mySowsCallCount, 1);

      await tester.drag(find.text('S-001'), const Offset(0, 300));
      await tester.pumpAndSettle();

      expect(api.mySowsCallCount, 2);
    });
  });
}

// Phase 4 (Caretaker Access redesign) — the new "All Sows" / "My Assigned
// Sows" tabbed screen. Same MultiProvider + fake-API-subclass widget-test
// convention as caretaker_tasks_screen_test.dart /
// caretaker_detail_screen_farrowing_permission_test.dart.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sows/caretaker_sows_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/route_observer.dart';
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

Sow _sow({
  required String id,
  required String tagId,
  String status = 'Open',
  String? assignmentStatus,
  String? assignedToName,
  String? assignedTo,
  bool archived = false,
}) =>
    Sow.fromJson({
      'id': id,
      'tagId': tagId,
      'breed': 'Yorkshire',
      'weight': '150kg',
      'status': status,
      'notes': '',
      'archived': archived,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignedTo': assignedTo,
      'assignmentStatus': assignmentStatus,
      'assignedToName': assignedToName,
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

class _FakeCaretakerSowsApi extends MyHomeApi {
  _FakeCaretakerSowsApi({this.farmVisible = const [], this.mine = const []})
      : super(ApiClient(tokenProvider: _noToken));

  List<Sow> farmVisible;
  List<Sow> mine;
  int farmVisibleCallCount = 0;

  @override
  Future<List<Sow>> farmVisibleSows() async {
    farmVisibleCallCount++;
    return farmVisible;
  }

  @override
  Future<List<Sow>> mySows() async => mine;

  @override
  Future<List<Breeding>> myBreedings() async => [];

  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => [];
}

Future<_FakeCaretakerSowsApi> _pump(
  WidgetTester tester, {
  List<Sow> farmVisible = const [],
  List<Sow> mine = const [],
}) async {
  final api = _FakeCaretakerSowsApi(farmVisible: farmVisible, mine: mine);
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi());
  await myCaretakerController.load();
  final sowsController = CaretakerSowsController(api: api);
  final homeController = MyHomeController(api: api);
  final notificationController = MyNotificationController(api: _FakeMyNotificationApi());

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<CaretakerSowsController>.value(value: sowsController),
        ChangeNotifierProvider<MyHomeController>.value(value: homeController),
        ChangeNotifierProvider<MyNotificationController>.value(value: notificationController),
      ],
      child: MaterialApp(
        navigatorObservers: [caretakerRouteObserver],
        home: const CaretakerSowsScreen(),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('CaretakerSowsScreen — All Sows', () {
    testWidgets('renders farm-visible sow data', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'S-001', assignmentStatus: Sow.assignmentMine),
      ]);
      expect(find.text('S-001'), findsOneWidget);
    });

    testWidgets('unassigned sow displays "Not Assigned"', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'S-001', assignmentStatus: Sow.assignmentUnassigned),
      ]);
      expect(find.text('Not Assigned'), findsOneWidget);
    });

    testWidgets('own sow displays "Assigned to You"', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'S-001', assignmentStatus: Sow.assignmentMine),
      ]);
      expect(find.text('Assigned to You'), findsOneWidget);
    });

    testWidgets('another caretaker\'s sow displays "Assigned to Maria"', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(
          id: 's1',
          tagId: 'S-001',
          assignmentStatus: Sow.assignmentOther,
          assignedToName: 'Maria',
        ),
      ]);
      expect(find.text('Assigned to Maria'), findsOneWidget);
    });

    testWidgets('renders exactly the sows the farm-visible endpoint returns (archived exclusion is enforced server-side, Phase 1)', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'S-001', assignmentStatus: Sow.assignmentMine),
        _sow(id: 's2', tagId: 'S-002', assignmentStatus: Sow.assignmentUnassigned),
      ]);
      expect(find.text('S-001'), findsOneWidget);
      expect(find.text('S-002'), findsOneWidget);
    });
  });

  group('CaretakerSowsScreen — All Sows section grouping', () {
    testWidgets('scenario A: 2 assigned + 2 unassigned/other-assigned sows split into the correct sections', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'ASSIGNED-1', assignmentStatus: Sow.assignmentMine),
        _sow(id: 's2', tagId: 'ASSIGNED-2', assignmentStatus: Sow.assignmentMine),
        _sow(id: 's3', tagId: 'UNASSIGNED-1', assignmentStatus: Sow.assignmentUnassigned),
        _sow(
          id: 's4',
          tagId: 'OTHER-1',
          assignmentStatus: Sow.assignmentOther,
          assignedToName: 'Maria',
        ),
      ]);

      expect(find.text('Assigned Sows'), findsOneWidget);
      expect(find.text('Not Assigned Sows'), findsOneWidget);

      // Both assigned sows appear under the Assigned section, above the
      // Not Assigned section's first card.
      final assignedHeader = tester.getTopLeft(find.text('Assigned Sows'));
      final notAssignedHeader = tester.getTopLeft(find.text('Not Assigned Sows'));
      final assigned1 = tester.getTopLeft(find.text('ASSIGNED-1'));
      final assigned2 = tester.getTopLeft(find.text('ASSIGNED-2'));
      final unassigned1 = tester.getTopLeft(find.text('UNASSIGNED-1'));
      final other1 = tester.getTopLeft(find.text('OTHER-1'));

      expect(assigned1.dy, greaterThan(assignedHeader.dy));
      expect(assigned2.dy, greaterThan(assignedHeader.dy));
      expect(assigned1.dy, lessThan(notAssignedHeader.dy));
      expect(assigned2.dy, lessThan(notAssignedHeader.dy));
      expect(unassigned1.dy, greaterThan(notAssignedHeader.dy));
      expect(other1.dy, greaterThan(notAssignedHeader.dy));
    });

    testWidgets('scenario B: a gestating unassigned sow appears in Not Assigned Sows', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(
          id: 's1',
          tagId: 'GESTATING-UNASSIGNED',
          status: 'In Gestation',
          assignmentStatus: Sow.assignmentUnassigned,
        ),
      ]);

      final notAssignedHeader = tester.getTopLeft(find.text('Not Assigned Sows'));
      final card = tester.getTopLeft(find.text('GESTATING-UNASSIGNED'));
      expect(card.dy, greaterThan(notAssignedHeader.dy));
      // Assigned section renders its empty message, not the card.
      expect(find.text('You have no assigned sows yet.'), findsOneWidget);
    });

    testWidgets('scenario C: a gestating sow assigned to another caretaker appears in Not Assigned Sows', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(
          id: 's1',
          tagId: 'GESTATING-OTHER',
          status: 'In Gestation',
          assignmentStatus: Sow.assignmentOther,
          assignedToName: 'Maria',
        ),
      ]);

      final notAssignedHeader = tester.getTopLeft(find.text('Not Assigned Sows'));
      final card = tester.getTopLeft(find.text('GESTATING-OTHER'));
      expect(card.dy, greaterThan(notAssignedHeader.dy));
      expect(find.text('Assigned to Maria'), findsOneWidget);
    });

    testWidgets('an empty section shows its empty message rather than nothing under the header', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'ASSIGNED-ONLY', assignmentStatus: Sow.assignmentMine),
      ]);

      expect(find.text('Not Assigned Sows'), findsOneWidget);
      expect(find.text('Every other sow in the farm is currently assigned.'), findsOneWidget);
    });

    testWidgets('cards on All Sows never show a Farrow or Health Assessment action — detail-only', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'ASSIGNED-1', status: 'In Gestation', assignmentStatus: Sow.assignmentMine),
      ]);

      expect(find.text('Farrowed'), findsNothing);
      expect(find.text('Health Assessment'), findsNothing);
    });
  });

  group('CaretakerSowsScreen — My Assigned Sows', () {
    testWidgets('uses /sows/mine data and shows "Assigned to You"', (tester) async {
      await _pump(
        tester,
        mine: [_sow(id: 's1', tagId: 'S-005', assignedTo: 'c1')],
      );
      await tester.tap(find.text('My Assigned Sows'));
      await tester.pumpAndSettle();

      expect(find.text('S-005'), findsOneWidget);
      expect(find.text('Assigned to You'), findsOneWidget);
    });

    testWidgets('scenario D: only assigned sows render (not farm-visible data)', (tester) async {
      await _pump(
        tester,
        farmVisible: [
          _sow(id: 's2', tagId: 'S-FARM-ONLY', assignmentStatus: Sow.assignmentUnassigned),
          _sow(id: 's3', tagId: 'S-OTHER', assignmentStatus: Sow.assignmentOther, assignedToName: 'Maria'),
        ],
        mine: [_sow(id: 's1', tagId: 'S-MINE', assignedTo: 'c1')],
      );
      await tester.tap(find.text('My Assigned Sows'));
      await tester.pumpAndSettle();

      expect(find.text('S-MINE'), findsOneWidget);
      expect(find.text('S-FARM-ONLY'), findsNothing);
      expect(find.text('S-OTHER'), findsNothing);
    });

    testWidgets('empty state renders when no sows are assigned', (tester) async {
      await _pump(tester, mine: []);
      await tester.tap(find.text('My Assigned Sows'));
      await tester.pumpAndSettle();

      expect(find.text('No Sows Assigned Yet'), findsOneWidget);
    });
  });

  group('CaretakerSowsScreen — refresh on re-entry', () {
    testWidgets('scenario F: returning to the Sows screen after a pushed route pops refreshes the farm-visible list', (tester) async {
      final api = await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'S-001', assignmentStatus: Sow.assignmentMine),
      ]);
      expect(api.farmVisibleCallCount, 1);

      final context = tester.element(find.byType(CaretakerSowsScreen));
      Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => const Scaffold(body: Text('dummy pushed screen'))),
      );
      await tester.pumpAndSettle();
      expect(find.text('dummy pushed screen'), findsOneWidget);

      // Still only the initial load — pushing a route on top must not, by
      // itself, trigger a refresh.
      expect(api.farmVisibleCallCount, 1);

      Navigator.of(context).pop();
      await tester.pumpAndSettle();

      // Popping back to Sows (didPopNext) triggers exactly one more load.
      expect(api.farmVisibleCallCount, 2);
    });

    testWidgets('pull-to-refresh on All Sows still works alongside the re-entry refresh', (tester) async {
      final api = await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'S-001', assignmentStatus: Sow.assignmentMine),
      ]);
      expect(api.farmVisibleCallCount, 1);

      await tester.drag(find.text('S-001'), const Offset(0, 300));
      await tester.pumpAndSettle();

      expect(api.farmVisibleCallCount, 2);
    });
  });
}

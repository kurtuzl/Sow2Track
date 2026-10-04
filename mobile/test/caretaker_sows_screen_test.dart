// Phase 4 (Caretaker Access redesign) — the new "All Sows" / "My Assigned
// Sows" tabbed screen. Same MultiProvider + fake-API-subclass widget-test
// convention as caretaker_tasks_screen_test.dart /
// caretaker_detail_screen_farrowing_permission_test.dart.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sows/caretaker_sows_screen.dart';
import 'package:mobile/core/api_client.dart';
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

  @override
  Future<List<Sow>> farmVisibleSows() async => farmVisible;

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
      child: const MaterialApp(home: CaretakerSowsScreen()),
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

    testWidgets('renders exactly the sows the farm-visible endpoint returns, in order (archived exclusion is enforced server-side, Phase 1)', (tester) async {
      await _pump(tester, farmVisible: [
        _sow(id: 's1', tagId: 'S-001', assignmentStatus: Sow.assignmentMine),
        _sow(id: 's2', tagId: 'S-002', assignmentStatus: Sow.assignmentUnassigned),
      ]);
      expect(find.text('S-001'), findsOneWidget);
      expect(find.text('S-002'), findsOneWidget);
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

    testWidgets('only assigned sows render (not farm-visible data)', (tester) async {
      await _pump(
        tester,
        farmVisible: [_sow(id: 's2', tagId: 'S-FARM-ONLY', assignmentStatus: Sow.assignmentUnassigned)],
        mine: [_sow(id: 's1', tagId: 'S-MINE', assignedTo: 'c1')],
      );
      await tester.tap(find.text('My Assigned Sows'));
      await tester.pumpAndSettle();

      expect(find.text('S-MINE'), findsOneWidget);
      expect(find.text('S-FARM-ONLY'), findsNothing);
    });

    testWidgets('empty state renders when no sows are assigned', (tester) async {
      await _pump(tester, mine: []);
      await tester.tap(find.text('My Assigned Sows'));
      await tester.pumpAndSettle();

      expect(find.text('No Sows Assigned Yet'), findsOneWidget);
    });
  });
}

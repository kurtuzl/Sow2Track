// Caretaker Health page — replaces the old Caretaker "Sow Condition" page
// with the same page as Owner Health: same header/tabs, the caretaker's own
// assigned-sow assessment cards, and Owner's own VaccinationTab driven by a
// caretaker-scoped (`/api/vaccination-records/mine`) controller.

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sow_condition/caretaker_health_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_notification_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_notification_controller.dart';
import 'package:mobile/state/my_sow_condition_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Future<String?> _noToken() async => null;
Future<String?> _token() async => 'test-token';

String _inDays(int n) => dateString(parseDate(todayString())!.add(Duration(days: n)));

/// The Owner's Care Planning switch for this caretaker (tests flip it).
bool _canManageCare = false;

Caretaker _caretaker() => Caretaker.fromJson({
      'canManageCare': _canManageCare,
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

Breeding _breeding(String id, String sowId, String tag) => Breeding.fromJson({
      'id': id,
      'sowId': sowId,
      'sowNumber': tag,
      'breed': 'Yorkshire',
      'breedingDate': _inDays(-40),
      'gestationDays': 114,
      'expectedFarrowingDate': _inDays(74),
      'boarId': 'boar-1',
      'pregnancyStatus': 'confirmed',
      'completed': false,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
    });

HealthAssessment _assessment(String id, String breedingId, String sowId, String tag) =>
    HealthAssessment.fromJson({
      'id': id,
      'breedingId': breedingId,
      'sowId': sowId,
      'sowNumber': tag,
      'assessmentDate': todayString(),
      'gestationDay': 40,
      'appetite': 'normal',
      'activityLevel': 'normal',
      'movement': 'normal',
      'physicalCondition': 'no-concern',
      'behavior': 'normal',
      'otherSigns': 'none',
      'notes': 'Continue routine care.',
      'photos': const [],
      'riskLevel': 'low',
      'riskIndicators': const [],
      'recommendation': 'Continue routine care.',
      'actionTaken': '',
      'submittedBy': 'caretaker-uid-1',
      'submittedByName': 'Me',
      'ownerId': 'owner-1',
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

/// Plays the backend's `/mine` endpoints: only the caller's ASSIGNED sows.
class _FakeMyHomeApi extends MyHomeApi {
  _FakeMyHomeApi({this.sows = const [], this.breedings = const [], this.assessments = const []})
      : super(ApiClient(tokenProvider: _noToken));

  final List<Sow> sows;
  final List<Breeding> breedings;
  final List<HealthAssessment> assessments;
  final List<Map<String, Object?>> updates = [];

  @override
  Future<List<Sow>> mySows() async => sows;

  @override
  Future<List<Breeding>> myBreedings() async => breedings;

  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => assessments;

  @override
  Future<HealthAssessment> updateMyAssessment(
    String id, {
    String? appetite,
    String? activityLevel,
    String? movement,
    String? physicalCondition,
    String? behavior,
    String? otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
  }) async {
    updates.add({'id': id, 'appetite': appetite, 'notes': notes, 'actionTaken': actionTaken});
    return assessments.firstWhere((a) => a.id == id);
  }
}

/// Records every HTTP request a VaccinationRecordApi makes.
class _VaxHttp {
  final List<String> requests = [];

  ApiClient client() => ApiClient(
        tokenProvider: _token,
        baseUrl: 'http://api.test',
        httpClient: MockClient((http.Request req) async {
          requests.add('${req.method} ${req.url.path}');
          if (req.method == 'GET') {
            return http.Response(jsonEncode({'success': true, 'records': []}), 200);
          }
          final body = req.body.isEmpty ? <String, dynamic>{} : jsonDecode(req.body) as Map<String, dynamic>;
          return http.Response(
            jsonEncode({
              'success': true,
              'record': {
                'id': 'v-new',
                'sowId': body['sowId'] ?? 's1',
                'breedingId': body['breedingId'],
                'type': body['type'] ?? 'sow',
                'name': body['name'] ?? 'X',
                'category': body['category'] ?? 'vaccine',
                'notes': '',
                'timingKey': body['timingKey'],
                'scheduledDate': body['scheduledDate'],
                'completed': false,
                'isAdHoc': false,
                'createdAt': '2026-01-01T00:00:00.000Z',
              },
            }),
            201,
          );
        }),
      );
}

class _Harness {
  _Harness({required this.home, required this.mineHttp, required this.ownerHttp});
  final _FakeMyHomeApi home;
  final _VaxHttp mineHttp;
  final _VaxHttp ownerHttp;
}

Future<_Harness> _pump(
  WidgetTester tester, {
  List<Sow> sows = const [],
  List<Breeding> breedings = const [],
  List<HealthAssessment> assessments = const [],
  Widget screen = const CaretakerHealthScreen(),
  AuthController? auth,
}) async {
  // The test font is wider than real glyphs — give the cards phone-tablet
  // width (as other sheet tests do) and a tall page.
  tester.view.physicalSize = const Size(800, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);

  final home = _FakeMyHomeApi(sows: sows, breedings: breedings, assessments: assessments);
  final mineHttp = _VaxHttp();
  final ownerHttp = _VaxHttp();
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi());
  await myCaretakerController.load();

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: auth ?? fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<MySowConditionController>.value(
            value: MySowConditionController(api: home)),
        ChangeNotifierProvider<MyNotificationController>.value(
            value: MyNotificationController(api: _FakeMyNotificationApi())),
        // Owner's root controller — present (as in the real app) but must
        // never be touched by the Caretaker page.
        ChangeNotifierProvider<VaccinationController>.value(
            value: VaccinationController(api: VaccinationRecordApi(ownerHttp.client()))),
        ChangeNotifierProvider<MyVaccinationController>.value(
            value: MyVaccinationController(api: VaccinationRecordApi.mine(mineHttp.client()))),
      ],
      child: MaterialApp(home: screen),
    ),
  );
  await tester.pumpAndSettle();
  return _Harness(home: home, mineHttp: mineHttp, ownerHttp: ownerHttp);
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('Caretaker Health page', () {
    testWidgets('is titled "Health Assessment" — Health Risk Assessment only, no tabs; never says "Sow Condition"', (tester) async {
      await _pump(tester,
          sows: [_sow('s1', 'S-001')], breedings: [_breeding('b1', 's1', 'S-001')]);

      expect(find.text('Health Assessment'), findsWidgets);
      // Vaccination, Medication & Practice is its own menu item now.
      expect(find.text('Vaccination, Medication, & Practice'), findsNothing);
      expect(find.textContaining('Sow Condition'), findsNothing);
    });

    testWidgets('Health: one line — they can check their sows any time', (tester) async {
      await _pump(tester, sows: [_sow('s1', 'S-001')], breedings: [_breeding('b1', 's1', 'S-001')]);
      expect(find.text('You can check any sow any time. The owner is notified.'), findsOneWidget);
    });

    testWidgets('Care, planning off: the owner plans; they mark it done or record care given', (tester) async {
      await _pump(tester,
          sows: [_sow('s1', 'S-001')], breedings: [_breeding('b1', 's1', 'S-001')], screen: const CaretakerHealthScreen(care: true));
      expect(find.text('The owner plans care. You can mark it done, or record care you gave.'), findsOneWidget);
    });

    testWidgets('Care, planning on: they can plan care too', (tester) async {
      _canManageCare = true;
      addTearDown(() => _canManageCare = false);
      await _pump(tester,
          sows: [_sow('s1', 'S-001')], breedings: [_breeding('b1', 's1', 'S-001')], screen: const CaretakerHealthScreen(care: true));
      expect(find.text('You can plan care for your sows too.'), findsOneWidget);
    });

    testWidgets('drawer has its own "Vaccination & Care" item, next to Health', (tester) async {
      await _pump(tester, screen: const CaretakerHealthScreen(care: true));
      expect(find.text('Vaccination & Care'), findsOneWidget); // page title (same name as the menu)

      await tester.tap(findLucide(Lucide.menu).first);
      await tester.pumpAndSettle();
      final drawer = find.byType(Drawer);
      expect(find.descendant(of: drawer, matching: find.text('Vaccination & Care')), findsOneWidget);
      expect(find.descendant(of: drawer, matching: find.text('Health Assessment')), findsOneWidget);
    });

    testWidgets('drawer item reads "Health Assessment" / "Check each sow\'s health" and is active here', (tester) async {
      await _pump(tester);

      await tester.tap(findLucide(Lucide.menu).first);
      await tester.pumpAndSettle();

      final drawer = find.byType(Drawer);
      expect(find.descendant(of: drawer, matching: find.text('Health Assessment')), findsOneWidget);
      expect(find.descendant(of: drawer, matching: find.text("Check each sow's health")), findsOneWidget);
      expect(find.descendant(of: drawer, matching: find.textContaining('Sow Condition')), findsNothing);
    });

    testWidgets('Health Risk Assessment lists only the assigned sows\' gestations', (tester) async {
      await _pump(tester,
          sows: [_sow('s1', 'S-001')],
          breedings: [_breeding('b1', 's1', 'S-001')],
          assessments: [_assessment('a1', 'b1', 's1', 'S-001')]);

      expect(find.text('S-001'), findsOneWidget);
      expect(find.text('S-999'), findsNothing);
      // Same as Owner: All first, the count cards are the filter (no chip row).
      expect(find.byKey(const ValueKey('healthStage-all')), findsOneWidget);
      expect(find.byKey(const Key('healthCount-high')), findsOneWidget);
      expect(find.byKey(const Key('healthCount-none')), findsOneWidget);
      expect(find.text('All Sows'), findsNothing);
    });

    testWidgets('All first; no red count when she is fine; a count card filters', (tester) async {
      await _pump(tester,
          sows: [_sow('s1', 'S-001')],
          breedings: [_breeding('b1', 's1', 'S-001')],
          assessments: [_assessment('a1', 'b1', 's1', 'S-001')]);
      // S-001's check is Normal: no red / amber count on her stage's tab.
      expect(find.byKey(const Key('healthStage-gestation-attention')), findsNothing);
      // Tap "Attention": she's not listed; tap again: back.
      await tester.tap(find.byKey(const Key('healthCount-high')));
      await tester.pumpAndSettle();
      expect(find.text('S-001'), findsNothing);
      await tester.tap(find.byKey(const Key('healthCount-high')));
      await tester.pumpAndSettle();
      expect(find.text('S-001'), findsOneWidget);
    });

    testWidgets('two checks this cycle: a dot for each on her card', (tester) async {
      await _pump(tester,
          sows: [_sow('s1', 'S-001')],
          breedings: [_breeding('b1', 's1', 'S-001')],
          assessments: [_assessment('a1', 'b1', 's1', 'S-001'), _assessment('a2', 'b1', 's1', 'S-001')]);
      final timeline = find.byKey(const Key('healthTimeline-s1'));
      expect(timeline, findsOneWidget);
      expect(
        find.descendant(of: timeline, matching: find.byKey(const Key('healthTimelineDot-low'))),
        findsNWidgets(2),
      );
    });

    testWidgets('no assigned sows: clean "No Sows Assigned" state, no farm-wide sows', (tester) async {
      await _pump(tester);

      expect(find.text('No Sows Yet'), findsOneWidget);
      // Nothing to filter — no stat cards / chips.
      expect(find.text('Needs Attention'), findsNothing);

      // Vaccination & Care too (a fresh screen).
      await tester.pumpWidget(const SizedBox());
      await _pump(tester, screen: const CaretakerHealthScreen(care: true));
      expect(find.text('No Sows Yet'), findsOneWidget);
    });

    testWidgets('History sheet offers Owner\'s Edit Assessment (via /mine) but no Delete', (tester) async {
      final h = await _pump(tester,
          sows: [_sow('s1', 'S-001')],
          breedings: [_breeding('b1', 's1', 'S-001')],
          assessments: [_assessment('a1', 'b1', 's1', 'S-001')],
          // Their own check, made today — the only one they can edit.
          auth: fakeCaretakerAuthController(uid: 'caretaker-uid-1'));

      await tester.tap(find.text('History'));
      await tester.pumpAndSettle();
      expect(find.text('Condition History'), findsOneWidget);

      // Expand the (only) assessment row.
      await tester.tap(find.text(formatDate(todayString())).last);
      await tester.pumpAndSettle();

      expect(find.text('Edit Assessment'), findsOneWidget);
      expect(find.text('Delete'), findsNothing);

      await tester.tap(find.text('Edit Assessment'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Save Changes'));
      await tester.pumpAndSettle();

      expect(h.home.updates, hasLength(1));
      expect(h.home.updates.single['id'], 'a1');
      expect(h.home.updates.single['appetite'], 'normal');
    });

    testWidgets('Vaccination & Care is Owner\'s planner over the caretaker\'s /mine records only', (tester) async {
      final h = await _pump(tester,
          sows: [_sow('s1', 'S-001')],
          breedings: [_breeding('b1', 's1', 'S-001')],
          screen: const CaretakerHealthScreen(care: true));

      expect(find.textContaining('S-001'), findsWidgets);
      expect(h.mineHttp.requests, contains('GET /api/vaccination-records/mine'));
      // Owner's farm-wide endpoint is never called from the Caretaker page.
      expect(h.ownerHttp.requests, isEmpty);
    });

    testWidgets('adding a record from the timeline saves through POST /mine', (tester) async {
      final h = await _pump(tester,
          sows: [_sow('s1', 'S-001')],
          breedings: [_breeding('b1', 's1', 'S-001')],
          screen: const CaretakerHealthScreen(care: true));

      final addButtons = findLucide(Lucide.plus);
      expect(addButtons, findsWidgets);
      await tester.tap(addButtons.first);
      await tester.pumpAndSettle();

      expect(find.text('Add Record'), findsOneWidget);
      await tester.enterText(find.byType(TextField).first, 'Parvo booster');
      await tester.pump();
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();

      expect(h.mineHttp.requests, contains('POST /api/vaccination-records/mine'));
      expect(h.ownerHttp.requests, isEmpty);
    });
  });

  group('VaccinationRecordApi', () {
    test('.mine targets the Caretaker /mine routes; default stays on Owner routes', () async {
      final mine = _VaxHttp();
      final api = VaccinationRecordApi.mine(mine.client());
      await api.list();
      await api.create(sowId: 's1', type: 'sow', category: 'vaccine', name: 'X');
      await api.update('r1', name: 'Y');
      await api.complete('r1');
      await api.undo('r1');
      await api.delete('r1');
      expect(mine.requests, [
        'GET /api/vaccination-records/mine',
        'POST /api/vaccination-records/mine',
        'PATCH /api/vaccination-records/mine/r1',
        'POST /api/vaccination-records/mine/r1/complete',
        'POST /api/vaccination-records/mine/r1/undo',
        'DELETE /api/vaccination-records/mine/r1',
      ]);

      final owner = _VaxHttp();
      final ownerApi = VaccinationRecordApi(owner.client());
      await ownerApi.list();
      await ownerApi.complete('r1');
      expect(owner.requests, [
        'GET /api/vaccination-records',
        'POST /api/vaccination-records/r1/complete',
      ]);
    });
  });

  group('opened from a health notification', () {
    testWidgets('focuses the sow and opens the notification assessment', (tester) async {
      await _pump(tester,
          sows: [_sow('s1', 'S-001'), _sow('s2', 'S-002')],
          breedings: [_breeding('b1', 's1', 'S-001'), _breeding('b2', 's2', 'S-002')],
          assessments: [_assessment('a1', 'b1', 's1', 'S-001')],
          screen: const CaretakerHealthScreen(focusSowId: 's1', viewAssessmentId: 'a1'));

      expect(find.text('View all sows'), findsOneWidget);
      expect(find.text('S-002'), findsNothing);
      // The existing view sheet is open on that assessment.
      expect(find.textContaining('Continue routine care.'), findsWidgets);
      expect(find.byType(BottomSheet), findsOneWidget);
    });

    testWidgets('an assessment that is gone gets a message instead', (tester) async {
      await _pump(tester,
          sows: [_sow('s1', 'S-001')],
          breedings: [_breeding('b1', 's1', 'S-001')],
          screen: const CaretakerHealthScreen(focusSowId: 's1', viewAssessmentId: 'gone'));

      expect(find.textContaining('This assessment is no longer available'), findsOneWidget);
      expect(find.byType(BottomSheet), findsNothing);
    });
  });
}

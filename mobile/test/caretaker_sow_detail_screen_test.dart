// Caretaker Sow Detail — Owner-parity visual structure (Sow Information,
// Gestation, Reproductive History), read-only. Condition, Related Tasks,
// and Farrowing were deliberately removed from this screen since they
// already have their own dedicated Caretaker entry points elsewhere (Sow
// Condition, Tasks, Home/Calendar) — covered by those screens' own tests,
// not duplicated here.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sows/caretaker_sow_detail_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_sows_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_home_controller.dart';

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

Sow _sow({String? assignmentStatus, String? assignedToName}) => Sow.fromJson({
      'id': 's1',
      'tagId': 'S-001',
      'breed': 'Yorkshire',
      'weight': '150kg',
      'status': assignmentStatus == Sow.assignmentMine ? 'In Gestation' : 'Open',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignmentStatus': assignmentStatus,
      'assignedToName': assignedToName,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Breeding _activeBreeding() => Breeding.fromJson({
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
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<Caretaker> fetchMine() async => _caretaker();
}

class _FakeDetailApi extends MyHomeApi {
  _FakeDetailApi({this.sow, this.sowError, this.breedings = const []})
      : super(ApiClient(tokenProvider: _noToken));

  Sow? sow;
  Object? sowError;
  List<Breeding> breedings;

  @override
  Future<Sow> farmVisibleSowById(String id) async {
    if (sowError != null) throw sowError!;
    return sow!;
  }

  @override
  Future<List<Sow>> mySows() async => sow != null ? [sow!] : [];

  @override
  Future<List<Breeding>> myBreedings() async => breedings;

  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => [];
}

Future<void> _pump(
  WidgetTester tester, {
  Sow? sow,
  Object? sowError,
  List<Breeding> breedings = const [],
}) async {
  final api = _FakeDetailApi(sow: sow, sowError: sowError, breedings: breedings);
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi());
  await myCaretakerController.load();
  final sowsController = CaretakerSowsController(api: api);
  final homeController = MyHomeController(api: api);
  await homeController.load();

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<CaretakerSowsController>.value(value: sowsController),
        ChangeNotifierProvider<MyHomeController>.value(value: homeController),
      ],
      child: const MaterialApp(home: CaretakerSowDetailScreen(sowId: 's1')),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('CaretakerSowDetailScreen — loading', () {
    testWidgets('farm-visible single sow loads and renders', (tester) async {
      await _pump(tester, sow: _sow(assignmentStatus: Sow.assignmentUnassigned));
      expect(find.text('S-001'), findsWidgets);
    });

    testWidgets('a 404 shows the not-available state, not a crash', (tester) async {
      await _pump(tester, sowError: ApiException('Sow not found.', statusCode: 404));
      expect(find.text('This sow is not available.'), findsOneWidget);
    });
  });

  group('CaretakerSowDetailScreen — no assignment badge', () {
    testWidgets('every sow of the farm looks the same — no Assigned / Not Assigned label', (tester) async {
      for (final status in [Sow.assignmentMine, Sow.assignmentOther, Sow.assignmentUnassigned]) {
        await _pump(tester, sow: _sow(assignmentStatus: status, assignedToName: 'Maria'));
        expect(find.text('Assigned to You'), findsNothing);
        expect(find.text('Assigned to Maria'), findsNothing);
        expect(find.text('Not Assigned'), findsNothing);
      }
    });
  });

  group('CaretakerSowDetailScreen — read-only enforcement', () {
    testWidgets('no Owner management controls, Condition, Related Tasks, or Farrowing appear for any assignment state', (tester) async {
      for (final status in [Sow.assignmentMine, Sow.assignmentOther, Sow.assignmentUnassigned]) {
        await _pump(
          tester,
          sow: _sow(assignmentStatus: status, assignedToName: 'Maria'),
          breedings: status == Sow.assignmentMine ? [_activeBreeding()] : [],
        );
        expect(find.textContaining('Edit'), findsNothing);
        expect(find.textContaining('Delete'), findsNothing);
        expect(find.textContaining('Archive'), findsNothing);
        expect(find.text('Register Sow'), findsNothing);
        expect(find.byKey(const Key('sowEdit')), findsNothing);
        expect(find.byKey(const Key('sowMoreMenu')), findsNothing);
        expect(find.byKey(const Key('ctViewOnly')), findsOneWidget);
        expect(find.text('Condition'), findsNothing);
        expect(find.text('Related Tasks'), findsNothing);
        expect(find.text('Farrowing'), findsNothing);
        expect(find.text('Health Assessment'), findsNothing);
        expect(find.text('Record Farrowing'), findsNothing);
      }
    });
  });

  group('CaretakerSowDetailScreen — Owner-parity visual structure', () {
    testWidgets('her facts are the same as the Owner\'s (Registered · Weight · Farrowings · Last gestation)', (tester) async {
      await _pump(tester, sow: _sow(assignmentStatus: Sow.assignmentMine));
      expect(find.byKey(const Key('sowFacts')), findsOneWidget);
      expect(find.text('Registered'), findsOneWidget);
      expect(find.text('Weight'), findsOneWidget);
      expect(find.text('Farrowings'), findsOneWidget);
      expect(find.text('Last gestation'), findsOneWidget);
    });

    testWidgets('the Now card: her day of 114 and who farrows her (the farm owner, read-only)', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentMine),
        breedings: [_activeBreeding()],
      );
      expect(find.byKey(const Key('caretakerSowNowCard')), findsOneWidget);
      expect(find.textContaining(' of 114'), findsWidgets);
      expect(find.textContaining('The farm owner', findRichText: true), findsWidgets);
      // Not given to them: Farrowed is locked.
      expect(find.byKey(const Key('caretakerFarrowedLocked')), findsOneWidget);
    });

    testWidgets('whole farm: a sow given to no one (or to another caretaker) still shows her gestation', (tester) async {
      for (final status in [Sow.assignmentUnassigned, Sow.assignmentOther]) {
        await _pump(
          tester,
          sow: _sow(assignmentStatus: status, assignedToName: 'Kurt'),
          breedings: [_activeBreeding()],
        );
        expect(find.byKey(const Key('caretakerSowNowCard')), findsOneWidget);
        expect(find.textContaining('only available for your own assigned sows'), findsNothing);
      }
    });

    testWidgets('Reproductive History shows a Cycle block for an active breeding, read-only', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentMine),
        breedings: [_activeBreeding()],
      );
      await tester.dragUntilVisible(
        find.text('Reproductive History'),
        find.byType(ListView).first,
        const Offset(0, -200),
      );
      expect(find.text('Reproductive History'), findsOneWidget);
      expect(find.text('Cycle #1 · now'), findsOneWidget);
      expect(find.text('View Health Assessments'), findsOneWidget);
    });

    testWidgets('Reproductive History shows "no history" for a sow with none, never inventing data', (tester) async {
      await _pump(tester, sow: _sow(assignmentStatus: Sow.assignmentUnassigned));
      await tester.dragUntilVisible(
        find.text('Reproductive History'),
        find.byType(ListView).first,
        const Offset(0, -200),
      );
      expect(find.text('No reproductive history recorded'), findsOneWidget);
    });
  });
}

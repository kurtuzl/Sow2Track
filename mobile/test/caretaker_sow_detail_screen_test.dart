// Phase 4 (Caretaker Access redesign) — the new Caretaker Sow Detail screen.
// Same MultiProvider + fake-API-subclass widget-test convention as this
// phase's other new test files.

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
import 'package:mobile/models/task.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_sows_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_home_controller.dart';
import 'package:mobile/state/my_task_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker({bool canRecordFarrowing = false}) => Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'email': 'me@farm.com',
      'name': 'Me',
      'status': 'active',
      'canRecordFarrowing': canRecordFarrowing,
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
  _FakeMyCaretakerApi(this.record) : super(ApiClient(tokenProvider: _noToken));
  final Caretaker record;

  @override
  Future<Caretaker> fetchMine() async => record;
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

class _FakeMyTaskApi extends MyTaskApi {
  _FakeMyTaskApi({this.tasks = const []}) : super(ApiClient(tokenProvider: _noToken));
  List<Task> tasks;

  @override
  Future<List<Task>> list() async => tasks;
}

Future<void> _pump(
  WidgetTester tester, {
  Sow? sow,
  Object? sowError,
  List<Breeding> breedings = const [],
  bool canRecordFarrowing = false,
  List<Task> tasks = const [],
}) async {
  final api = _FakeDetailApi(sow: sow, sowError: sowError, breedings: breedings);
  final myCaretakerController =
      MyCaretakerController(api: _FakeMyCaretakerApi(_caretaker(canRecordFarrowing: canRecordFarrowing)));
  await myCaretakerController.load();
  final sowsController = CaretakerSowsController(api: api);
  final homeController = MyHomeController(api: api);
  await homeController.load();
  final taskController = MyTaskController(api: _FakeMyTaskApi(tasks: tasks), myHomeApi: api);
  await taskController.load();

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<CaretakerSowsController>.value(value: sowsController),
        ChangeNotifierProvider<MyHomeController>.value(value: homeController),
        ChangeNotifierProvider<MyTaskController>.value(value: taskController),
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

  group('CaretakerSowDetailScreen — assignment status', () {
    testWidgets('own sow shows "Assigned to You"', (tester) async {
      await _pump(tester, sow: _sow(assignmentStatus: Sow.assignmentMine));
      expect(find.text('Assigned to You'), findsOneWidget);
    });

    testWidgets('another caretaker\'s sow is read-only and labeled accordingly', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentOther, assignedToName: 'Maria'),
      );
      expect(find.text('Assigned to Maria'), findsOneWidget);
      expect(find.text('Health Assessment'), findsNothing); // the action button, not the (absent) section
      expect(find.text('Farrowed'), findsNothing);
    });

    testWidgets('unassigned sow is read-only', (tester) async {
      await _pump(tester, sow: _sow(assignmentStatus: Sow.assignmentUnassigned));
      expect(find.text('Not Assigned'), findsOneWidget);
      expect(find.text('Farrowed'), findsNothing);
    });
  });

  group('CaretakerSowDetailScreen — read-only enforcement', () {
    testWidgets('no Owner management controls appear for any assignment state', (tester) async {
      for (final status in [Sow.assignmentMine, Sow.assignmentOther, Sow.assignmentUnassigned]) {
        await _pump(
          tester,
          sow: _sow(assignmentStatus: status, assignedToName: 'Maria'),
          breedings: status == Sow.assignmentMine ? [_activeBreeding()] : [],
        );
        expect(find.textContaining('Edit'), findsNothing);
        expect(find.textContaining('Delete'), findsNothing);
        expect(find.textContaining('Archive'), findsNothing);
        expect(find.textContaining('Register'), findsNothing);
      }
    });
  });

  group('CaretakerSowDetailScreen — Health Assessment authorization', () {
    testWidgets('assigned sow with an active breeding shows the Health Assessment action', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentMine),
        breedings: [_activeBreeding()],
      );
      await tester.dragUntilVisible(
        find.text('Health Assessment'),
        find.byType(ListView),
        const Offset(0, -200),
      );
      expect(find.text('Health Assessment'), findsOneWidget);
    });

    testWidgets('unassigned sow never offers assessment submission', (tester) async {
      await _pump(tester, sow: _sow(assignmentStatus: Sow.assignmentUnassigned));
      expect(find.text('Health Assessment'), findsNothing);
      expect(
        find.text('Condition information is only available for your own assigned sows.'),
        findsOneWidget,
      );
    });

    testWidgets('another caretaker\'s sow never offers assessment submission', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentOther, assignedToName: 'Maria'),
      );
      expect(find.text('Health Assessment'), findsNothing);
    });
  });

  group('CaretakerSowDetailScreen — Farrowing authorization', () {
    testWidgets('assigned + canRecordFarrowing=true shows Record Farrowing', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentMine),
        breedings: [_activeBreeding()],
        canRecordFarrowing: true,
      );
      await tester.dragUntilVisible(
        find.text('Farrowed'),
        find.byType(ListView),
        const Offset(0, -200),
      );
      expect(find.text('Farrowed'), findsOneWidget);
    });

    testWidgets('assigned + canRecordFarrowing=false shows "Owner permission required"', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentMine),
        breedings: [_activeBreeding()],
        canRecordFarrowing: false,
      );
      await tester.dragUntilVisible(
        find.text('Owner permission required.'),
        find.byType(ListView),
        const Offset(0, -200),
      );
      expect(find.text('Owner permission required.'), findsOneWidget);
      expect(find.text('Farrowed'), findsNothing);
    });

    testWidgets('unassigned sow never shows an actionable farrowing control, even with permission=true', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentUnassigned),
        canRecordFarrowing: true,
      );
      expect(find.text('Farrowed'), findsNothing);
    });

    testWidgets('another caretaker\'s sow never shows an actionable farrowing control', (tester) async {
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentOther, assignedToName: 'Maria'),
        canRecordFarrowing: true,
      );
      expect(find.text('Farrowed'), findsNothing);
    });
  });

  group('CaretakerSowDetailScreen — tasks', () {
    testWidgets('shows only tasks the backend already authorizes for this caretaker, related to this sow', (tester) async {
      final task = Task.fromJson({
        'id': 't1',
        'title': 'Clean pen',
        'description': '',
        'category': 'cleaning',
        'sowId': 's1',
        'dueDate': '2026-02-01',
        'dueTime': '09:00',
        'completed': false,
        'ownerId': 'owner-1',
        'farmId': 'farm-1',
        'assignedTo': 'c1',
      });
      await _pump(
        tester,
        sow: _sow(assignmentStatus: Sow.assignmentUnassigned),
        tasks: [task],
      );
      expect(find.text('Clean pen'), findsOneWidget);
    });

    testWidgets('shows "no related tasks" when none are visible for this sow', (tester) async {
      await _pump(tester, sow: _sow(assignmentStatus: Sow.assignmentUnassigned), tasks: []);
      expect(find.text('No tasks related to this sow.'), findsOneWidget);
    });
  });
}

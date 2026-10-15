// Sow Assignment responsibility flow — Mobile Owner-side CaretakerDetailScreen
// shows a read-only Responsibilities section (assigning a sow makes the
// caretaker responsible for its gestation monitoring and farrowing). The old
// Farrowing Permission toggle is gone: no Switch, no permission API call.
// Same MultiProvider + fake-API-subclass convention as
// caretaker_tasks_screen_test.dart.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/caretaker_detail_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/sow_controller.dart';
import 'package:mobile/state/task_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

const _caretakerJson = <String, dynamic>{
  'id': 'c1',
  'ownerId': 'owner-1',
  'email': 'maria@farm.com',
  'name': 'Maria',
  'status': 'active',
  'invitedAt': '2026-01-01T00:00:00.000Z',
  'joinedAt': '2026-01-02T00:00:00.000Z',
  'farmId': 'farm-1',
  'createdAt': '2026-01-01T00:00:00.000Z',
};

Caretaker _caretaker() => Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'name': 'Maria',
      'status': 'active',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

final _assignedSow = Sow.fromJson({
  'id': 's1',
  'tagId': 'S-001',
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

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi({required this.listResult}) : super(ApiClient(tokenProvider: _noToken));

  List<Caretaker> listResult;
  final List<bool> carePermissionCalls = [];
  final List<bool> pregnancyPermissionCalls = [];

  @override
  Future<Caretaker> setPregnancyPermission(String id, bool canDecidePregnancy) async {
    pregnancyPermissionCalls.add(canDecidePregnancy);
    final updated = Caretaker.fromJson({..._caretakerJson, 'canDecidePregnancy': canDecidePregnancy});
    listResult = [updated];
    return updated;
  }

  @override
  Future<List<Caretaker>> list() async => listResult;

  @override
  Future<Caretaker> setCarePermission(String id, bool canManageCare) async {
    carePermissionCalls.add(canManageCare);
    final updated = Caretaker.fromJson({..._caretakerJson, 'canManageCare': canManageCare});
    listResult = [updated];
    return updated;
  }
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<List<Sow>> list() async => [_assignedSow];
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<List<Breeding>> list() async => [];
}

class _FakeTaskApi extends TaskApi {
  _FakeTaskApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<List<Task>> list() async => [];

  @override
  Future<List<Task>> listCaretakerManagement() async => [];
}

Future<_FakeCaretakerApi> _pump(WidgetTester tester) async {
  final caretakerApi = _FakeCaretakerApi(listResult: [_caretaker()]);
  final caretakerController = CaretakerController(caretakerApi: caretakerApi);
  await caretakerController.load();

  final sowController = SowController(sowApi: _FakeSowApi(), breedingApi: _FakeBreedingApi());
  await sowController.load();

  final taskController = TaskController(taskApi: _FakeTaskApi(), sowApi: _FakeSowApi());
  await taskController.load();
  await taskController.loadCaretakerManagement();

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<CaretakerController>.value(value: caretakerController),
        ChangeNotifierProvider<SowController>.value(value: sowController),
        ChangeNotifierProvider<TaskController>.value(value: taskController),
      ],
      child: const MaterialApp(home: CaretakerDetailScreen(caretakerId: 'c1')),
    ),
  );
  await tester.pumpAndSettle();
  return caretakerApi;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('CaretakerDetailScreen — Responsibilities', () {
    testWidgets('explains that assigning a sow makes the caretaker responsible', (tester) async {
      await _pump(tester);
      await tester.scrollUntilVisible(find.text('Responsibilities'), 200);
      expect(find.text('Responsibilities'), findsOneWidget);
      expect(find.text('Assigning a sow makes this caretaker responsible for it.'), findsOneWidget);
      expect(find.text('Gestation Monitoring'), findsOneWidget);
      expect(find.text('Farrowing'), findsOneWidget);
      expect(find.text('Assigned sows'), findsNWidgets(2));
    });

    testWidgets('has no Farrowing Permission toggle — the switches are Care Planning and Decide Pregnancy', (tester) async {
      await _pump(tester);
      expect(find.byType(Switch), findsNWidgets(2));
      expect(find.byKey(const Key('carePlanningSwitch')), findsOneWidget);
      expect(find.byKey(const Key('decidePregnancySwitch')), findsOneWidget);
      expect(find.textContaining('Permission'), findsNothing);
      expect(find.text('Allowed'), findsNothing);
    });

    testWidgets('Care Planning: off by default; turning it on saves it', (tester) async {
      final api = await _pump(tester);
      final toggle = find.byKey(const Key('carePlanningSwitch'));
      await tester.ensureVisible(toggle);
      await tester.pumpAndSettle();
      expect(tester.widget<Switch>(toggle).value, isFalse);
      expect(tester.widget<Switch>(toggle).onChanged, isNotNull);
      expect(find.text('Care Planning'), findsOneWidget);

      await tester.tap(toggle);
      await tester.pumpAndSettle();
      expect(api.carePermissionCalls, [true]);
      expect(tester.widget<Switch>(toggle).value, isTrue);
    });

    testWidgets('says what they can do at a glance; Care Planning on updates it', (tester) async {
      await _pump(tester);
      String line() => tester.widget<Text>(find.byKey(const Key('caretakerRulesSummary'))).data!;
      expect(line(), 'Checks health any time · Marks care done · Plans care: Off · Decides pregnancy: Off');
      final toggle = find.byKey(const Key('carePlanningSwitch'));
      await tester.ensureVisible(toggle);
      await tester.pumpAndSettle();
      await tester.tap(toggle);
      await tester.pumpAndSettle();
      // Back up to the top, where the line is.
      await tester.scrollUntilVisible(find.byKey(const Key('caretakerRulesSummary')), -300);
      expect(line(), 'Checks health any time · Marks care done · Plans care: On · Decides pregnancy: Off');
    });

    testWidgets('Decide Pregnancy: off by default; turning it on saves it', (tester) async {
      final api = await _pump(tester);
      final toggle = find.byKey(const Key('decidePregnancySwitch'));
      await tester.ensureVisible(toggle);
      await tester.pumpAndSettle();
      expect(tester.widget<Switch>(toggle).value, isFalse);
      expect(find.text('Decide Pregnancy'), findsOneWidget);
      await tester.tap(toggle);
      await tester.pumpAndSettle();
      expect(api.pregnancyPermissionCalls, [true]);
      expect(tester.widget<Switch>(toggle).value, isTrue);
    });

    testWidgets('notes that Task Assignment is independent of Sow Assignment', (tester) async {
      await _pump(tester);
      await tester.scrollUntilVisible(find.textContaining('Tasks are assigned separately'), 200);
      expect(find.textContaining('Tasks are assigned separately'), findsOneWidget);
    });

    testWidgets('still lists the assigned sow', (tester) async {
      await _pump(tester);
      expect(find.text('S-001'), findsOneWidget);
    });
  });
}

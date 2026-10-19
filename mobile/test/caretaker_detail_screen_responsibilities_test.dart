// No sow assignment — Mobile Owner-side CaretakerDetailScreen shows the
// farrowings you gave them and a read-only "What {name} can do" list (no
// permission switches, no Assign Sow). Same as Web.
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

  group('CaretakerDetailScreen — what they can do', () {
    testWidgets('a read-only list — no switches, no permission calls', (tester) async {
      final api = await _pump(tester);
      final canDo = find.byKey(const Key('caretakerCanDo'));
      await tester.scrollUntilVisible(canDo, 200);
      expect(find.text('What Maria can do'), findsOneWidget);
      expect(find.text('Do the tasks you give them'), findsOneWidget);
      expect(find.text('Record heat checks from Day 18 — the ones you give them come with reminders; you confirm the pregnancy'), findsOneWidget);
      expect(find.byType(Switch), findsNothing);
      expect(api.carePermissionCalls, isEmpty);
      expect(api.pregnancyPermissionCalls, isEmpty);
    });

    testWidgets('no Farrowings tile or list — the Tasks screen cards instead; no Assign Sow', (tester) async {
      await _pump(tester);
      expect(find.byKey(const Key('farrowingsEmpty')), findsNothing);
      expect(find.text('None given'), findsNothing);
      expect(find.byKey(const Key('taskStat-completed')), findsOneWidget);
      expect(find.text('Assign Sow'), findsNothing);
      // The sow assigned in the old data is not listed as "theirs".
      expect(find.text('S-001'), findsNothing);
    });
  });
}

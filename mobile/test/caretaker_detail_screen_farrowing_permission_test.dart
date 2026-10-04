// Phase 3 (Caretaker Access redesign) — Mobile Owner-side Farrowing
// permission toggle, on CaretakerDetailScreen's Permissions section. Same
// MultiProvider + fake-API-subclass widget-test convention as
// caretaker_tasks_screen_test.dart.

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/caretaker_detail_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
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

Caretaker _caretaker({bool canRecordFarrowing = false}) => Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'name': 'Maria',
      'status': 'active',
      'canRecordFarrowing': canRecordFarrowing,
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
  Object? setFarrowingPermissionError;
  int setFarrowingPermissionCalls = 0;
  Completer<void>? pendingGate;

  @override
  Future<List<Caretaker>> list() async => listResult;

  @override
  Future<Caretaker> setFarrowingPermission(String id, bool canRecordFarrowing) async {
    setFarrowingPermissionCalls += 1;
    if (pendingGate != null) await pendingGate!.future;
    if (setFarrowingPermissionError != null) throw setFarrowingPermissionError!;
    final updated = _caretaker(canRecordFarrowing: canRecordFarrowing);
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

Future<_FakeCaretakerApi> _pump(
  WidgetTester tester, {
  bool canRecordFarrowing = false,
}) async {
  final caretakerApi = _FakeCaretakerApi(listResult: [_caretaker(canRecordFarrowing: canRecordFarrowing)]);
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

  group('CaretakerDetailScreen — Farrowing permission', () {
    testWidgets('displays Farrowing ON when canRecordFarrowing is true', (tester) async {
      await _pump(tester, canRecordFarrowing: true);
      final toggle = tester.widget<Switch>(find.byType(Switch));
      expect(toggle.value, true);
    });

    testWidgets('displays Farrowing OFF when canRecordFarrowing is false', (tester) async {
      await _pump(tester, canRecordFarrowing: false);
      final toggle = tester.widget<Switch>(find.byType(Switch));
      expect(toggle.value, false);
    });

    testWidgets('toggling ON sends canRecordFarrowing: true', (tester) async {
      final api = await _pump(tester, canRecordFarrowing: false);
      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      expect(api.setFarrowingPermissionCalls, 1);
      final toggle = tester.widget<Switch>(find.byType(Switch));
      expect(toggle.value, true);
    });

    testWidgets('toggling OFF sends canRecordFarrowing: false', (tester) async {
      final api = await _pump(tester, canRecordFarrowing: true);
      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      expect(api.setFarrowingPermissionCalls, 1);
      final toggle = tester.widget<Switch>(find.byType(Switch));
      expect(toggle.value, false);
    });

    testWidgets('a failed request restores the previous value', (tester) async {
      final api = await _pump(tester, canRecordFarrowing: false);
      api.setFarrowingPermissionError = ApiException('network error');

      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      final toggle = tester.widget<Switch>(find.byType(Switch));
      expect(toggle.value, false);
      expect(find.text('network error'), findsOneWidget);
    });

    testWidgets('does not send a duplicate request while one is pending', (tester) async {
      final api = await _pump(tester, canRecordFarrowing: false);
      api.pendingGate = Completer<void>();

      await tester.tap(find.byType(Switch));
      await tester.pump();
      await tester.tap(find.byType(Switch));
      await tester.tap(find.byType(Switch));
      await tester.pump();

      expect(api.setFarrowingPermissionCalls, 1);

      api.pendingGate!.complete();
      await tester.pumpAndSettle();
    });

    testWidgets('the assigned sow tag is unchanged after a Farrowing permission change', (tester) async {
      await _pump(tester, canRecordFarrowing: false);
      expect(find.text('S-001'), findsOneWidget);

      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      expect(find.text('S-001'), findsOneWidget);
    });

    testWidgets('does not display Assisted Farrowing as a permission', (tester) async {
      await _pump(tester);
      expect(find.textContaining('Assisted Farrowing'), findsNothing);
    });

    testWidgets('Health Assessment shows as Allowed, not a toggle', (tester) async {
      await _pump(tester);
      expect(find.text('Health Assessment'), findsOneWidget);
      expect(find.text('Allowed'), findsOneWidget);
      // Exactly one Switch on screen — Health Assessment never gets one.
      expect(find.byType(Switch), findsOneWidget);
    });
  });
}

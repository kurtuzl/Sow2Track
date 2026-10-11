// Owner Mobile — Create Task's Related Sows picker. Sows are listed as
// Assigned / Not Assigned with each one's caretaker assignment; for Health
// Monitoring the Assigned section splits into In Gestation / Open and only
// the selected caretaker's In Gestation sows can be selected. Other
// categories keep the free selection. Same rule as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/task_sow_eligibility.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/task_controller.dart';
import 'package:mobile/tasks/sheets/create_task_sheet.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker(String id, String name) => Caretaker.fromJson({
      'id': id,
      'ownerId': 'owner-1',
      'email': '$id@farm.com',
      'name': name,
      'status': 'active',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Sow _sow(String id, String tag, String? assignedTo, {String status = 'In Gestation'}) => Sow.fromJson({
      'id': id,
      'tagId': tag,
      'breed': 'Landrace',
      'weight': '',
      'status': status,
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
      'assignedTo': assignedTo,
    });

final _sows = [
  _sow('s1', 'AYUN', 'c1'), // Maria's, In Gestation
  _sow('s2', 'BELLA', 'c2'), // Juan's
  _sow('s3', 'CORA', null), // nobody's
  _sow('s4', 'DORA', 'c1', status: 'Open'), // Maria's, Open
];

class _FakeTaskApi extends TaskApi {
  _FakeTaskApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Task>> list() async => [];
  @override
  Future<List<Task>> listCaretakerManagement() async => [];
}

/// No breedings: every sow's stage falls back to her saved status.
class _NoBreedingsApi extends BreedingApi {
  _NoBreedingsApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Breeding>> list() async => const [];
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => _sows;
}

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Caretaker>> list() async => [_caretaker('c1', 'Maria Santos'), _caretaker('c2', 'Juan Cruz')];
}

Future<void> _open(WidgetTester tester) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final tasks = TaskController(taskApi: _FakeTaskApi(), sowApi: _FakeSowApi());
  await tasks.load();
  final caretakers = CaretakerController(caretakerApi: _FakeCaretakerApi());
  await caretakers.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<TaskController>.value(value: tasks),
        ChangeNotifierProvider<BreedingController>(
          create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: _NoBreedingsApi()),
        ),
        ChangeNotifierProvider<CaretakerController>.value(value: caretakers),
      ],
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(onPressed: () => openCreateTaskSheet(context), child: const Text('open')),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}

Future<void> _pick(WidgetTester tester, String current, String next) async {
  await tester.tap(find.text(current).last);
  await tester.pumpAndSettle();
  await tester.tap(find.text(next).last);
  await tester.pumpAndSettle();
}

Future<void> _openPicker(WidgetTester tester) async {
  await tester.ensureVisible(find.text('Select sows'));
  await tester.tap(find.text('Select sows'));
  await tester.pumpAndSettle();
}

Finder _row(String id) => find.byKey(Key('sowOption-$id'));
bool _disabled(WidgetTester tester, String id) =>
    find.ancestor(of: _row(id), matching: find.byType(Opacity)).evaluate().isNotEmpty ||
    find.descendant(of: _row(id), matching: find.byType(Opacity)).evaluate().isNotEmpty;
Finder _inRow(String id, String text) => find.descendant(of: _row(id), matching: find.text(text));

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('eligibility rule (same as Web)', () {
    final hm = TaskCategory.healthMonitoring;
    expect(taskSowIneligibility(_sows[0], hm, 'c1'), isNull);
    expect(taskSowIneligibility(_sows[3], hm, 'c1'), 'healthSowNotInGestation');
    expect(taskSowIneligibility(_sows[1], hm, 'c1'), 'sowNotThisCaretaker');
    expect(taskSowIneligibility(_sows[2], hm, 'c1'), 'sowNotThisCaretaker');
    expect(taskSowIneligibility(_sows[2], hm, null), isNull); // no caretaker: gestation rule only
    expect(taskSowIneligibility(_sows[3], hm, null), 'healthSowNotInGestation');
    expect(taskSowIneligibility(_sows[3], TaskCategory.cleaning, 'c1'), isNull);
  });

  testWidgets('other categories: Assigned / Not Assigned sections with each sow\'s assignment; all selectable', (tester) async {
    await _open(tester);
    await _openPicker(tester);

    expect(find.text('ASSIGNED SOWS (3)'), findsOneWidget);
    expect(find.text('NOT ASSIGNED SOWS (1)'), findsOneWidget);
    expect(_inRow('s1', 'Assigned to Maria Santos'), findsOneWidget);
    expect(_inRow('s2', 'Assigned to Juan Cruz'), findsOneWidget);
    expect(_inRow('s3', 'Not assigned'), findsOneWidget);
    expect(find.byKey(const Key('healthSowRestriction')), findsNothing);
    for (final id in ['s1', 's2', 's3', 's4']) {
      expect(_disabled(tester, id), isFalse, reason: id);
    }

    await tester.tap(find.text('Select All'));
    await tester.pump();
    expect(find.text('4 of 4 selected'), findsOneWidget);
  });

  testWidgets('Health Monitoring + caretaker: In Gestation / Open split; only their In Gestation sows selectable, with reasons', (tester) async {
    await _open(tester);
    await _pick(tester, 'General', 'Health Monitoring');
    await _pick(tester, 'Unassigned', 'Maria Santos');
    await _openPicker(tester);

    expect(find.text('ASSIGNED SOWS · IN GESTATION (2)'), findsOneWidget);
    expect(find.text('ASSIGNED SOWS · OPEN (1)'), findsOneWidget);
    expect(find.text('NOT ASSIGNED SOWS (1)'), findsOneWidget);
    expect(find.byKey(const Key('healthSowRestriction')), findsOneWidget);

    expect(_disabled(tester, 's1'), isFalse);
    for (final id in ['s2', 's3', 's4']) {
      expect(_disabled(tester, id), isTrue, reason: id);
    }
    expect(_inRow('s2', 'Not assigned to Maria Santos'), findsOneWidget);
    expect(_inRow('s3', 'Not assigned to Maria Santos'), findsOneWidget);
    expect(_inRow('s4', 'Health assessment is only available for sows in gestation.'), findsOneWidget);

    // Disabled rows can't be ticked; Select All takes only AYUN.
    await tester.tap(_row('s4'));
    await tester.pump();
    expect(find.text('0 of 4 selected'), findsOneWidget);
    await tester.tap(find.text('Select All'));
    await tester.pump();
    expect(find.text('1 of 4 selected'), findsOneWidget);
  });

  testWidgets('switching to Health Monitoring drops selected sows that are no longer allowed', (tester) async {
    await _open(tester);
    await _pick(tester, 'Unassigned', 'Maria Santos');
    await _openPicker(tester);
    await tester.tap(find.text('Select All'));
    await tester.pump();
    await tester.tap(find.text('Done · 4 selected'));
    await tester.pumpAndSettle();
    expect(find.text('4 sows selected'), findsOneWidget);

    await _pick(tester, 'General', 'Health Monitoring');
    expect(find.text('1 sow selected'), findsOneWidget); // AYUN only
  });
}

// Every everyday job is one kind — Farm Task (no General / Cleaning to pick;
// new ones are saved as general). The caretaker card's Create
// Task lists that caretaker's sows first, then the others (a farm task may
// be on any sow). Tasks / Calendar filter by kind of work: Farm tasks takes
// General, Cleaning and the old kinds. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sheets/create_task_for_caretaker_sheet.dart';
import 'package:mobile/calendar/calendar_event.dart';
import 'package:mobile/core/task_categories.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/task_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Caretaker _maria() => Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'name': 'Kurtaker',
      'status': 'active',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Sow _sow(String id, String tag, String? assignedTo) => Sow.fromJson({
      'id': id,
      'tagId': tag,
      'breed': 'Landrace',
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
      'assignedTo': assignedTo,
    });

class _FakeTaskApi extends TaskApi {
  _FakeTaskApi() : super(ApiClient(tokenProvider: _noToken));
  final List<Map<String, Object?>> creates = [];

  @override
  Future<List<Task>> list() async => [];
  @override
  Future<List<Task>> listCaretakerManagement() async => [];

  @override
  Future<Task> create({
    required String title,
    required String dueDate,
    String? description,
    String? category,
    String? dueTime,
    String? sowId,
    String? assignedTo,
    String? action,
    String? vaccinationRecordId,
  }) async {
    creates.add({'title': title, 'category': category, 'sowId': sowId, 'assignedTo': assignedTo, 'action': action});
    return Task.fromJson({
      'id': 't${creates.length}',
      'title': title,
      'category': category,
      'sowId': sowId,
      'dueDate': dueDate,
      'completed': false,
      'ownerId': 'owner-1',
      'action': action,
    });
  }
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
  Future<List<Sow>> list() async => [_sow('s1', 'AYUN', 'c1'), _sow('s2', 'BELLA', 'c2')];
}

Future<_FakeTaskApi> _open(WidgetTester tester, {Sow? healthSow}) async {
  tester.view.physicalSize = const Size(900, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final api = _FakeTaskApi();
  final controller = TaskController(taskApi: api, sowApi: _FakeSowApi());
  await controller.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<TaskController>.value(value: controller),
        ChangeNotifierProvider<BreedingController>(
          create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: _NoBreedingsApi()),
        ),
      ],
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => openCreateTaskForCaretakerSheet(context, _maria(), healthSow: healthSow),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('Caretaker card → Create Task: no kind to pick; saved as a farm task', (tester) async {
    final api = await _open(tester);
    expect(find.byKey(const Key('taskKindPicker')), findsNothing);
    expect(find.text('e.g. Weigh Sow 12, replace her ear tag'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField).first, 'Wash pen 2');
    await tester.pump();
    await tester.ensureVisible(find.text('Create Task'));
    await tester.tap(find.text('Create Task'));
    await tester.pumpAndSettle();
    expect(api.creates.single['category'], 'general');
  });

  testWidgets('which sows: any sow of the farm, one list — no "their sows" note', (tester) async {
    await _open(tester);
    await tester.ensureVisible(find.text('Select sows'));
    await tester.tap(find.text('Select sows'));
    await tester.pumpAndSettle();
    expect(find.text("Kurtaker's sows"), findsNothing);
    expect(find.text("Other sows (not Kurtaker's)"), findsNothing);
    await tester.tap(find.textContaining('BELLA', findRichText: true).last);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('taskNotTheirSow')), findsNothing);
  });

  testWidgets('several sows: one task per sow for this caretaker, same name', (tester) async {
    final api = await _open(tester);
    await tester.enterText(find.byType(TextFormField).first, 'Clean pen');
    await tester.ensureVisible(find.text('Select sows'));
    await tester.tap(find.text('Select sows'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Select All'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Done · 2 selected'));
    await tester.pumpAndSettle();
    expect(find.text('Kurtaker gets 1 task for each sow (2 tasks).'), findsOneWidget);
    await tester.ensureVisible(find.text('Create 2 tasks'));
    await tester.tap(find.text('Create 2 tasks'));
    await tester.pumpAndSettle();
    expect(api.creates.map((c) => c['sowId']), ['s1', 's2']);
    for (final c in api.creates) {
      expect(c['title'], 'Clean pen');
      expect(c['assignedTo'], 'c1');
    }
  });

  test('kind of work: Farm tasks takes General, Cleaning and the old kinds', () {
    for (final c in [TaskCategory.general, TaskCategory.cleaning, TaskCategory.feeding, TaskCategory.farrowing]) {
      expect(workKindOf(c), TaskCategory.general, reason: c.wire);
    }
    expect(workKindOf(TaskCategory.heatCheck), TaskCategory.heatCheck);
    expect(taskKindFilterOptions.map((o) => o.labelKey),
        ['allKinds', 'kindFarmTasks', 'kindHealthCheck', 'kindHeatCheck', 'navCare']);
    expect(calendarKindOptions.map((o) => o.labelKey),
        ['filterAll', 'expectedFarrowingTitle', 'kindHeatCheck', 'kindHealthCheck', 'kindCare', 'kindFarmTasks']);
    expect(calKindOf(CalCategory.cleaning), CalCategory.general);
    expect(calCategoryFromTask(TaskCategory.farrowing), CalCategory.general);
    // General, Cleaning, Feeding and old Farrowing all read as Farm Task.
    for (final c in [TaskCategory.general, TaskCategory.cleaning, TaskCategory.feeding, TaskCategory.farrowing]) {
      expect(categoryConfig(c).labelKey, 'kindFarmTask', reason: c.wire);
    }
    expect(calCategoryFromTask(TaskCategory.cleaning), CalCategory.general);
    expect(calCategoryConfig(CalCategory.general).labelKey, 'kindFarmTask');
  });
}

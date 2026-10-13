// Owner Mobile — creating a Health Assessment task through the existing
// Caretaker "Create Task" sheet (Health Monitoring only, the switch on by
// default; the sow is required and must be that caretaker's).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sheets/create_task_for_caretaker_sheet.dart';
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
      'name': 'Maria Santos',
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

Future<_FakeTaskApi> _open(WidgetTester tester) async {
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
              onPressed: () => openCreateTaskForCaretakerSheet(context, _maria()),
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

Future<void> _pickCategory(WidgetTester tester, String label) async {
  await tester.tap(find.text('General').last);
  await tester.pumpAndSettle();
  await tester.tap(find.text(label).last);
  await tester.pumpAndSettle();
}

Future<void> _pickSow(WidgetTester tester, String tag, {String from = 'Select Sow'}) async {
  await tester.tap(find.text(from).last);
  await tester.pumpAndSettle();
  await tester.tap(find.textContaining(tag).last);
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('the opt-in only appears for Health Monitoring', (tester) async {
    await _open(tester);
    expect(find.text('Health Risk Assessment task'), findsNothing);
    await _pickCategory(tester, 'Health Monitoring');
    expect(find.text('Health Risk Assessment task'), findsOneWidget);
  });

  testWidgets('the switch is on by default for Health Monitoring', (tester) async {
    await _open(tester);
    await _pickCategory(tester, 'Health Monitoring');
    expect(tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value, isTrue);
    expect(find.byKey(const Key('healthAssessmentSowSelect')), findsOneWidget);
    expect(find.text('No specific sow'), findsNothing);
  });

  testWidgets('creates a Health Assessment task for the caretaker\'s sow with a default title', (tester) async {
    final api = await _open(tester);
    await _pickCategory(tester, 'Health Monitoring');
    await _pickSow(tester, 'AYUN');
    await tester.ensureVisible(find.text('Create Task'));
    await tester.tap(find.text('Create Task'));
    await tester.pumpAndSettle();

    expect(api.creates, hasLength(1));
    expect(api.creates.single, {
      'title': 'Health Assessment - AYUN',
      'category': 'health-monitoring',
      'sowId': 's1',
      'assignedTo': 'c1',
      'action': 'health_assessment',
    });
  });

  testWidgets('offers only this caretaker\'s sows, and the sow is required', (tester) async {
    final api = await _open(tester);
    await _pickCategory(tester, 'Health Monitoring');
    await tester.tap(find.text('Select Sow').last);
    await tester.pumpAndSettle();
    expect(find.textContaining('AYUN'), findsWidgets);
    expect(find.textContaining('BELLA'), findsNothing); // another caretaker's
    await tester.tapAt(Offset.zero); // close the menu
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Create Task'));
    await tester.tap(find.text('Create Task'));
    await tester.pumpAndSettle();
    expect(api.creates, isEmpty);
  });

  testWidgets('turning the switch off: an ordinary Health Monitoring task, any sow or none', (tester) async {
    final api = await _open(tester);
    await _pickCategory(tester, 'Health Monitoring');
    await tester.tap(find.text('Health Risk Assessment task'));
    await tester.pumpAndSettle();
    expect(find.text('No specific sow'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField).first, 'Check temperature');
    await tester.ensureVisible(find.text('Create Task'));
    await tester.tap(find.text('Create Task'));
    await tester.pumpAndSettle();
    expect(api.creates, hasLength(1));
    expect(api.creates.single['action'], isNull);
  });
}

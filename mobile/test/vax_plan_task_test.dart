// Vaccination / Medication / Practice tasks — Mobile.
//   • Owner: Create Task (Caretaker card) — the Vaccination, Medication &
//     Practice category lists only her sows with planned care; a plan is
//     required, names the task and fixes the due date (or opens from a plan).
//   • Caretaker: completing such a task says it also marks the plan done.
//   • The plan card says who it's assigned to and offers "Assign to caretaker".

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sheets/create_task_for_caretaker_sheet.dart';
import 'package:mobile/caretakers/tasks/sheets/complete_task_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow_condition/vaccination/vax_record_card.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/task_controller.dart';
import 'package:mobile/state/my_task_controller.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Future<String?> _noToken() async => null;

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key]!;
  return values == null ? template : formatTranslation(template, values);
}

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

VaccinationRecord _plan({
  Map<String, Object?>? task,
  String? scheduledDate = '2026-12-04',
}) => VaccinationRecord.fromJson({
  'id': 'v1',
  'sowId': 's1',
  'breedingId': 'b1',
  'type': 'sow',
  'name': 'Mycoplasma Vaccine',
  'category': 'vaccine',
  'notes': '',
  'timingKey': '3w-bf',
  'scheduledDate': scheduledDate,
  'completed': false,
  'isAdHoc': false,
  'task': task,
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
    creates.add({
      'title': title,
      'dueDate': dueDate,
      'category': category,
      'sowId': sowId,
      'assignedTo': assignedTo,
      'action': action,
      'vaccinationRecordId': vaccinationRecordId,
    });
    return Task.fromJson({
      'id': 't${creates.length}',
      'title': title,
      'category': category,
      'sowId': sowId,
      'dueDate': dueDate,
      'completed': false,
      'ownerId': 'owner-1',
      'action': action,
      'vaccinationRecordId': vaccinationRecordId,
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
  Future<List<Sow>> list() async => [
    _sow('s1', 'AYUN', 'c1'),
    _sow('s2', 'BELLA', 'c2'),
  ];
}

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi(this.plans) : super(ApiClient(tokenProvider: _noToken));
  final List<VaccinationRecord> plans;
  final List<String?> asked = [];

  @override
  Future<List<VaccinationRecord>> list() async => const [];

  @override
  Future<List<VaccinationRecord>> linkable([String? sowId]) async {
    asked.add(sowId);
    return [
      for (final p in plans)
        if (sowId == null || p.sowId == sowId) p,
    ];
  }
}

Future<({_FakeTaskApi tasks, _FakeVaxApi vax})> _open(
  WidgetTester tester, {
  List<VaccinationRecord>? plans,
  VaccinationRecord? fromPlan,
  /// "Give to caretaker" on a plan: pick who in the sheet.
  List<Caretaker>? giveTo,
}) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final api = _FakeTaskApi();
  final vaxApi = _FakeVaxApi(plans ?? [_plan()]);
  final controller = TaskController(taskApi: api, sowApi: _FakeSowApi());
  await controller.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        ChangeNotifierProvider<TaskController>.value(value: controller),
        ChangeNotifierProvider<BreedingController>(
          create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: _NoBreedingsApi()),
        ),
        ChangeNotifierProvider<VaccinationController>.value(
          value: VaccinationController(api: vaxApi),
        ),
      ],
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => giveTo != null
                  ? openGiveCareSheet(context, caretakers: giveTo, plan: fromPlan ?? _plan())
                  : openCreateTaskForCaretakerSheet(
                      context,
                      _maria(),
                      plan: fromPlan,
                    ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return (tasks: api, vax: vaxApi);
}

Future<void> _submit(WidgetTester tester) async {
  final button = find.text(_en('createTaskForCaretaker'));
  await tester.ensureVisible(button);
  await tester.tap(button);
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('models', () {
    test('a task carries its plan', () {
      final task = Task.fromJson({
        'id': 't1',
        'title': 'Give Mycoplasma Vaccine — AYUN',
        'category': 'vaccination',
        'sowId': 's1',
        'dueDate': '2026-12-04',
        'completed': false,
        'ownerId': 'owner-1',
        'action': 'vaccination_record',
        'vaccinationRecordId': 'v1',
        'vaccinationRecord': {
          'id': 'v1',
          'name': 'Mycoplasma Vaccine',
          'category': 'vaccine',
          'type': 'sow',
          'timingKey': '3w-bf',
          'scheduledDate': '2026-12-04',
          'completed': false,
        },
      });
      expect(task.isVaccinationRecordTask, isTrue);
      expect(task.isHealthAssessment, isFalse);
      expect(task.vaccinationRecord!.name, 'Mycoplasma Vaccine');
    });

    test('a plan carries its caretaker task', () {
      final plan = _plan(
        task: {
          'id': 't1',
          'assignedTo': 'c1',
          'assigneeName': 'Maria Santos',
          'completed': false,
          'dueDate': '2026-12-04',
        },
      );
      expect(plan.task!.assigneeName, 'Maria Santos');
      expect(_plan().task, isNull);
    });
  });

  group('Owner: Vaccination, Medication & Practice task — only from a plan ("Assign to caretaker")', () {
    testWidgets('opened from a plan: category, sow and plan are fixed', (
      tester,
    ) async {
      final apis = await _open(tester, fromPlan: _plan());
      expect(find.text('Give Mycoplasma Vaccine — AYUN'), findsOneWidget);
      expect(find.byKey(const Key('vaxTaskSowLocked')), findsOneWidget);
      expect(find.byKey(const Key('vaxPlanDueDate')), findsOneWidget);
      await _submit(tester);
      expect(apis.tasks.creates.single['category'], 'vaccination');
      expect(apis.tasks.creates.single['vaccinationRecordId'], 'v1');
      expect(apis.tasks.creates.single['dueDate'], '2026-12-04');
    });
  });

  group('Give a plan to a caretaker — who is picked in the same sheet', () {
    Caretaker juan() => Caretaker.fromJson({'id': 'c2', 'ownerId': 'owner-1', 'email': 'juan@farm.com', 'name': 'Juan Cruz', 'status': 'active', 'farmId': 'farm-1'});

    testWidgets('one caretaker: already picked in the Who list — no locked box', (tester) async {
      final apis = await _open(tester, giveTo: [_maria()]);
      expect(find.text(_en('heatWhoChoose')), findsWidgets);
      expect(find.byKey(const Key('vaxTaskAssignee')), findsNothing);
      expect(find.byKey(const Key('who-me')), findsNothing); // the plan is already yours
      expect(find.descendant(of: find.byKey(const Key('who-c1')), matching: findLucide(Lucide.circleDot)), findsOneWidget);
      await _submit(tester);
      expect(apis.tasks.creates.single['assignedTo'], 'c1');
      expect(apis.tasks.creates.single['vaccinationRecordId'], 'v1');
    });

    testWidgets('several caretakers: nobody picked — Create waits until you choose', (tester) async {
      final apis = await _open(tester, giveTo: [_maria(), juan()]);
      expect(find.descendant(of: find.byKey(const Key('who-c1')), matching: findLucide(Lucide.circleDot)), findsNothing);
      expect(find.descendant(of: find.byKey(const Key('who-c2')), matching: findLucide(Lucide.circleDot)), findsNothing);
      await _submit(tester);
      expect(apis.tasks.creates, isEmpty);
      await tester.ensureVisible(find.byKey(const Key('who-c2')));
      await tester.tap(find.byKey(const Key('who-c2')));
      await tester.pumpAndSettle();
      await _submit(tester);
      expect(apis.tasks.creates.single['assignedTo'], 'c2');
    });
  });

  testWidgets(
    'Caretaker: finishing a plan task says the plan is done too, with "Add a note"',
    (tester) async {
      final task = Task.fromJson({
        'id': 't1',
        'title': 'Give Mycoplasma Vaccine — AYUN',
        'category': 'vaccination',
        'sowId': 's1',
        'dueDate': '2026-12-04',
        'completed': true,
        'ownerId': 'owner-1',
        'action': 'vaccination_record',
        'vaccinationRecordId': 'v1',
        'vaccinationRecord': {
          'id': 'v1',
          'name': 'Mycoplasma Vaccine',
          'category': 'vaccine',
          'type': 'sow',
          'timingKey': '3w-bf',
          'scheduledDate': '2026-12-04',
          'completed': true,
        },
      });
      final c = MyTaskController(
        api: MyTaskApi(ApiClient(tokenProvider: _noToken)),
        myHomeApi: MyHomeApi(ApiClient(tokenProvider: _noToken)),
      );
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
          child: MaterialApp(
            home: Builder(
              builder: (context) => Scaffold(
                body: TextButton(
                  onPressed: () => showTaskDone(context, c, task),
                  child: const Text('open'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pump();
      expect(find.text(_en('taskDoneAlsoPlan', {'name': 'Mycoplasma Vaccine'})), findsOneWidget);
      expect(find.text('Add a note'), findsOneWidget);
      // Tap it: the note sheet (Save waits for a note).
      await tester.tap(find.text('Add a note'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('taskNoteField')), findsOneWidget);
      await tester.pump(const Duration(seconds: 7));
    },
  );

  group('Plan card', () {
    Future<void> pumpCard(
      WidgetTester tester,
      VaccinationRecord record, {
      VoidCallback? onAssign,
      VoidCallback? onUnassign,
      bool awaitingFarrowing = false,
      bool asCaretaker = false,
    }) async {
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthController>.value(
          value: asCaretaker ? fakeCaretakerAuthController() : fakeAuthController(),
          child: MaterialApp(
            home: Scaffold(
              body: VaxRecordCard(
                record: record,
                busy: false,
                onComplete: () {},
                onUndo: () {},
                onEdit: () {},
                onDelete: () {},
                onAssign: onAssign,
                onUnassign: onUnassign,
                awaitingFarrowing: awaitingFarrowing,
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Mycoplasma Vaccine'));
      await tester.pumpAndSettle();
    }

    testWidgets(
      'caretaker: the plan the Owner gave them says so, and only Mark done is offered',
      (tester) async {
        await pumpCard(
          tester,
          _plan(
            task: {
              'id': 't1',
              'assignedTo': 'c1',
              'assigneeName': 'Kurtaker',
              'completed': false,
              'dueDate': '2026-12-04',
            },
          ),
          asCaretaker: true,
        );
        expect(find.textContaining('Kurtaker'), findsNothing);
        expect(find.textContaining(_en('vaxRecordAssignedToYou', {'date': ''}).split(' · ').first), findsOneWidget);
        expect(find.byKey(const Key('vaxMarkDone')), findsOneWidget);
        expect(findLucide(Lucide.pencil), findsNothing);
        expect(findLucide(Lucide.trash2), findsNothing);
        expect(find.byKey(const Key('vaxOwnerTaskLockedNote')), findsOneWidget);
      },
    );

    testWidgets('Unassign: offered on an open caretaker task, not once it is done', (tester) async {
      var unassigned = 0;
      Map<String, Object?> task(bool completed) => {
        'id': 't1',
        'assignedTo': 'c1',
        'assigneeName': 'Maria Santos',
        'completed': completed,
        'dueDate': '2026-12-04',
      };
      await pumpCard(tester, _plan(task: task(false)), onUnassign: () => unassigned++);
      await tester.tap(find.byKey(const Key('vaxUnassign')));
      expect(unassigned, 1);
      expect(find.text(_en('vaxUnassignName', {'name': 'Maria Santos'})), findsOneWidget);

      // A fresh card (not the expanded one above).
      await tester.pumpWidget(const SizedBox());
      await pumpCard(tester, _plan(task: task(true)), onUnassign: () => unassigned++);
      expect(find.byKey(const Key('vaxMarkDone')), findsOneWidget); // expanded
      expect(find.byKey(const Key('vaxUnassign')), findsNothing);
    });

    testWidgets('says who the plan is assigned to', (tester) async {
      await pumpCard(
        tester,
        _plan(
          task: {
            'id': 't1',
            'assignedTo': 'c1',
            'assigneeName': 'Maria Santos',
            'completed': false,
            'dueDate': '2026-12-04',
          },
        ),
      );
      expect(find.byKey(const Key('vaxRecordAssigned')), findsOneWidget);
      expect(find.textContaining('Maria Santos'), findsOneWidget);
      // Already assigned: no second task.
      expect(find.byKey(const Key('vaxAssignToCaretaker')), findsNothing);
    });

    testWidgets(
      '"Assign to caretaker" only for a dated, open plan with no task',
      (tester) async {
        var assigned = 0;
        await pumpCard(tester, _plan(), onAssign: () => assigned++);
        // A real label, not the raw key.
        expect(find.text('Assign to caretaker'), findsOneWidget);
        await tester.tap(find.byKey(const Key('vaxAssignToCaretaker')));
        expect(assigned, 1);

        await pumpCard(
          tester,
          _plan(scheduledDate: null),
          onAssign: () => assigned++,
          awaitingFarrowing: true,
        );
        expect(find.byKey(const Key('vaxAssignToCaretaker')), findsNothing);
      },
    );
  });
}


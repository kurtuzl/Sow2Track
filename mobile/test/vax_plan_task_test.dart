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
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';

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
              onPressed: () => openCreateTaskForCaretakerSheet(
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

Future<void> _pickCategory(WidgetTester tester, String label) async {
  await tester.tap(find.text('General').last);
  await tester.pumpAndSettle();
  await tester.tap(find.text(label).last);
  await tester.pumpAndSettle();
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

  group('Owner: Create Task (Caretaker card) — Vaccination, Medication & Practice', () {
    final category = _en('categoryVaccination');

    testWidgets(
      "lists only this caretaker's sows with planned care, then that sow's plans",
      (tester) async {
        // BELLA (c2) has a plan but isn't Maria's; AYUN is Maria's and has one.
        final apis = await _open(
          tester,
          plans: [
            _plan(),
            VaccinationRecord.fromJson({
              ..._planJson,
              'id': 'v2',
              'sowId': 's2',
            }),
          ],
        );
        await _pickCategory(tester, category);
        expect(apis.vax.asked, [null]); // the whole farm's plans
        // The plain "Related Sow" field is replaced by this one.
        expect(find.text('No specific sow'), findsNothing);
        expect(
          find.byKey(const Key('vaxPlanOption-v1')),
          findsNothing,
        ); // no sow yet
        expect(find.text(_en('vaxTaskPickPlanFirst')), findsOneWidget);

        await tester.tap(find.byKey(const Key('vaxTaskSowSelect')));
        await tester.pumpAndSettle();
        expect(find.textContaining('BELLA'), findsNothing);
        await tester.tap(find.textContaining('AYUN').last);
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('vaxPlanOption-v1')), findsOneWidget);
        expect(find.byKey(const Key('vaxTaskAssignee')), findsOneWidget);
        // A locked 'Assigned to' field under Sow, with why; the title names the caretaker, not their email.
        final assignee = find.byKey(const Key('vaxTaskAssignee'));
        expect(find.descendant(of: assignee, matching: find.text('Maria Santos')), findsOneWidget);
        expect(find.descendant(of: assignee, matching: find.text(_en('vaxTaskAssignedToHint', {'sow': 'AYUN'}))), findsOneWidget);
        expect(find.text(_en('createTaskForCaretakerTitle', {'name': 'Maria Santos'})), findsOneWidget);
        expect(find.textContaining('maria@farm.com'), findsNothing);
      },
    );

    testWidgets(
      'picking a plan names the task, fixes the due date and creates it for that plan',
      (tester) async {
        final apis = await _open(tester);
        await _pickCategory(tester, category);
        await tester.tap(find.byKey(const Key('vaxTaskSowSelect')));
        await tester.pumpAndSettle();
        await tester.tap(find.textContaining('AYUN').last);
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('vaxPlanOption-v1')));
        await tester.pumpAndSettle();

        expect(find.text('Give Mycoplasma Vaccine — AYUN'), findsOneWidget);
        expect(find.byKey(const Key('vaxPlanDueDate')), findsOneWidget);

        await _submit(tester);
        expect(apis.tasks.creates, hasLength(1));
        expect(apis.tasks.creates.single, {
          'title': 'Give Mycoplasma Vaccine — AYUN',
          'dueDate': '2026-12-04',
          'category': 'vaccination',
          'sowId': 's1',
          'assignedTo': 'c1',
          'action': 'vaccination_record',
          'vaccinationRecordId': 'v1',
        });
      },
    );

    testWidgets(
      'several plans: one task per plan, each named after it and due on its date',
      (tester) async {
        final apis = await _open(
          tester,
          plans: [
            _plan(),
            VaccinationRecord.fromJson({
              ..._planJson,
              'id': 'v2',
              'name': 'Deworming',
              'timingKey': '10d-bf',
              'scheduledDate': '2026-12-15',
            }),
            VaccinationRecord.fromJson({
              ..._planJson,
              'id': 'pig',
              'name': 'Teeth Cutting',
              'type': 'piglet',
              'timingKey': 'birth',
              'scheduledDate': null,
            }),
          ],
        );
        await _pickCategory(tester, category);
        await tester.tap(find.byKey(const Key('vaxTaskSowSelect')));
        await tester.pumpAndSettle();
        await tester.tap(find.textContaining('AYUN').last);
        await tester.pumpAndSettle();

        // Select all ticks the dated plans only.
        await tester.tap(find.byKey(const Key('vaxPlanSelectAll')));
        await tester.pumpAndSettle();
        expect(find.text(_en('vaxTaskClearAll')), findsOneWidget);
        expect(
          find.text(_en('vaxTaskTitlesFollowPlans', {'n': 2})),
          findsOneWidget,
        );
        expect(find.text(_en('vaxTaskEachOwnDate')), findsOneWidget);

        final button = find.text(_en('vaxTaskCreateN', {'n': 2}));
        await tester.ensureVisible(button);
        await tester.tap(button);
        await tester.pumpAndSettle();
        expect(apis.tasks.creates, hasLength(2));
        expect(apis.tasks.creates, [
          {
            'title': 'Give Mycoplasma Vaccine — AYUN',
            'dueDate': '2026-12-04',
            'category': 'vaccination',
            'sowId': 's1',
            'assignedTo': 'c1',
            'action': 'vaccination_record',
            'vaccinationRecordId': 'v1',
          },
          {
            'title': 'Give Deworming — AYUN',
            'dueDate': '2026-12-15',
            'category': 'vaccination',
            'sowId': 's1',
            'assignedTo': 'c1',
            'action': 'vaccination_record',
            'vaccinationRecordId': 'v2',
          },
        ]);
      },
    );

    testWidgets("can't be created without a plan", (tester) async {
      final apis = await _open(tester);
      await _pickCategory(tester, category);
      await tester.enterText(find.byType(TextFormField).first, 'Vaccinate');
      await _submit(tester);
      expect(apis.tasks.creates, isEmpty);
      expect(find.text(_en('vaxTaskChoosePlan')), findsOneWidget);
    });

    testWidgets(
      "a sow whose plans all wait for farrowing is listed but can't be picked",
      (tester) async {
        await _open(
          tester,
          plans: [
            VaccinationRecord.fromJson({
              ..._planJson,
              'type': 'piglet',
              'timingKey': 'birth',
              'scheduledDate': null,
            }),
          ],
        );
        await _pickCategory(tester, category);
        final item = tester.widget<DropdownMenuItem<String>>(
          find.byWidgetPredicate(
            (w) => w is DropdownMenuItem<String> && w.value == 's1',
            skipOffstage: false,
          ),
        );
        expect(item.enabled, isFalse);
        expect(find.byKey(const Key('vaxTaskNoneReady')), findsOneWidget);
      },
    );

    testWidgets(
      'waiting plans are greyed ("after she farrows"); overdue ones are marked',
      (tester) async {
        final apis = await _open(
          tester,
          plans: [
            VaccinationRecord.fromJson({
              ..._planJson,
              'id': 'late',
              'name': 'Dewormer',
              'scheduledDate': '2020-01-01',
            }),
            VaccinationRecord.fromJson({
              ..._planJson,
              'id': 'pig',
              'name': 'Teeth Cutting',
              'type': 'piglet',
              'timingKey': 'birth',
              'scheduledDate': null,
            }),
          ],
        );
        await _pickCategory(tester, category);
        await tester.tap(find.byKey(const Key('vaxTaskSowSelect')));
        await tester.pumpAndSettle();
        await tester.tap(find.textContaining('AYUN').last);
        await tester.pumpAndSettle();
        expect(
          find.textContaining(_en('vaxTaskAfterFarrowing')),
          findsOneWidget,
        );
        expect(
          find.text(_en('vaxTaskOverdueTag').toUpperCase()),
          findsOneWidget,
        );
        // The waiting one can't be picked.
        await tester.tap(find.byKey(const Key('vaxPlanOption-pig')));
        await tester.pumpAndSettle();
        await _submit(tester);
        expect(apis.tasks.creates, isEmpty);
        expect(find.text(_en('vaxTaskChoosePlan')), findsOneWidget);
      },
    );

    testWidgets('says so when none of her sows has planned care', (
      tester,
    ) async {
      await _open(tester, plans: const []);
      await _pickCategory(tester, category);
      expect(find.byKey(const Key('vaxTaskNoSows')), findsOneWidget);
      expect(find.text(_en('vaxTaskNoSowsForCaretaker')), findsOneWidget);
    });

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

  testWidgets(
    'Caretaker: completing a plan task says it also marks the plan done',
    (tester) async {
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
          child: MaterialApp(
            home: Builder(
              builder: (context) => Scaffold(
                body: TextButton(
                  onPressed: () => openCompleteTaskSheet(
                    context,
                    planName: 'Mycoplasma Vaccine',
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
      expect(find.byKey(const Key('vaxTaskCompleteNote')), findsOneWidget);
      expect(
        find.text(_en('vaxTaskCompleteNote', {'name': 'Mycoplasma Vaccine'})),
        findsOneWidget,
      );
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
        expect(find.byIcon(Icons.edit_rounded), findsNothing);
        expect(find.byIcon(Icons.delete_rounded), findsNothing);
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

const Map<String, Object?> _planJson = {
  'id': 'v1',
  'sowId': 's1',
  'breedingId': 'b1',
  'type': 'sow',
  'name': 'Mycoplasma Vaccine',
  'category': 'vaccine',
  'notes': '',
  'timingKey': '3w-bf',
  'scheduledDate': '2026-12-04',
  'completed': false,
  'isAdHoc': false,
};

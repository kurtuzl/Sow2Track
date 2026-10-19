// Health Assessment tasks — Caretaker Mobile.
//
//   Tasks (normal page) → circle on "Health Assessment - AYUN" → the EXISTING
//   Health Risk Assessment for AYUN opens → Submit → the task is completed
//   by that submission (taskId sent) → it shows under Completed → Undo
//   (confirm) reopens it and marks the assessment Undone → History keeps
//   everything (task, created/completed times, completed/undone trail).
// Normal tasks keep their tick-to-complete behavior.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/sow_condition/caretaker_health_screen.dart';
import 'package:mobile/caretakers/sow_condition/widgets/caretaker_condition_sow_card.dart';
import 'package:mobile/caretakers/tasks/caretaker_tasks_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/route_observer.dart';
import 'package:mobile/models/assessment_history.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_notification_api.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_notification_controller.dart';
import 'package:mobile/state/my_sow_condition_controller.dart';
import 'package:mobile/state/my_task_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';

Future<String?> _noToken() async => null;

String _inDays(int n) => dateString(parseDate(todayString())!.add(Duration(days: n)));

Caretaker _caretaker() => Caretaker.fromJson({
      'id': 'c1',
      'ownerId': 'owner-1',
      'ownerName': 'Kurt',
      'email': 'maria@farm.com',
      'name': 'Maria Santos',
      'status': 'active',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Sow _sow(String id, String tag) => Sow.fromJson({
      'id': id,
      'tagId': tag,
      'breed': 'Landrace',
      'weight': '150kg',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignedTo': 'c1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Breeding _breeding(String id, String sowId, String tag) => Breeding.fromJson({
      'id': id,
      'sowId': sowId,
      'sowNumber': tag,
      'breed': 'Landrace',
      'breedingDate': _inDays(-40),
      'gestationDays': 114,
      'expectedFarrowingDate': _inDays(74),
      'boarId': 'boar-1',
      'pregnancyStatus': 'confirmed',
      'completed': false,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
    });

Map<String, dynamic> _assessmentJson(String id, {String? taskId, String actionTaken = ''}) => {
      'id': id,
      'breedingId': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUN',
      'assessmentDate': todayString(),
      'gestationDay': 40,
      'appetite': 'normal',
      'activityLevel': 'normal',
      'movement': 'normal',
      'physicalCondition': 'no-concern',
      'behavior': 'normal',
      'otherSigns': 'none',
      'notes': '',
      'photos': const [],
      'riskLevel': 'low',
      'riskIndicators': const [],
      'recommendation': 'Keep going.',
      'actionTaken': actionTaken,
      'submittedBy': 'ct-uid-1',
      'submittedByName': 'Maria Santos',
      'ownerId': 'owner-1',
      'createdAt': '2026-10-08T06:35:00.000Z',
      'taskId': taskId,
    };

Task _task({
  String id = 't1',
  String title = 'Health Assessment - AYUN',
  String category = 'health-monitoring',
  String? action = 'health_assessment',
  bool completed = false,
}) =>
    Task.fromJson({
      'id': id,
      'title': title,
      'description': '',
      'category': category,
      'sowId': 's1',
      'dueDate': todayString(),
      'dueTime': '14:00',
      'completed': completed,
      'completedAt': completed ? '2026-10-08T06:35:00.000Z' : null,
      'completedBy': completed ? 'ct-uid-1' : null,
      'completedByName': completed ? 'Maria Santos' : null,
      'completedByRole': completed ? 'caretaker' : null,
      'ownerId': 'owner-1',
      'farmId': 'farm-1',
      'assignedTo': 'c1',
      'createdBy': 'owner-1',
      'createdByRole': 'owner',
      'createdAt': '2026-10-08T05:00:00.000Z',
      'action': action,
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<Caretaker> fetchMine() async => _caretaker();
}

class _FakeMyNotificationApi extends MyNotificationApi {
  _FakeMyNotificationApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async =>
      (notifications: <AppNotification>[], unreadCount: 0);
}

/// Plays the backend's task side: a Health Assessment task is never ticked;
/// the assessment submission (MyHomeApi below) completes it.
class _FakeMyTaskApi extends MyTaskApi {
  _FakeMyTaskApi(this.tasks) : super(ApiClient(tokenProvider: _noToken));
  List<Task> tasks;
  final List<String> completed = [];
  final List<String> reopened = [];

  @override
  Future<List<Task>> list() async => tasks;

  @override
  Future<Task> complete(String id, {String? completionNotes}) async {
    completed.add(id);
    final done = tasks.firstWhere((t) => t.id == id);
    final updated = _task(id: done.id, title: done.title, category: done.category.wire, action: done.action, completed: true);
    tasks = [for (final t in tasks) t.id == id ? updated : t];
    return updated;
  }

  @override
  Future<Task> reopen(String id) async {
    reopened.add(id);
    final t0 = tasks.firstWhere((t) => t.id == id);
    final updated = _task(id: t0.id, title: t0.title, category: t0.category.wire, action: t0.action);
    tasks = [for (final t in tasks) t.id == id ? updated : t];
    return updated;
  }
}

class _FakeMyHomeApi extends MyHomeApi {
  _FakeMyHomeApi(this.tasks) : super(ApiClient(tokenProvider: _noToken));
  final _FakeMyTaskApi tasks;
  List<HealthAssessment> assessments = [];
  List<AssessmentHistoryEntry> history = [];
  final List<String?> submittedTaskIds = [];
  final List<String?> submittedActions = [];
  final List<String?> updatedActions = [];
  final List<String> updatedIds = [];

  @override
  Future<List<Sow>> mySows() async => [_sow('s1', 'AYUN'), _sow('s2', 'BELLA')];
  @override
  Future<List<Breeding>> myBreedings() async => [_breeding('b1', 's1', 'AYUN'), _breeding('b2', 's2', 'BELLA')];
  @override
  Future<List<HealthAssessment>> myHealthAssessments() async => assessments;
  @override
  Future<List<AssessmentHistoryEntry>> myAssessmentHistory(String breedingId) async => history;

  @override
  Future<HealthAssessment> createMyAssessment({
    required String breedingId,
    required String appetite,
    required String activityLevel,
    required String movement,
    required String physicalCondition,
    required String behavior,
    required String otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
    String? taskId,
  }) async {
    submittedTaskIds.add(taskId);
    submittedActions.add(actionTaken);
    // A NEW record; any earlier assessment of the sow stays as it was.
    // Stamped late today (not "now") so it's always after the 8:00 AM
    // "previous assessment" fixture, whatever time the tests run.
    final now = DateTime.now();
    final saved = HealthAssessment.fromJson({
      ..._assessmentJson('new-${submittedTaskIds.length}', taskId: taskId, actionTaken: actionTaken ?? ''),
      'createdAt': DateTime(now.year, now.month, now.day, 23, 59).toUtc().toIso8601String(),
    });
    assessments = [...assessments, saved];
    // Server-side, same transaction: the task is completed by this save.
    if (taskId != null) {
      tasks.tasks = [
        for (final t in tasks.tasks)
          t.id == taskId ? _task(id: t.id, title: t.title, action: t.action, completed: true) : t,
      ];
    }
    return saved;
  }

  /// Health Assessment v2 — same server behaviour as above.
  @override
  Future<HealthAssessment> createMyAssessmentV2({
    required String sowId,
    required Map<String, dynamic> answers,
    String? notes,
    List<String>? photos,
    String? taskId,
  }) =>
      createMyAssessment(
        breedingId: '',
        appetite: '',
        activityLevel: '',
        movement: '',
        physicalCondition: '',
        behavior: '',
        otherSigns: '',
        taskId: taskId,
      );

  @override
  Future<List<AssessmentHistoryEntry>> myHistoryForSow(String sowId) async => history;

  @override
  Future<HealthAssessment> updateMyAssessment(
    String id, {
    String? appetite,
    String? activityLevel,
    String? movement,
    String? physicalCondition,
    String? behavior,
    String? otherSigns,
    String? notes,
    List<String>? photos,
    String? actionTaken,
  }) async {
    updatedIds.add(id);
    updatedActions.add(actionTaken);
    final current = assessments.firstWhere((a) => a.id == id);
    if (actionTaken == null) return current;
    // Server-side: saved + timestamped; nothing else about it changes.
    final updated = HealthAssessment.fromJson({
      ..._assessmentJson(id, taskId: current.taskId, actionTaken: actionTaken),
      'createdAt': current.createdAt?.toIso8601String(),
      'actionTakenBy': 'Maria Santos • Caretaker',
      'actionTakenAt': DateTime.now().toUtc().toIso8601String(),
    });
    assessments = [for (final a in assessments) a.id == id ? updated : a];
    return updated;
  }
}

class _Harness {
  _Harness(this.tasks, this.home, this.taskController);
  final _FakeMyTaskApi tasks;
  final _FakeMyHomeApi home;
  final MyTaskController taskController;
}

Future<_Harness> _pump(WidgetTester tester, Widget screen, {List<Task>? tasks}) async {
  tester.view.physicalSize = const Size(900, 3200);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);

  final taskApi = _FakeMyTaskApi(tasks ?? [_task()]);
  final home = _FakeMyHomeApi(taskApi);
  final myCaretaker = MyCaretakerController(api: _FakeMyCaretakerApi());
  await myCaretaker.load();
  final taskController = MyTaskController(api: taskApi, myHomeApi: home);

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        // Signed in as the caretaker who made the checks (Maria Santos).
        ChangeNotifierProvider<AuthController>.value(value: fakeCaretakerAuthController(uid: 'ct-uid-1')),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretaker),
        ChangeNotifierProvider<MyTaskController>.value(value: taskController),
        ChangeNotifierProvider<MySowConditionController>.value(value: MySowConditionController(api: home)),
        ChangeNotifierProvider<MyNotificationController>.value(
            value: MyNotificationController(api: _FakeMyNotificationApi())),
        ChangeNotifierProvider<VaccinationController>.value(
            value: VaccinationController(api: VaccinationRecordApi(ApiClient(tokenProvider: _noToken)))),
        ChangeNotifierProvider<MyVaccinationController>.value(
            value: MyVaccinationController(api: VaccinationRecordApi.mine(ApiClient(tokenProvider: _noToken)))),
      ],
      child: MaterialApp(navigatorObservers: [caretakerRouteObserver], home: screen),
    ),
  );
  await _settle(tester);
  return _Harness(taskApi, home, taskController);
}

Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _tapCircle(WidgetTester tester, String title) async {
  final card = find.ancestor(of: find.text(title), matching: find.byType(Row)).last;
  final circle = find.descendant(
    of: card,
    matching: find.byWidgetPredicate(
      (w) => w is LucideIcon && (w.glyph == Lucide.circle || w.glyph == Lucide.circleCheck),
    ),
  );
  await tester.tap(circle.first);
  await _settle(tester);
}

Finder _inSheet(Finder f) => find.descendant(of: find.byType(BottomSheet), matching: f);

/// Answers the existing checklist with all-normal values and taps Submit —
/// Action Taken isn't part of the form (it's added from View Assessment).
Future<void> _submitAllNormal(WidgetTester tester) async {
  await _answerAllNormal(tester);
  await _tapSubmit(tester);
}

Future<void> _tapSubmit(WidgetTester tester) async {
  final submit = _inSheet(find.text('Submit Assessment'));
  await tester.ensureVisible(submit);
  await tester.pump();
  await tester.tap(submit);
  await _settle(tester);
}

ElevatedButton _submitButton(WidgetTester tester) =>
    tester.widget<ElevatedButton>(find.ancestor(of: _inSheet(find.text('Submit Assessment')), matching: find.byType(ElevatedButton)));

/// Answers the Health Assessment checklist with all-normal values (the
/// stage-only section too, whichever it is).
Future<void> _answerAllNormal(WidgetTester tester) async {
  Future<void> pick(String key) async {
    final f = find.byKey(Key(key));
    await tester.ensureVisible(f);
    await tester.pump();
    await tester.tap(f);
    await tester.pump();
  }

  for (final key in const [
    'opt-appetite-normal',
    'opt-activityLevel-normal',
    'opt-movement-normal',
    'opt-bodyCondition-good',
    'opt-bodySigns-none',
    'opt-behavior-normal',
  ]) {
    await pick(key);
  }
  for (final key in const ['opt-pregnancySigns-none', 'opt-udderSigns-none']) {
    if (find.byKey(Key(key)).evaluate().isNotEmpty) await pick(key);
  }
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('a Health Assessment task appears in the normal Tasks list, with a "Do health assessment" cue', (tester) async {
    await _pump(tester, const CaretakerTasksScreen(), tasks: [_task(), _task(id: 't2', title: 'Clean pen', category: 'cleaning', action: null)]);

    expect(find.text('Health Assessment - AYUN'), findsOneWidget);
    expect(find.text('Clean pen'), findsOneWidget);
    expect(find.text('Health Assessment'), findsWidgets);
    expect(find.text('Do health assessment'), findsOneWidget); // only on the HA task
  });

  testWidgets('tapping its circle opens the EXISTING assessment for the correct sow — never ticks it', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen());
    await _tapCircle(tester, 'Health Assessment - AYUN');

    final screen = tester.widget<CaretakerHealthScreen>(find.byType(CaretakerHealthScreen));
    expect(screen.task?.id, 't1');
    // Existing assessment sheet, for AYUN (header "AYUN · Gestation Day …").
    expect(find.textContaining('AYUN · '), findsWidgets);
    expect(find.text('Submit Assessment'), findsOneWidget);
    expect(h.tasks.completed, isEmpty);
  });

  testWidgets('the assessment sheet shows the task it belongs to: title, due, assigned by, Pending', (tester) async {
    await _pump(tester, const CaretakerTasksScreen());
    await _tapCircle(tester, 'Health Assessment - AYUN');

    final strip = _inSheet(find.byKey(const Key('assessmentTaskContext')));
    expect(strip, findsOneWidget);
    Finder inStrip(String text) => find.descendant(of: strip, matching: find.text(text));
    expect(inStrip('Task: Health Assessment - AYUN'), findsOneWidget);
    expect(inStrip('Due'), findsOneWidget);
    expect(inStrip('${formatDate(todayString())} · 2:00 PM'), findsOneWidget);
    expect(inStrip('Assigned by'), findsOneWidget);
    expect(inStrip('Kurt'), findsOneWidget);
    expect(inStrip('Status'), findsOneWidget);
    expect(inStrip('Pending'), findsOneWidget);
  });

  testWidgets('the form has no Action Taken: a live result preview, then Submit (enabled without it)', (tester) async {
    await _pump(tester, const CaretakerTasksScreen());
    await _tapCircle(tester, 'Health Assessment - AYUN');
    expect(_submitButton(tester).onPressed, isNull); // questions not answered yet
    await _answerAllNormal(tester);

    expect(_inSheet(find.byKey(const Key('assessmentRiskPreview'))), findsOneWidget);
    expect(_inSheet(find.byKey(const Key('assessmentActionTaken'))), findsNothing);
    expect(_inSheet(find.textContaining('Action Taken')), findsNothing);
    expect(_submitButton(tester).onPressed, isNotNull);
  });

  testWidgets('ONE submit without Action Taken saves the assessment and completes the task', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen());
    await _tapCircle(tester, 'Health Assessment - AYUN');
    await _submitAllNormal(tester);

    expect(h.home.submittedTaskIds, ['t1']);
    expect(h.home.submittedActions, [null]); // not part of the submission
    expect(h.taskController.completedTasks.map((t) => t.id), ['t1']);
    final banner = _inSheet(find.byKey(const Key('taskCompletedBanner')));
    expect(find.descendant(of: banner, matching: find.text('Health Assessment Completed')), findsOneWidget);
    expect(find.descendant(of: banner, matching: find.text('Task Completed: Health Assessment - AYUN')), findsOneWidget);
    expect(find.descendant(of: banner, matching: find.textContaining('Completed by: ')), findsOneWidget);
  });

  testWidgets('a normal (non-task) assessment: no task strip, submits without Action Taken, no task touched', (tester) async {
    final h = await _pump(tester, const CaretakerHealthScreen(), tasks: const []);
    await tester.tap(find.text('Start Assessment').first);
    await _settle(tester);
    expect(_inSheet(find.byKey(const Key('assessmentTaskContext'))), findsNothing);
    await _submitAllNormal(tester);
    expect(h.home.submittedTaskIds, [null]);
    expect(h.home.submittedActions, [null]);
    expect(_inSheet(find.byKey(const Key('taskCompletedBanner'))), findsNothing);
  });

  testWidgets('submitting the assessment completes the task (taskId sent) → it shows under Completed', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen());
    await _tapCircle(tester, 'Health Assessment - AYUN');
    await _submitAllNormal(tester);

    expect(h.home.submittedTaskIds, ['t1']);
    expect(h.tasks.completed, isEmpty); // never ticked — the assessment completed it
    expect(h.taskController.completedTasks.map((t) => t.id), ['t1']);

    // Back on Tasks: under Completed, not Active.
    await tester.tap(find.text('Done'));
    await _settle(tester);
    Navigator.of(tester.element(find.byType(CaretakerHealthScreen))).pop();
    await _settle(tester);
    expect(find.text('Health Assessment - AYUN'), findsNothing); // gone from All (active)
    await tester.tap(find.text('Completed').first);
    await _settle(tester);
    expect(find.text('Health Assessment - AYUN'), findsOneWidget);
  });

  testWidgets('Undo on the completed task asks first, then reopens it (assessment undone server-side)', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen(), tasks: [_task(completed: true)]);
    await tester.tap(find.text('Completed').first);
    await _settle(tester);
    await _tapCircle(tester, 'Health Assessment - AYUN');

    expect(find.text('Undo this Health Assessment task?'), findsOneWidget);
    await tester.tap(find.widgetWithText(ElevatedButton, 'Undo'));
    await _settle(tester);

    expect(h.tasks.reopened, ['t1']);
    expect(h.taskController.activeTasks.map((t) => t.id), ['t1']);
  });

  testWidgets('re-completion: the reopened task opens the same sow again and completes again', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen());
    await _tapCircle(tester, 'Health Assessment - AYUN');
    await _submitAllNormal(tester);
    expect(h.taskController.completedTasks.map((t) => t.id), ['t1']);

    await h.taskController.reopen('t1'); // Undo
    expect(h.taskController.activeTasks.map((t) => t.id), ['t1']);
    await tester.tap(find.text('Done'));
    await _settle(tester);
    Navigator.of(tester.element(find.byType(CaretakerHealthScreen))).pop();
    await _settle(tester);

    await _tapCircle(tester, 'Health Assessment - AYUN');
    await _submitAllNormal(tester); // a NEW assessment; Action Taken can be added afterwards
    expect(h.home.submittedTaskIds, ['t1', 't1']);
    expect(h.home.submittedActions, [null, null]);
    expect(h.taskController.completedTasks.map((t) => t.id), ['t1']);
  });

  testWidgets('normal tasks are unchanged: the circle opens the completion notes sheet and ticks it', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen(), tasks: [_task(id: 't2', title: 'Clean pen', category: 'cleaning', action: null)]);
    await _tapCircle(tester, 'Clean pen');
    expect(find.byType(CaretakerHealthScreen), findsNothing);
    // Existing completion-notes sheet → confirm.
    final confirm = find.text('Mark as Complete');
    expect(confirm, findsOneWidget);
    await tester.tap(confirm);
    await _settle(tester);
    expect(h.tasks.completed, ['t2']);
  });

  testWidgets('History (existing UI): task, assigned by/assigned, completed by/at, Undone kept read-only, full trail; editing never reopens the task', (tester) async {
    final h = await _pump(tester, const CaretakerHealthScreen(), tasks: [_task(completed: true)]);
    final current = AssessmentHistoryEntry.fromJson({
      ..._assessmentJson('a2', taskId: 't1'),
      'createdAt': '2026-10-08T09:10:00.000Z',
      'completedAt': '2026-10-08T09:10:00.000Z',
      'completedByName': 'Maria Santos',
      'undone': false,
      'task': {
        'id': 't1',
        'title': 'Health Assessment - AYUN',
        'createdAt': '2026-10-08T05:00:00.000Z',
        'createdByName': 'Kurt',
        'assignedToName': 'Maria Santos',
      },
      'activities': [
        {'action': 'completed', 'actorName': 'Maria Santos', 'at': '2026-10-08T09:10:00.000Z'},
      ],
    });
    final undone = AssessmentHistoryEntry.fromJson({
      ..._assessmentJson('a1', taskId: 't1'),
      'assessmentDate': _inDays(-1),
      'completedAt': '2026-10-08T06:35:00.000Z',
      'completedByName': 'Maria Santos',
      'undone': true,
      'undoneAt': '2026-10-08T08:20:00.000Z',
      'undoneByName': 'Maria Santos',
      'task': {
        'id': 't1',
        'title': 'Health Assessment - AYUN',
        'createdAt': '2026-10-08T05:00:00.000Z',
        'createdByName': 'Kurt',
        'assignedToName': 'Maria Santos',
      },
      'activities': [
        {'action': 'completed', 'actorName': 'Maria Santos', 'at': '2026-10-08T06:35:00.000Z'},
        {'action': 'undone', 'actorName': 'Maria Santos', 'at': '2026-10-08T08:20:00.000Z'},
      ],
    });
    h.home.assessments = [current.assessment];
    h.home.history = [current, undone];
    await tester.pump();
    await context(tester).read<MySowConditionController>().load(silent: true);
    await _settle(tester);

    await tester.tap(find.text('History').first);
    await _settle(tester);
    expect(find.text('Undone'), findsOneWidget); // undone one kept, flagged

    // Current (task-completed) assessment.
    await tester.tap(find.text(formatDate(todayString())).last);
    await _settle(tester);
    expect(find.text('Task: Health Assessment - AYUN'), findsOneWidget);
    expect(find.text('Assigned by'), findsOneWidget);
    expect(find.text('Kurt'), findsOneWidget);
    expect(find.text('Assigned'), findsOneWidget);
    expect(find.text('Completed by'), findsOneWidget);
    expect(find.textContaining('Health Assessment Completed · Maria Santos'), findsOneWidget);

    // Editing it never reopens the task.
    await tester.tap(find.text('Edit Assessment'));
    await _settle(tester);
    await tester.tap(find.text('Save Changes'));
    await _settle(tester);
    expect(h.home.updatedIds, ['a2']);
    expect(h.tasks.reopened, isEmpty);

    // The undone one: who/when, read-only, trail keeps "Completed" then "Undone".
    await tester.tap(find.text(formatDate(_inDays(-1))));
    await _settle(tester);
    expect(find.textContaining('Undone by Maria Santos'), findsOneWidget);
    expect(find.textContaining('Health Assessment Undone · Maria Santos'), findsOneWidget);
    expect(find.textContaining('Health Assessment Completed · Maria Santos'), findsWidgets);
  });

  testWidgets('View Assessment of an assessment the Owner submitted: "Assessed By: Owner · Kurt"', (tester) async {
    final h = await _pump(tester, const CaretakerHealthScreen(), tasks: const []);
    final byOwner = HealthAssessment.fromJson({
      ..._assessmentJson('a5'),
      'submittedBy': 'owner-1',
      'submittedByName': 'Kurt',
    });
    h.home.assessments = [byOwner];
    await context(tester).read<MySowConditionController>().load(silent: true);
    await _settle(tester);
    await tester.tap(find.text('View Assessment').first);
    await _settle(tester);
    expect(_inSheet(find.text('Assessed by: Owner · Kurt')), findsOneWidget);
  });

  testWidgets('View Assessment shows the task + who completed it; editing Action Taken never reopens the task', (tester) async {
    final h = await _pump(tester, const CaretakerHealthScreen(), tasks: [_task(completed: true)]);
    final entry = AssessmentHistoryEntry.fromJson({
      ..._assessmentJson('a2', taskId: 't1', actionTaken: 'Checked temperature.'),
      // Written by this caretaker — theirs to change.
      'actionTakenByUid': 'ct-uid-1',
      'completedAt': '2026-10-08T07:35:00.000Z',
      'completedByName': 'Maria Santos',
      'undone': false,
      'task': {
        'id': 't1',
        'title': 'Health Assessment - AYUN',
        'createdAt': '2026-10-08T05:00:00.000Z',
        'createdByName': 'Kurt',
        'assignedToName': 'Maria Santos',
      },
      'activities': const [],
    });
    h.home.assessments = [entry.assessment];
    h.home.history = [entry];
    await context(tester).read<MySowConditionController>().load(silent: true);
    await _settle(tester);

    await tester.tap(find.text('View Assessment').first);
    await _settle(tester);
    final strip = _inSheet(find.byKey(const Key('assessmentTaskContext')));
    // A quiet "From task" line: who assigned it; who did it is the hero.
    expect(find.descendant(of: strip, matching: find.text('From task: Health Assessment - AYUN')), findsOneWidget);
    expect(find.descendant(of: strip, matching: find.textContaining('Assigned by Kurt · Created ')), findsOneWidget);
    expect(find.descendant(of: strip, matching: find.textContaining('Completed by')), findsNothing);
    expect(_inSheet(find.text('Checked temperature.')), findsOneWidget);

    // Edit Action Taken → saved on the assessment; the task stays completed.
    final edit = _inSheet(findLucide(Lucide.pencil));
    await tester.ensureVisible(edit.first);
    await tester.tap(edit.first);
    await tester.pump();
    await tester.enterText(_inSheet(find.byType(TextField)).first, 'Checked temperature and informed the Owner.');
    await tester.pump();
    final save = _inSheet(find.text('Save'));
    await tester.ensureVisible(save.first);
    await tester.tap(save.first);
    await _settle(tester);
    expect(h.home.updatedActions, ['Checked temperature and informed the Owner.']);
    expect(h.tasks.reopened, isEmpty);
    expect(h.tasks.tasks.single.completed, isTrue);
  });

  testWidgets('View Assessment without Action Taken: "Not recorded yet" → Add Action Taken → saved and shown; task stays completed', (tester) async {
    final h = await _pump(tester, const CaretakerHealthScreen(), tasks: [_task(completed: true)]);
    final completedAt = h.tasks.tasks.single.completedAt;
    final entry = AssessmentHistoryEntry.fromJson({
      ..._assessmentJson('a2', taskId: 't1'),
      // Needs Attention: Action Taken is a follow-up to record.
      'riskLevel': 'high',
      'completedAt': '2026-10-08T07:35:00.000Z',
      'completedByName': 'Maria Santos',
      'undone': false,
      'task': {'id': 't1', 'title': 'Health Assessment - AYUN', 'createdByName': 'Kurt', 'assignedToName': 'Maria Santos'},
      'activities': const [],
    });
    h.home.assessments = [entry.assessment];
    h.home.history = [entry];
    await context(tester).read<MySowConditionController>().load(silent: true);
    await _settle(tester);

    await tester.tap(find.text('View Assessment').first);
    await _settle(tester);
    // An optional follow-up — no open field, no error.
    expect(_inSheet(find.textContaining('Not recorded yet', findRichText: true)), findsOneWidget);
    expect(_inSheet(find.byType(TextField)), findsNothing);
    final add = _inSheet(find.text('Record action'));
    await tester.ensureVisible(add);
    await tester.tap(add);
    await tester.pump();

    await tester.enterText(_inSheet(find.byType(TextField)).first, 'Checked temperature and continued monitoring.');
    await tester.pump();
    final save = _inSheet(find.text('Save'));
    await tester.ensureVisible(save.first);
    await tester.tap(save.first);
    await _settle(tester);

    expect(h.home.updatedActions, ['Checked temperature and continued monitoring.']);
    expect(_inSheet(find.text('Checked temperature and continued monitoring.')), findsOneWidget);
    expect(_inSheet(find.textContaining(' · Today · ')), findsOneWidget);
    expect(_inSheet(find.textContaining('Not recorded yet', findRichText: true)), findsNothing);
    // The task: still completed, completion time untouched.
    expect(h.tasks.reopened, isEmpty);
    expect(h.tasks.tasks.single.completed, isTrue);
    expect(h.tasks.tasks.single.completedAt, completedAt);
  });

  // ── Pending task on the sow card (Health opened normally) ───────────────

  Finder card(String sowId) => find.byKey(Key('conditionCard-$sowId'));
  Finder cardStrip(String sowId, String taskId) =>
      find.descendant(of: card(sowId), matching: find.byKey(Key('healthTaskIndicator-$taskId')));
  Finder anyIndicator(String sowId) => find.descendant(
        of: card(sowId),
        matching: find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key! as ValueKey<String>).value.startsWith('healthTaskIndicator-')),
      );

  testWidgets('Health opened normally (no task/deep link): the sow card shows a compact task indicator near its actions', (tester) async {
    await _pump(tester, const CaretakerHealthScreen());
    await _settle(tester);

    expect(cardStrip('s1', 't1'), findsOneWidget);
    Finder inStrip(String text) => find.descendant(of: cardStrip('s1', 't1'), matching: find.text(text));
    expect(inStrip('Health Assessment Task'), findsOneWidget);
    expect(inStrip('Due: ${formatDate(todayString())} · 2:00 PM'), findsOneWidget);
    expect(inStrip('Pending'), findsOneWidget);
    expect(find.descendant(of: cardStrip('s1', 't1'), matching: findLucide(Lucide.clipboardList)), findsOneWidget);
    // Just above the assessment actions.
    final indicatorY = tester.getTopLeft(cardStrip('s1', 't1')).dy;
    final assessY = tester.getTopLeft(find.descendant(of: card('s1'), matching: find.text('Start Assessment'))).dy;
    final viewY = tester.getTopLeft(find.descendant(of: card('s1'), matching: find.text('View Assessment'))).dy;
    // The main action first, View / History under it.
    expect(indicatorY < assessY && assessY < viewY, isTrue);
    // Shown once per card (no second strip at the top).
    expect(find.descendant(of: card('s1'), matching: find.byType(HealthTaskStrip)), findsNothing);
    // BELLA has no pending task → nothing.
    expect(anyIndicator('s2'), findsNothing);
  });

  testWidgets('tapping the card indicator opens the assessment for THAT task; submitting completes it and the strip goes away', (tester) async {
    final h = await _pump(tester, const CaretakerHealthScreen());
    await _settle(tester);
    await tester.tap(cardStrip('s1', 't1'));
    await _settle(tester);

    expect(_inSheet(find.byKey(const Key('assessmentTaskContext'))), findsOneWidget);
    expect(_inSheet(find.text('Task: Health Assessment - AYUN')), findsOneWidget);
    expect(h.home.submittedTaskIds, isEmpty); // opening saves nothing

    await _submitAllNormal(tester);
    expect(h.home.submittedTaskIds, ['t1']); // one assessment, completing t1
    expect(h.tasks.completed, isEmpty); // never ticked separately
    await tester.tap(find.text('Done'));
    await _settle(tester);
    expect(cardStrip('s1', 't1'), findsNothing);
  });

  testWidgets("the card's own Assess button also completes the sow's pending task", (tester) async {
    final h = await _pump(tester, const CaretakerHealthScreen());
    await _settle(tester);
    final assess = find.descendant(of: card('s1'), matching: find.text('Start Assessment'));
    await tester.ensureVisible(assess);
    await tester.tap(assess);
    await _settle(tester);
    expect(_inSheet(find.byKey(const Key('assessmentTaskContext'))), findsOneWidget);
    await _submitAllNormal(tester);
    expect(h.home.submittedTaskIds, ['t1']);
  });

  testWidgets('no indicator for a completed task, or for a non-assessment Health Monitoring task', (tester) async {
    await _pump(tester, const CaretakerHealthScreen(), tasks: [
      _task(completed: true),
      _task(id: 't2', title: 'Check water', action: null),
    ]);
    await _settle(tester);
    expect(anyIndicator('s1'), findsNothing);
    expect(find.byType(HealthTaskStrip), findsNothing);
  });

  testWidgets('deep link (Tasks/Notifications) keeps its banner and auto-open; the card does not repeat it', (tester) async {
    await _pump(tester, CaretakerHealthScreen(task: _task()));
    await _settle(tester);
    expect(_inSheet(find.byKey(const Key('assessmentTaskContext'))), findsOneWidget); // auto-opened as before
    await tester.tap(findLucide(Lucide.x).last);
    await _settle(tester);
    expect(find.byKey(const Key('healthTaskStrip-t1')), findsOneWidget); // the banner above the card
    expect(cardStrip('s1', 't1'), findsNothing);
  });

  // ── Previous assessment vs. the NEW task-requested one ──────────────────

  HealthAssessment previousToday() {
    final now = DateTime.now();
    return HealthAssessment.fromJson({
      ..._assessmentJson('prev', actionTaken: 'Routine check.'),
      'createdAt': DateTime(now.year, now.month, now.day, 8).toUtc().toIso8601String(),
    });
  }

  Finder strip() => _inSheet(find.byKey(const Key('assessmentTaskContext')));
  Finder inStrip(String text) => find.descendant(of: strip(), matching: find.text(text));

  testWidgets('no previous assessment: the task strip just says a new assessment is required', (tester) async {
    await _pump(tester, const CaretakerTasksScreen());
    await _tapCircle(tester, 'Health Assessment - AYUN');
    expect(inStrip('New assessment required for this task.'), findsOneWidget);
    expect(inStrip('Previous assessment'), findsNothing);
  });

  testWidgets('a previous assessment today is shown as reference only — the form starts empty and the task stays pending', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen());
    h.home.assessments = [previousToday()];
    await _tapCircle(tester, 'Health Assessment - AYUN');

    expect(inStrip('Previous assessment'), findsOneWidget);
    expect(inStrip('Today · 8:00 AM'), findsOneWidget);
    expect(inStrip('New assessment required for this task.'), findsOneWidget);

    // A NEW assessment: nothing carried over from the previous one.
    expect(_inSheet(find.byKey(const Key('assessmentRiskPreview'))), findsNothing);
    expect(_submitButton(tester).onPressed, isNull);
    expect(_inSheet(find.text('Routine check.')), findsNothing);

    // The previous assessment doesn't complete the task; nothing was saved by opening it.
    expect(h.home.submittedTaskIds, isEmpty);
    expect(h.taskController.activeTasks.map((t) => t.id), ['t1']);
  });

  testWidgets('submitting completes the task; the new assessment becomes the latest and the previous one stays', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen());
    h.home.assessments = [previousToday()];
    await _tapCircle(tester, 'Health Assessment - AYUN');
    await _submitAllNormal(tester);

    expect(h.home.submittedTaskIds, ['t1']);
    expect(h.taskController.completedTasks.map((t) => t.id), ['t1']);
    final rows = context(tester).read<MySowConditionController>().assessmentsForBreeding('b1');
    expect(rows.map((a) => a.id), ['new-1', 'prev']); // same day — newest submission first
    expect(rows.first.taskId, 't1');
  });

  testWidgets('an undone previous assessment is not treated as current — no "Previous assessment" shown', (tester) async {
    final h = await _pump(tester, const CaretakerTasksScreen());
    // Undone assessments never come back in the current list (server-side
    // filter); they only live in History.
    h.home.assessments = [];
    h.home.history = [
      AssessmentHistoryEntry.fromJson({
        ..._assessmentJson('undone-1', taskId: 't0'),
        'undone': true,
        'undoneAt': '2026-10-08T00:20:00.000Z',
        'undoneByName': 'Maria Santos',
        'activities': const [],
      }),
    ];
    await _tapCircle(tester, 'Health Assessment - AYUN');
    expect(inStrip('Previous assessment'), findsNothing);
    expect(inStrip('New assessment required for this task.'), findsOneWidget);
  });

  test('same-day assessments: the one submitted last is the latest', () {
    HealthAssessment at(String id, String iso) =>
        HealthAssessment.fromJson({..._assessmentJson(id), 'assessmentDate': '2026-10-08', 'createdAt': iso});
    final list = [at('morning', '2026-10-08T00:00:00.000Z'), at('task', '2026-10-08T01:35:00.000Z')]
      ..sort(HealthAssessment.newestFirst);
    expect(list.map((a) => a.id), ['task', 'morning']);
  });
}

BuildContext context(WidgetTester tester) => tester.element(find.byType(CaretakerHealthScreen));
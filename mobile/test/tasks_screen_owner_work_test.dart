// Owner Tasks also lists their own care work that isn't a task: a planned
// vaccine / medication / practice nobody was given, and a heat check nobody
// was given — everything they have to do in one place. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/models/boar.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/farm_api.dart';
import 'package:mobile/services/notification_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/farm_controller.dart';
import 'package:mobile/state/notification_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';
import 'package:mobile/state/task_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';
import 'package:mobile/tasks/tasks_screen.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;
ApiClient _client() => ApiClient(tokenProvider: _noToken);

final _today = todayString();

Sow _sow(String id, String tag, {String? caretaker}) =>
    Sow.fromJson({'id': id, 'tagId': tag, 'breed': 'Landrace', 'status': 'In Gestation', 'assignedTo': caretaker});

Breeding _breeding(String id, String sowId, String tag, int daysAgo, String status) {
  final bred = addCheckDays(_today, -daysAgo);
  return Breeding.fromJson({
    'id': id,
    'sowId': sowId,
    'sowNumber': tag,
    'breed': 'Landrace',
    'breedingDate': bred,
    'gestationDays': 114,
    'expectedFarrowingDate': addCheckDays(bred, 114),
    'boarId': '',
    'notes': '',
    'pregnancyStatus': status,
    'breedingAttempts': const [],
    'completed': false,
    'ownerId': 'owner-1',
  });
}

VaccinationRecord _plan(String id, {Map<String, dynamic>? task, bool completed = false}) => VaccinationRecord.fromJson({
      'id': id,
      'sowId': 's1',
      'breedingId': 'b1',
      'type': 'sow',
      'name': id == 'v1' ? 'E. coli Vaccine' : 'Iron',
      'category': id == 'v1' ? 'vaccine' : 'medication',
      'scheduledDate': _today,
      'completed': completed,
      'completedDate': completed ? _today : null,
      'task': task,
    });

class _TaskApi extends TaskApi {
  _TaskApi() : super(_client());
  final created = <Map<String, Object?>>[];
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
    created.add({'sowId': sowId, 'assignedTo': assignedTo, 'action': action});
    return Task.fromJson({
      'id': 'new',
      'title': title,
      'description': '',
      'category': 'heat-check',
      'dueDate': dueDate,
      'dueTime': '',
      'completed': false,
      'ownerId': 'owner-1',
    });
  }
  @override
  Future<List<Task>> list() async => [];
  @override
  Future<List<Task>> listCaretakerManagement() async => [
        // OCT 3's heat check is a caretaker's task — not mine.
        Task.fromJson({
          'id': 'ct1',
          'title': 'Heat Check - OCT 3',
          'description': '',
          'category': 'heat-check',
          'action': 'heat_check',
          'sowId': 's3',
          'dueDate': _today,
          'dueTime': '',
          'completed': false,
          'ownerId': 'owner-1',
          'assignedTo': 'c1',
        }),
      ];
}

class _SowApi extends SowApi {
  _SowApi() : super(_client());
  @override
  Future<List<Sow>> list() async =>
      [_sow('s1', 'AUG 31'), _sow('s2', 'SEP 22', caretaker: 'c1'), _sow('s3', 'OCT 3')];
}

class _CaretakerApi extends CaretakerApi {
  _CaretakerApi() : super(_client());
  @override
  Future<List<Caretaker>> list() async => [Caretaker.fromJson({'id': 'c1', 'name': 'Kurtaker', 'status': 'active'})];
}

class _BoarApi extends BoarApi {
  _BoarApi() : super(_client());
  @override
  Future<List<Boar>> list() async => const [];
}

class _BreedingApi extends BreedingApi {
  _BreedingApi() : super(_client());
  @override
  Future<List<Breeding>> list() async => [
        _breeding('b1', 's1', 'AUG 31', 40, 'confirmed'),
        _breeding('b2', 's2', 'SEP 22', 20, 'pending'),
        _breeding('b3', 's3', 'OCT 3', 20, 'pending'),
      ];
}

class _VaxApi extends VaccinationRecordApi {
  _VaxApi() : super(_client());
  final completed = <String>[];
  @override
  Future<List<VaccinationRecord>> list() async => [
        _plan('v1'),
        // Given to a caretaker: their task, not on my list.
        _plan('v2', task: {'id': 'tk', 'assignedTo': 'c1', 'assigneeName': 'Kurtaker', 'completed': false, 'dueDate': _today, 'title': 'Iron'}),
      ];
  @override
  Future<VaccinationRecord> complete(String id, {String? pen}) async {
    completed.add(id);
    return _plan(id, completed: true);
  }
}

class _CheckApi extends PregnancyCheckApi {
  _CheckApi() : super(_client());
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: <PregnancyCheck>[], openTasks: <OpenHeatTask>[]);
}

final _taskApi = _TaskApi();

Future<_VaxApi> _pump(WidgetTester tester, {String? openPlanId}) async {
  tester.view.physicalSize = const Size(900, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final vax = _VaxApi();
  _taskApi.created.clear();
  final tasks = TaskController(taskApi: _taskApi, sowApi: _SowApi());
  await tasks.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<FarmController>.value(value: FarmController(farmApi: FarmApi(_client()))),
        ChangeNotifierProvider<NotificationController>.value(
            value: NotificationController(notificationApi: NotificationApi(_client()))),
        ChangeNotifierProvider<TaskController>.value(value: tasks),
        ChangeNotifierProvider<CaretakerController>.value(value: CaretakerController(caretakerApi: _CaretakerApi())),
        ChangeNotifierProvider<BreedingController>.value(
            value: BreedingController(sowApi: _SowApi(), breedingApi: _BreedingApi())),
        ChangeNotifierProvider<VaccinationController>.value(value: VaccinationController(api: vax)),
        ChangeNotifierProvider<BoarController>.value(value: BoarController(boarApi: _BoarApi(), breedingApi: _BreedingApi())),
        ChangeNotifierProvider<PregnancyCheckController>.value(value: PregnancyCheckController(api: _CheckApi())),
      ],
      child: MaterialApp(
        home: TasksScreen(initialOpenPlanId: openPlanId, openedFromCareNotification: openPlanId != null),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return vax;
}

Finder _work(String id) => find.byKey(Key('work-$id'));

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets("shows my planned vaccine and my heat check, not the caretakers'", (tester) async {
    await _pump(tester);
    expect(_work('plan-v1'), findsOneWidget);
    expect(find.descendant(of: _work('plan-v1'), matching: find.text('E. coli Vaccine')), findsOneWidget);
    expect(find.descendant(of: _work('plan-v1'), matching: find.text('AUG 31')), findsOneWidget);
    expect(_work('plan-v2'), findsNothing);

    expect(find.byKey(const Key('workRecordHeat-b2')), findsOneWidget);
    expect(find.byKey(const Key('workRecordHeat-b3')), findsNothing);
    // Her 2nd check, not open yet: Record heat check is there, light grey.
    final later = find.byKey(const Key('workRecordHeatLater-b2-2'));
    expect(later, findsOneWidget);
    expect(tester.widget<FilledButton>(find.descendant(of: later, matching: find.byWidgetPredicate((w) => w is FilledButton)).first).onPressed, isNull);
    // OCT 3's task is her 1st check only — her 2nd (no task) is mine.
    expect(find.byKey(const Key('workRecordHeatLater-b3-2')), findsOneWidget);
    // The vaccine + AUG 31's two checks + OCT 3's 2nd check: counted.
    expect(find.textContaining('4 active, 0 completed'), findsOneWidget);
  });

  testWidgets('Mark done completes the plan', (tester) async {
    final vax = await _pump(tester);
    await tester.tap(find.byKey(const Key('workMarkDone-v1')));
    await tester.pump();
    await tester.pump();
    expect(vax.completed, ['v1']);
    // "✓ Done" on it for a moment, then it moves to Completed.
    expect(find.byKey(const Key('justDoneTag')), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(_work('plan-v1'), findsNothing);
  });

  testWidgets('Record heat check opens the form for that sow, right here', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const Key('workRecordHeat-b2')));
    await tester.pumpAndSettle();
    expect(find.text('Record heat check · SEP 22'), findsOneWidget);
  });

  testWidgets('my heat check: Do heat check › opens its page (only her card, the banner); ← comes back to Tasks', (tester) async {
    await _pump(tester);
    // A plan gets its own link too.
    expect(find.byKey(const Key('workOpen-plan-v1')), findsOneWidget);
    final heatLinks = find.byWidgetPredicate((w) {
      final k = w.key;
      return k is ValueKey<String> && k.value.startsWith('workOpen-') && !k.value.startsWith('workOpen-plan');
    });
    expect(heatLinks, findsWidgets);
    await tester.tap(heatLinks.first);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('taskBanner')), findsOneWidget);
    expect(find.textContaining('SEP 22'), findsWidgets);
    // The app's own bar: its ← goes back.
    await tester.tap(find.byKey(const Key('appBarBack')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('taskBanner')), findsNothing);
    expect(find.byKey(const Key('workRecordHeat-b2')), findsOneWidget);
  });

  testWidgets('heat check ✏️: the window is fixed; giving it to a caretaker makes his Heat Check task', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const Key('workEditHeat-b2-1')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('heatWorkEdit')), findsOneWidget);
    expect(find.textContaining('Check any day: '), findsWidgets);
    await tester.tap(find.byKey(const Key('who-c1')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('heatWorkSave')));
    await tester.tap(find.byKey(const Key('heatWorkSave')));
    await tester.pumpAndSettle();
    expect(_taskApi.created, [
      {'sowId': 's2', 'assignedTo': 'c1', 'action': 'heat_check'},
    ]);
  });

  testWidgets('opened from a care reminder (bell): that plan is ringed', (tester) async {
    await _pump(tester, openPlanId: 'v1');
    await tester.pump();
    final box = tester.widget<AnimatedContainer>(find.byKey(const Key('workHighlight-plan-v1'))).decoration! as BoxDecoration;
    expect((box.border! as Border).top.color, AppColors.emerald500);
  });

  test('careDue / careOverdue are known notification types, with the plan', () {
    for (final type in ['careDue', 'careOverdue']) {
      final n = AppNotification.fromJson({
        'id': 'n1',
        'type': type,
        'data': {'planId': 'v1', 'name': 'Mycoplasma Vaccine', 'sowNumber': 'Archive Test', 'dueDate': '2026-10-14'},
      });
      expect(n.type, isNotNull);
      expect(n.planId, 'v1');
      expect(n.careName, 'Mycoplasma Vaccine');
    }
  });

  test('pregnancyDecisionDue is a known notification type, with her day', () {
    final n = AppNotification.fromJson({
      'id': 'n2',
      'type': 'pregnancyDecisionDue',
      'data': {'sowNumber': 'SEP 22', 'day': 46},
    });
    expect(n.type, AppNotificationType.pregnancyDecisionDue);
    expect(n.checkDay, 46);
  });
}

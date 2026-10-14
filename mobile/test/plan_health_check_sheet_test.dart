// Health card → "Plan check" / "Change": when, and who checks her — her
// caretaker or Me. One Health Assessment task either way. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart' show addCheckDays;
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/sow_condition/sheets/plan_health_check_sheet.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/task_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Task _task(Map<String, dynamic> extra) => Task.fromJson({
      'id': 'mine',
      'title': 'Health Assessment - AYUN',
      'description': '',
      'category': 'health-monitoring',
      'action': 'health_assessment',
      'sowId': 's1',
      'dueDate': '2099-01-05',
      'dueTime': '08:00',
      'completed': false,
      'ownerId': 'owner-1',
      'assignedTo': null,
      ...extra,
    });

class _TaskApi extends TaskApi {
  _TaskApi() : super(ApiClient(tokenProvider: _noToken));
  Map<String, Object?>? created;
  Map<String, Object?>? updated;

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
    created = {'title': title, 'category': category, 'sowId': sowId, 'assignedTo': assignedTo, 'action': action, 'dueDate': dueDate};
    return _task({});
  }

  @override
  Future<Task> update(
    String id, {
    String? title,
    String? description,
    String? category,
    String? dueDate,
    String? dueTime,
    Object? sowId,
    Object? assignedTo,
  }) async {
    updated = {'id': id, 'dueDate': dueDate, 'dueTime': dueTime, 'assignedTo': assignedTo};
    return _task({});
  }
}

class _SowApi extends SowApi {
  _SowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => [];
}

final _sow = Sow.fromJson({'id': 's1', 'tagId': 'AYUN', 'breed': 'Landrace', 'status': 'In Gestation'});
final _caretaker = Caretaker.fromJson({'id': 'c1', 'name': 'Kurtaker', 'status': 'active'});

Future<_TaskApi> _open(WidgetTester tester, {Caretaker? caretaker, Task? task, String? risk}) async {
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 2.75;
  addTearDown(tester.view.reset);
  final api = _TaskApi();
  final tasks = TaskController(taskApi: api, sowApi: _SowApi());
  await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
    value: fakeAuthController(),
    child: MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () => openPlanHealthCheckSheet(
              context,
              sow: _sow,
              caretaker: caretaker,
              task: task,
              riskLevel: risk,
              tasks: tasks,
            ),
            child: const Text('open'),
          ),
        ),
      ),
    ),
  ));
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return api;
}

Future<void> _tap(WidgetTester tester, Key key) async {
  await tester.ensureVisible(find.byKey(key));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(key));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('Plan check: her caretaker by default; Me makes it mine', (tester) async {
    final api = await _open(tester, caretaker: _caretaker, risk: 'high');
    expect(find.byKey(const Key('planCheckForm')), findsOneWidget);
    expect(find.text('Kurtaker'), findsOneWidget);
    await _tap(tester, const Key('planCheckWho-me'));
    await _tap(tester, const Key('planCheckSave'));
    expect(api.created, {
      'title': 'Health Assessment - AYUN',
      'category': 'health-monitoring',
      'sowId': 's1',
      'assignedTo': null,
      'action': 'health_assessment',
      // Needs Attention: tomorrow.
      'dueDate': addCheckDays(todayString(), 1),
    });
    expect(find.byKey(const Key('planCheckForm')), findsNothing); // closed
  });

  testWidgets('no caretaker: only Me', (tester) async {
    await _open(tester);
    expect(find.byKey(const Key('planCheckWho-caretaker')), findsNothing);
    expect(find.byKey(const Key('planCheckWho-me')), findsOneWidget);
    expect(find.text("This sow has no caretaker, so you'll do the recheck."), findsOneWidget);
  });

  testWidgets('Change: moves my check to her caretaker', (tester) async {
    final api = await _open(tester, caretaker: _caretaker, task: _task({}));
    await _tap(tester, const Key('planCheckWho-caretaker'));
    await _tap(tester, const Key('planCheckSave'));
    expect(api.created, isNull);
    expect(api.updated, {'id': 'mine', 'dueDate': '2099-01-05', 'dueTime': '08:00', 'assignedTo': 'c1'});
  });
}

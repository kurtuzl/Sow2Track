// Guided pregnancy check on Mobile (same rules as the server and Web): heat
// check windows on the Owner's Awaiting Confirmation card, the "Record heat
// check" sheet, the suggested decision, Confirm without a check (allowed,
// after a soft note), the Caretaker's view (record only), Reproductive
// History, and the notification text.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/home/widgets/awaiting_confirmation_card.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/pregnancy_check/pregnancy_check_panel.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/sow/widgets/reproductive_history.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Future<String?> _noToken() async => null;

String _plusDays(int n) {
  final t = parseDate(todayString())!;
  return dateString(DateTime(t.year, t.month, t.day + n));
}

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key] ?? key;
  return values == null ? template : formatTranslation(template, values);
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  int confirmCalls = 0;
  @override
  Future<List<Breeding>> list() async => const [];
  @override
  Future<Breeding> confirmPregnancy(String id) async {
    confirmCalls++;
    throw UnimplementedError();
  }
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => const [];
}

class _FakeBoarApi extends BoarApi {
  _FakeBoarApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Boar>> list() async => const [];
}

class _FakeCheckApi extends PregnancyCheckApi {
  _FakeCheckApi(this.saved) : super(ApiClient(tokenProvider: _noToken));
  final List<PregnancyCheck> saved;
  final List<Map<String, String>> recorded = [];

  @override
  Future<List<PregnancyCheck>> list() async => saved;

  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: saved, openTasks: const <OpenHeatTask>[]);

  @override
  Future<PregnancyCheck> record(
    String breedingId, {
    required String method,
    required String result,
    required String checkDate,
    String notes = '',
  }) async {
    recorded.add({
      'method': method,
      'result': result,
      'checkDate': checkDate,
      'notes': notes,
    });
    return _check(
      breedingId,
      attemptDate: _plusDays(-checkDayOf(checkDate, todayString()) - 20),
      day: 20,
      result: result,
    );
  }
}

PregnancyCheck _check(
  String breedingId, {
  required String attemptDate,
  required int day,
  required String result,
  String method = 'boar',
}) => PregnancyCheck(
  id: 'c$day$result',
  breedingId: breedingId,
  sowId: 'sow-1',
  attemptDate: attemptDate,
  checkDate: addCheckDays(attemptDate, day),
  day: day,
  method: method,
  result: result,
  checkedByUid: 'ct-1',
  checkedByRole: 'Caretaker',
  checkedByName: 'Juan',
);

Breeding _pending(
  String bred, {
  String status = 'pending',
  bool completed = false,
}) => Breeding.fromJson({
  'id': 'b1',
  'sowId': 'sow-1',
  'sowNumber': 'BELLA',
  'breed': 'Landrace',
  'breedingDate': bred,
  'gestationDays': 114,
  'expectedFarrowingDate': addCheckDays(bred, 114),
  'boarId': '',
  'notes': '',
  'pregnancyStatus': status,
  'breedingAttempts': [
    {'date': bred, 'boarId': '', 'result': status},
  ],
  'completed': completed,
  'ownerId': 'owner-1',
});

Widget _app(
  Widget child, {
  required PregnancyCheckController checks,
  BreedingApi? breedingApi,
}) {
  final api = breedingApi ?? _FakeBreedingApi();
  return MultiProvider(
    providers: [
      ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
      ChangeNotifierProvider(
        create: (_) =>
            BreedingController(sowApi: _FakeSowApi(), breedingApi: api),
      ),
      ChangeNotifierProvider(
        create: (_) =>
            BoarController(boarApi: _FakeBoarApi(), breedingApi: api),
      ),
      ChangeNotifierProvider<PregnancyCheckController>.value(value: checks),
    ],
    child: MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  );
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  // ── Rules ──────────────────────────────────────────────────────────────

  test('windows: Day 18–24 and Day 38–45', () {
    final w = checkWindowsOf('2026-10-01');
    expect(w.first, (from: '2026-10-19', to: '2026-10-25'));
    expect(w.second, (from: '2026-11-08', to: '2026-11-15'));
  });

  test('phases and suggestions (same as the server)', () {
    ({String checkDate, String result, String? createdAt}) no(String d) =>
        (checkDate: d, result: 'no-heat', createdAt: null);
    String phase(
      List<({String checkDate, String result, String? createdAt})> c,
      String today,
    ) => checkStatusOf('2026-10-01', c, today).phase;
    expect(phase([], '2026-10-10'), 'before-first');
    expect(phase([], '2026-10-20'), 'first-due');
    expect(phase([], '2026-10-30'), 'first-missed');
    expect(phase([no('2026-10-20')], '2026-10-30'), 'waiting-second');
    expect(phase([no('2026-10-20')], '2026-11-10'), 'second-due');
    expect(phase([no('2026-10-20')], '2026-11-20'), 'second-missed');
    final clear = checkStatusOf('2026-10-01', [
      no('2026-10-20'),
      no('2026-11-09'),
    ], '2026-11-10');
    expect((clear.phase, clear.suggestion), ('no-return', 'confirm'));
    final heat = checkStatusOf('2026-10-01', [
      (checkDate: '2026-10-21', result: 'heat', createdAt: null),
    ], '2026-10-22');
    expect((heat.phase, heat.suggestion), ('heat-seen', 'unsuccessful'));
    expect(
      checkStatusOf('2026-10-01', [
        (checkDate: '2026-10-28', result: 'pregnant', createdAt: null),
      ], '2026-10-29').suggestion,
      'confirm',
    );
  });

  test(
    'input limits: from Day 18, ultrasound from Day 25, not in the future',
    () {
      expect(
        checkInputError(
          method: 'boar',
          checkDate: '2026-10-10',
          breedingDate: '2026-10-01',
          today: '2026-10-20',
        ),
        'heatCheckTooEarly',
      );
      expect(
        checkInputError(
          method: 'ultrasound',
          checkDate: '2026-10-22',
          breedingDate: '2026-10-01',
          today: '2026-10-30',
        ),
        'heatCheckUltrasoundFrom',
      );
      expect(
        checkInputError(
          method: 'boar',
          checkDate: '2026-10-21',
          breedingDate: '2026-10-01',
          today: '2026-10-20',
        ),
        'heatCheckDateInvalid',
      );
      expect(
        checkInputError(
          method: 'boar',
          checkDate: '2026-10-20',
          breedingDate: '2026-10-01',
          today: '2026-10-20',
        ),
        isNull,
      );
    },
  );

  // ── Owner card ─────────────────────────────────────────────────────────

  testWidgets(
    'Day 20: "1st heat check now"; recording sends how and what was seen',
    (tester) async {
      final api = _FakeCheckApi(const []);
      final checks = PregnancyCheckController(api: api);
      await tester.pumpWidget(
        _app(
          AwaitingConfirmationCard(breeding: _pending(_plusDays(-20))),
          checks: checks,
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('pregnancyCheckStatus-first-due')),
        findsOneWidget,
      );
      expect(find.text(_en('heatPhaseFirstDue')), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('recordHeatCheck')));
      await tester.tap(find.byKey(const Key('recordHeatCheck')));
      await tester.pumpAndSettle();
      // Nothing picked: Save says what's missing, in red, and saves nothing.
      await tester.ensureVisible(find.byKey(const Key('saveHeatCheck')));
      await tester.tap(find.byKey(const Key('saveHeatCheck')));
      await tester.pumpAndSettle();
      expect(find.text(_en('pickHeatResult')), findsOneWidget);
      expect(find.text(_en('pickHeatMethod')), findsOneWidget);
      expect(api.recorded, isEmpty);
      await tester.ensureVisible(find.byKey(const Key('heatMethod-boar')));
      await tester.tap(find.byKey(const Key('heatMethod-boar')));
      await tester.pumpAndSettle();
      expect(find.text(_en('heatSignsHint')), findsOneWidget);
      await tester.ensureVisible(find.byKey(const Key('heatResult-no-heat')));
      await tester.tap(find.byKey(const Key('heatResult-no-heat')));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('saveHeatCheck')));
      await tester.tap(find.byKey(const Key('saveHeatCheck')));
      await tester.pumpAndSettle();
      expect(api.recorded.single, {
        'method': 'boar',
        'result': 'no-heat',
        'checkDate': todayString(),
        'notes': '',
      });
    },
  );

  testWidgets(
    'pressing and the boar save as one; ultrasound stays on its own',
    (tester) async {
      Future<void> tap(String key) async {
        await tester.ensureVisible(find.byKey(Key(key)));
        await tester.tap(find.byKey(Key(key)));
        await tester.pumpAndSettle();
      }

      final api = _FakeCheckApi(const []);
      await tester.pumpWidget(
        _app(
          AwaitingConfirmationCard(breeding: _pending(_plusDays(-30))),
          checks: PregnancyCheckController(api: api),
        ),
      );
      await tester.pumpAndSettle();
      await tap('recordHeatCheck');
      await tap('heatMethod-boar');
      await tap('heatResult-heat');
      await tap('heatMethod-ultrasound');
      expect(find.text(_en('scanResultLabel')), findsOneWidget);
      expect(find.byKey(const Key('heatResult-heat')), findsNothing);
      await tap('heatResult-pregnant');
      expect(find.text(_en('heatMeaningScanPregnant')), findsOneWidget);
      await tap('heatMethod-ultrasound');
      expect(find.byKey(const Key('heatResult-pregnant')), findsNothing);
      await tap('heatMethod-back-pressure');
      await tap('heatMethod-boar');
      await tap('heatResult-no-heat');
      await tap('saveHeatCheck');
      expect(api.recorded.single['method'], 'back-pressure+boar');
    },
  );

  testWidgets(
    '"What this means" shows while choosing',
    (tester) async {
      final checks = PregnancyCheckController(api: _FakeCheckApi(const []));
      await tester.pumpWidget(
        _app(
          AwaitingConfirmationCard(breeding: _pending(_plusDays(-22))),
          checks: checks,
        ),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('recordHeatCheck')));
      await tester.tap(find.byKey(const Key('recordHeatCheck')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('heatResult-no-heat')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('heatCheckMeaning')), findsOneWidget);
      expect(find.textContaining('likely pregnant'), findsOneWidget);
    },
  );

  testWidgets(
    'heat seen: "Not pregnant", Unsuccessful is suggested, the check is listed by its recorder',
    (tester) async {
      final bred = _plusDays(-21);
      final checks = PregnancyCheckController(
        api: _FakeCheckApi([
          _check('b1', attemptDate: bred, day: 20, result: 'heat'),
        ]),
      );
      await tester.pumpWidget(
        _app(
          AwaitingConfirmationCard(breeding: _pending(bred)),
          checks: checks,
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('pregnancyCheckStatus-heat-seen')),
        findsOneWidget,
      );
      expect(find.byKey(const Key('unsuccessfulSuggested')), findsOneWidget);
      expect(
        find.text('Day 20 · Heat seen · Placed beside the boar · by Juan'),
        findsOneWidget,
      );
      // Still shown, disabled, with the reason.
      expect(tester.widget<OutlinedButton>(find.byKey(const Key('recordHeatCheck'))).onPressed, isNull);
      expect(find.text(_en('recordHeatSeen')), findsOneWidget);
      expect(find.byKey(const Key('heatRow-1-done')), findsOneWidget);
      expect(find.byKey(const Key('heatRow-2-not-needed')), findsOneWidget);
      expect(find.byKey(const Key('heatReminderLine')), findsNothing);
    },
  );

  testWidgets(
    'Confirm with no check: a soft note in the question, then it confirms',
    (tester) async {
      final breedingApi = _FakeBreedingApi();
      final checks = PregnancyCheckController(api: _FakeCheckApi(const []));
      await tester.pumpWidget(
        _app(
          AwaitingConfirmationCard(breeding: _pending(_plusDays(-20))),
          checks: checks,
          breedingApi: breedingApi,
        ),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text(_en('confirmPregnant')));
      await tester.tap(find.text(_en('confirmPregnant')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('confirmNote')), findsOneWidget);
      expect(breedingApi.confirmCalls, 0);
      await tester.tap(find.descendant(of: find.byType(Dialog), matching: find.text(_en('confirmPregnant'))));
      await tester.pumpAndSettle();
      expect(breedingApi.confirmCalls, 1);
    },
  );

  testWidgets('no heat at both checks: confirms without the note', (
    tester,
  ) async {
    final bred = _plusDays(-40);
    final breedingApi = _FakeBreedingApi();
    final checks = PregnancyCheckController(
      api: _FakeCheckApi([
        _check('b1', attemptDate: bred, day: 20, result: 'no-heat'),
        _check('b1', attemptDate: bred, day: 39, result: 'no-heat'),
      ]),
    );
    await tester.pumpWidget(
      _app(
        AwaitingConfirmationCard(breeding: _pending(bred)),
        checks: checks,
        breedingApi: breedingApi,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(_en('heatPhaseNoReturn')), findsOneWidget);
    await tester.ensureVisible(find.text(_en('confirmPregnant')));
    await tester.tap(find.text(_en('confirmPregnant')));
    await tester.pumpAndSettle();
    // Asked once — no extra note when both checks are done.
    expect(find.byKey(const Key('confirmNote')), findsNothing);
    await tester.tap(find.descendant(of: find.byType(Dialog), matching: find.text(_en('confirmPregnant'))));
    await tester.pumpAndSettle();
    expect(breedingApi.confirmCalls, 1);
  });

  testWidgets('your own task: "You · by …" with green Give to caretaker — it moves your task', (tester) async {
    final bred = _plusDays(-20);
    var changed = 0;
    await tester.pumpWidget(
      ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: PregnancyCheckPanel(
                breeding: _pending(bred),
                checks: const [],
                onRecord: (_) async => true,
                onAssign: () {},
                openTask: OpenHeatTask(taskId: 't1', sowId: 's1', dueDate: todayString()),
                onChangeTask: () => changed++,
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('You · by '), findsOneWidget);
    // Same button as when she has no task: it's You either way.
    expect(find.byKey(const Key('changeHeatTask')), findsNothing);
    await tester.tap(find.byKey(const Key('assignHeatCheck')));
    expect(changed, 1);
  });

  // ── Caretaker panel ────────────────────────────────────────────────────

  testWidgets('Caretaker: records what they saw; no remove button', (
    tester,
  ) async {
    final bred = _plusDays(-21);
    HeatCheckInput? sent;
    await tester.pumpWidget(
      ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: PregnancyCheckPanel(
                breeding: _pending(bred),
                checks: [
                  _check('b1', attemptDate: bred, day: 20, result: 'no-heat'),
                ],
                onRecord: (input) async {
                  sent = input;
                  return true;
                },
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.byKey(const Key('pregnancyCheckStatus-waiting-second')),
      findsOneWidget,
    );
    expect(findLucide(Lucide.trash2), findsNothing);
    await tester.tap(find.byKey(const Key('recordHeatCheck')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('heatMethod-back-pressure')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('heatResult-heat')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('saveHeatCheck')));
    await tester.tap(find.byKey(const Key('saveHeatCheck')));
    await tester.pumpAndSettle();
    expect(sent?.method, 'back-pressure');
    expect(sent?.result, 'heat');
  });

  // ── Reproductive History ───────────────────────────────────────────────

  testWidgets('Reproductive History lists the cycle\'s heat checks', (
    tester,
  ) async {
    final bred = _plusDays(-30);
    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthController>.value(
            value: fakeAuthController(),
          ),
        ],
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ReproductiveHistory(
                breedings: [_pending(bred)],
                dayOf: (_) => 30,
                progressOf: (_) => 0,
                onViewAssessments: (_, _) {},
                checksOf: (_) => [
                  _check('b1', attemptDate: bred, day: 20, result: 'no-heat'),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('cycleHeatChecks')), findsOneWidget);
    expect(
      find.textContaining('Day 20 · No heat · Placed beside the boar · by Juan'),
      findsOneWidget,
    );
  });

  // ── Notifications ──────────────────────────────────────────────────────

  test('notification types are read from the server', () {
    final n = AppNotification.fromJson({
      'id': 'n1',
      'type': 'heatCheckRecorded',
      'data': {
        'caretakerName': 'Juan',
        'sowNumber': 'BELLA',
        'result': 'heat',
        'day': 21,
      },
    });
    expect(n.type, AppNotificationType.heatCheckRecorded);
    expect((n.checkResult, n.checkDay), ('heat', 21));
    final due = AppNotification.fromJson({
      'id': 'n2',
      'type': 'secondHeatCheckDue',
      'data': {'sowNumber': 'BELLA', 'from': '2026-11-08', 'to': '2026-11-15'},
    });
    expect(due.type, AppNotificationType.secondHeatCheckDue);
    expect((due.windowFrom, due.windowTo), ('2026-11-08', '2026-11-15'));
  });
}

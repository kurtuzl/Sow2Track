// "Use last cycle's plan" (Owner): what was planned for a sow's last
// farrowing is offered right after confirming her new pregnancy (all ticked,
// one tap), and stays on her Sow in Gestation card as a button until used.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/home/widgets/awaiting_confirmation_card.dart';
import 'package:mobile/home/widgets/gestation_card.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/previous_plan.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key] ?? key;
  return values == null ? template : formatTranslation(template, values);
}

String _plusDays(int n) {
  final t = parseDate(todayString())!;
  return dateString(DateTime(t.year, t.month, t.day + n));
}

Breeding _breeding(String status) {
  final bred = _plusDays(-25);
  return Breeding.fromJson({
    'id': 'b2',
    'sowId': 's1',
    'sowNumber': 'AUG 31',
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
    'completed': false,
    'ownerId': 'owner-1',
  });
}

final _plan = PreviousPlan.fromJson({
  'breedingId': 'b2',
  'sowId': 's1',
  'previousFarrowingDate': '2026-05-01',
  'items': [
    {'type': 'sow', 'name': 'E. coli Vaccine', 'category': 'vaccine', 'notes': '', 'timingKey': '2w-bf', 'scheduledDate': _plusDays(75)},
    {'type': 'sow', 'name': 'Antibiotic Injection', 'category': 'medication', 'notes': '', 'timingKey': 'farrowing', 'scheduledDate': null},
    {'type': 'piglet', 'name': 'Iron Injection', 'category': 'medication', 'notes': '', 'timingKey': 'd3', 'scheduledDate': null},
  ],
});

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi(this.plans) : super(ApiClient(tokenProvider: _noToken));
  List<PreviousPlan> plans;
  List<String>? appliedNames;
  @override
  Future<List<VaccinationRecord>> list() async => const [];
  @override
  Future<List<PreviousPlan>> previousPlans() async => plans;
  @override
  Future<List<VaccinationRecord>> applyPreviousPlan(String breedingId, List<PreviousPlanItem> items) async {
    appliedNames = [for (final i in items) i.name];
    plans = const []; // planned: nothing left to offer
    return [
      for (final (n, i) in items.indexed)
        VaccinationRecord.fromJson({
          'id': 'v$n',
          'sowId': 's1',
          'breedingId': breedingId,
          'type': i.type,
          'name': i.name,
          'category': i.category,
          'timingKey': i.timingKey,
          'scheduledDate': i.scheduledDate,
          'completed': false,
        }),
    ];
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

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.breeding) : super(ApiClient(tokenProvider: _noToken));
  Breeding breeding;
  @override
  Future<List<Breeding>> list() async => [breeding];
  @override
  Future<Breeding> confirmPregnancy(String id) async => breeding = _breeding('confirmed');
}

class _FakeCheckApi extends PregnancyCheckApi {
  _FakeCheckApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<PregnancyCheck>> list() async => const [];
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: const <PregnancyCheck>[], openTasks: const <OpenHeatTask>[]);
}

Future<_FakeVaxApi> _pump(WidgetTester tester, Widget child, {required Breeding breeding, List<PreviousPlan>? plans}) async {
  final vaxApi = _FakeVaxApi(plans ?? [_plan]);
  final breedingApi = _FakeBreedingApi(breeding);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<VaccinationController>(create: (_) => VaccinationController(api: vaxApi)),
        ChangeNotifierProvider(create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: breedingApi)),
        ChangeNotifierProvider(create: (_) => BoarController(boarApi: _FakeBoarApi(), breedingApi: breedingApi)),
        ChangeNotifierProvider(create: (_) => PregnancyCheckController(api: _FakeCheckApi())),
      ],
      // The app's real theme (full-width buttons) — the sheet's buttons must
      // still lay out.
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return vaxApi;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('card: "Use last cycle\'s plan (3)"; the sheet lists it grouped, all ticked', (tester) async {
    final b = _breeding('confirmed');
    await _pump(tester, GestationCard(breeding: b), breeding: b);
    expect(find.text(_en('previousPlanCardButton', {'n': 3})), findsOneWidget);

    await tester.tap(find.byKey(const Key('usePreviousPlan')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text(_en('previousPlanTitle', {'sow': 'AUG 31'})), findsOneWidget);
    for (final g in ['beforeFarrowingPhase', 'farrowingPhase', 'vaxPigletViewLabel']) {
      expect(find.byKey(Key('previousPlanGroup-$g')), findsOneWidget);
    }
    expect(find.byKey(const Key('previousPlanGroup-afterFarrowingPhase')), findsNothing);
    final boxes = tester.widgetList<CheckboxListTile>(find.byType(CheckboxListTile));
    expect(boxes.length, 3);
    expect(boxes.every((c) => c.value == true), isTrue);
    expect(find.text(_en('previousPlanApply', {'n': 3})), findsOneWidget);
  });

  testWidgets('unticked items are left out; using it plans the rest and the button goes away', (tester) async {
    final b = _breeding('confirmed');
    final api = await _pump(tester, GestationCard(breeding: b), breeding: b);
    await tester.tap(find.byKey(const Key('usePreviousPlan')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Iron Injection'));
    await tester.pumpAndSettle();
    expect(find.text(_en('previousPlanApply', {'n': 2})), findsOneWidget);
    await tester.tap(find.byKey(const Key('previousPlanApply')));
    await tester.pumpAndSettle();
    expect(api.appliedNames, ['E. coli Vaccine', 'Antibiotic Injection']);
    expect(find.byKey(const Key('previousPlanSheet')), findsNothing);
    expect(find.byKey(const Key('usePreviousPlan')), findsNothing);
  });

  testWidgets('"Not now" closes it; the card keeps the button', (tester) async {
    final b = _breeding('confirmed');
    final api = await _pump(tester, GestationCard(breeding: b), breeding: b);
    await tester.tap(find.byKey(const Key('usePreviousPlan')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('previousPlanNotNow')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('previousPlanSheet')), findsNothing);
    expect(find.byKey(const Key('usePreviousPlan')), findsOneWidget);
    expect(api.appliedNames, isNull);
  });

  testWidgets('no plan from a last cycle: no button', (tester) async {
    final b = _breeding('confirmed');
    await _pump(tester, GestationCard(breeding: b), breeding: b, plans: const []);
    expect(find.byKey(const Key('usePreviousPlan')), findsNothing);
  });

  testWidgets('confirming her pregnancy offers last cycle\'s plan right away', (tester) async {
    final b = _breeding('pending');
    await _pump(tester, AwaitingConfirmationCard(breeding: b), breeding: b);
    await tester.ensureVisible(find.text(_en('confirmPregnant')));
    await tester.tap(find.text(_en('confirmPregnant')));
    await tester.pumpAndSettle();
    // No heat check recorded yet — the Owner can still confirm.
    await tester.tap(find.descendant(of: find.byType(Dialog), matching: find.text(_en('confirmPregnant'))));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('previousPlanSheet')), findsOneWidget);
    expect(find.text(_en('previousPlanTitle', {'sow': 'AUG 31'})), findsOneWidget);
  });
}

// Real-farm limits (same as the server and Web): Farrowed only Day 105–125
// after breeding, 1–30 piglets (26–30 asked once), Confirm from Day 18, and
// a new breeding after her last farrowing.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/breeding/sheets/farrowing_result_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/gestation.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/home/widgets/awaiting_confirmation_card.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';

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

Breeding _bredDaysAgo(int n, {String status = 'confirmed', String? farrowingDate}) {
  final bred = _plusDays(-n);
  return Breeding.fromJson({
    'id': 'b1',
    'sowId': 's1',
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
    'completed': farrowingDate != null,
    'farrowingDate': ?farrowingDate,
    'ownerId': 'owner-1',
  });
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
  final Breeding breeding;
  int farrowed = 0;
  @override
  Future<List<Breeding>> list() async => [breeding];
  @override
  Future<Breeding> recordFarrowing(
    String id, {
    required String farrowingDate,
    required int totalBorn,
    required int bornAlive,
    required int stillborn,
    required int mummified,
    String? notes,
    List<String> completeVaccinationIds = const [],
    List<String> recordGivenNames = const [],
  }) async {
    farrowed++;
    return breeding;
  }
}

class _FakeCheckApi extends PregnancyCheckApi {
  _FakeCheckApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<PregnancyCheck>> list() async => const [];
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: const <PregnancyCheck>[], openTasks: const <OpenHeatTask>[]);
}

Future<_FakeBreedingApi> _pump(WidgetTester tester, Breeding b, Widget Function(BuildContext) child) async {
  final api = _FakeBreedingApi(b);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider(create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: api)),
        ChangeNotifierProvider(create: (_) => BoarController(boarApi: _FakeBoarApi(), breedingApi: api)),
        ChangeNotifierProvider(create: (_) => PregnancyCheckController(api: _FakeCheckApi())),
      ],
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(body: SingleChildScrollView(child: Builder(builder: child))),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

Future<_FakeBreedingApi> _openFarrowed(WidgetTester tester, Breeding b) async {
  final api = await _pump(
    tester,
    b,
    (context) => TextButton(onPressed: () => openFarrowingResultSheet(context, b), child: const Text('open')),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return api;
}

Future<void> _fill(WidgetTester tester, int total, int alive, [int still = 0, int mumm = 0]) async {
  Finder field(String label) => find.descendant(
        of: find.ancestor(of: find.text(_en(label)), matching: find.byType(Column)).first,
        matching: find.byType(TextFormField),
      );
  await tester.enterText(field('totalBorn'), '$total');
  await tester.enterText(field('bornAlive'), '$alive');
  await tester.enterText(field('stillborn'), '$still');
  await tester.enterText(field('mummified'), '$mumm');
  await tester.pumpAndSettle();
}

Finder get _save => find.widgetWithText(ElevatedButton, _en('saveFarrowingResult'));

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('rules: Day 105–125, confirm from Day 18, last farrowing', () {
    expect(farrowingDayIssue('2026-01-01', '2026-04-16'), isNull); // Day 105
    expect(farrowingDayIssue('2026-01-01', '2026-05-06'), isNull); // Day 125
    expect(farrowingDayIssue('2026-01-01', '2026-04-15'), (kind: 'early', day: 104));
    expect(farrowingDayIssue('2026-01-01', '2026-05-07'), (kind: 'late', day: 126));
    expect(confirmFromDate('2026-10-01'), '2026-10-19');
    expect(
      lastFarrowingOf([_bredDaysAgo(200, farrowingDate: '2026-05-01'), _bredDaysAgo(10)], 's1'),
      '2026-05-01',
    );
  });

  testWidgets('Farrowed on Day 45: says too early and Save waits', (tester) async {
    await _openFarrowed(tester, _bredDaysAgo(45));
    expect(find.text(_en('farrowTooEarly', {'n': 45})), findsOneWidget);
    expect(tester.widget<ElevatedButton>(_save).onPressed, isNull);
  });

  testWidgets('0 piglets: says use Pregnancy lost; over 30: too many', (tester) async {
    await _openFarrowed(tester, _bredDaysAgo(114));
    expect(find.byKey(const Key('farrowingLimitError')), findsNothing);
    await _fill(tester, 0, 0);
    expect(find.text(_en('noPigletsAtAll')), findsOneWidget);
    await _fill(tester, 31, 31);
    expect(find.text(_en('litterTooBig', {'n': 31})), findsOneWidget);
  });

  testWidgets('27 piglets: asked once — "Save anyway" saves', (tester) async {
    final api = await _openFarrowed(tester, _bredDaysAgo(114));
    await _fill(tester, 27, 27);
    await tester.ensureVisible(_save);
    await tester.tap(_save);
    await tester.pumpAndSettle();
    expect(find.text(_en('bigLitterTitle', {'n': 27})), findsOneWidget);
    expect(api.farrowed, 0);
    await tester.tap(find.text(_en('saveAnyway')));
    await tester.pumpAndSettle();
    // One last look: is this the right sow?
    await tester.tap(find.descendant(of: find.byType(Dialog), matching: find.text(_en('saveFarrowingResult'))));
    await tester.pumpAndSettle();
    expect(api.farrowed, 1);
  });

  testWidgets('Confirm before Day 18: greyed out, saying from when', (tester) async {
    final b = _bredDaysAgo(5, status: 'pending');
    await _pump(tester, b, (_) => AwaitingConfirmationCard(breeding: b));
    expect(
      find.text(_en('confirmFromDay', {'date': formatDate(confirmFromDate(b.breedingDate))})),
      findsOneWidget,
    );
    await tester.ensureVisible(find.text(_en('confirmPregnant')));
    await tester.tap(find.text(_en('confirmPregnant')));
    await tester.pumpAndSettle();
    // Nothing happened: no "confirm without a check" question either.
    expect(find.text(_en('confirmWithoutCheckTitle')), findsNothing);
  });

  testWidgets('Confirm from Day 18: no note', (tester) async {
    final b = _bredDaysAgo(18, status: 'pending');
    await _pump(tester, b, (_) => AwaitingConfirmationCard(breeding: b));
    expect(find.byKey(const Key('confirmFromDay')), findsNothing);
  });
}

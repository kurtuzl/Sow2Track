// Gestation date rules on Mobile (same as Web + the server): the overdue
// countdown ("Overdue · N days"), progress text capped at the cycle length,
// and the Owner's Awaiting Confirmation card — no confirming a breeding whose
// date hasn't arrived yet, and the rebreed picker bounded to
// [unsuccessful attempt .. today] in Philippine time.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/home/widgets/caretaker_gestation_card.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/gestation.dart';
import 'package:mobile/home/widgets/awaiting_confirmation_card.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/shared/widgets/date_field.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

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

String _plusDays(int n) {
  final t = parseDate(todayString())!;
  return dateString(DateTime(t.year, t.month, t.day + n));
}

Breeding _breeding({
  required String breedingDate,
  String status = 'confirmed',
  List<Map<String, Object?>> attempts = const [],
}) =>
    Breeding.fromJson({
      'id': 'b1',
      'sowId': 'sow-1',
      'sowNumber': 'SOW-01',
      'breed': 'Landrace',
      'breedingDate': breedingDate,
      'gestationDays': 114,
      'expectedFarrowingDate': _plusDays(-18),
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': status,
      'breedingAttempts': attempts,
      'completed': false,
      'ownerId': 'owner-1',
    });

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key] ?? key;
  return values == null ? template : formatTranslation(template, values);
}

Widget _app(Widget child, {BreedingApi? breedingApi}) {
  final api = breedingApi ?? _FakeBreedingApi();
  return MultiProvider(
    providers: [
      ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
      ChangeNotifierProvider(
        create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: api),
      ),
      ChangeNotifierProvider(
        create: (_) => BoarController(boarApi: _FakeBoarApi(), breedingApi: api),
      ),
    ],
    child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child))),
  );
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  // ── Pure helpers ───────────────────────────────────────────────────────

  test('farrowingCountdownText: days left, due today, overdue by N days', () {
    expect(farrowingCountdownText(_en, 84), '84 days left');
    expect(farrowingCountdownText(_en, 0), 'Due today');
    expect(farrowingCountdownText(_en, -1), 'Overdue · 1 day');
    expect(farrowingCountdownText(_en, -18), 'Overdue · 18 days');
  });

  test('cappedGestationDay: never past the cycle length or below 0', () {
    expect(cappedGestationDay(30, 114), 30);
    expect(cappedGestationDay(114, 114), 114);
    expect(cappedGestationDay(132, 114), 114);
    expect(cappedGestationDay(-5, 114), 0);
  });

  // ── Overdue gestation card (Caretaker Home) ────────────────────────────

  testWidgets('overdue pregnancy: "18 days late" in the big box, 100% bar, capped "114 of 114 days · Week 17 of 17"',
      (tester) async {
    await tester.pumpWidget(_app(CaretakerGestationCard(
      breeding: _breeding(breedingDate: _plusDays(-132)),
      daysRemaining: -18,
      gestationDay: 132,
      progressPercent: 100,
      latestAssessment: null,
      onFarrowed: () {},
    )));
    // Same look as the Owner's card: one big number in a red box.
    expect(find.byKey(const Key('gestationCardMain')), findsOneWidget);
    expect(find.textContaining('18 days late', findRichText: true), findsOneWidget);
    expect(find.textContaining('-18', findRichText: true), findsNothing);
    expect(find.text('100%'), findsOneWidget);
    expect(find.text('114 of 114 days · Week 17 of 17'), findsOneWidget);
    expect(tester.widget<LinearProgressIndicator>(find.byType(LinearProgressIndicator)).value, 1.0);
  });

  // ── Awaiting Confirmation card (Owner Home) ────────────────────────────

  testWidgets('confirm is disabled, with a hint, while the breeding date is in the future', (tester) async {
    final api = _FakeBreedingApi();
    final future = _plusDays(5);
    await tester.pumpWidget(_app(
      AwaitingConfirmationCard(breeding: _breeding(breedingDate: future, status: 'pending')),
      breedingApi: api,
    ));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('confirmAvailableFrom')), findsOneWidget);
    expect(find.text('Pregnancy can be confirmed from ${formatReadableDate(future, 'en')}.'), findsOneWidget);
    await tester.tap(find.text('Confirm Pregnant'));
    await tester.pumpAndSettle();
    expect(api.confirmCalls, 0);
  });

  testWidgets('confirm is enabled (no hint) once the breeding date has arrived', (tester) async {
    await tester.pumpWidget(_app(
      AwaitingConfirmationCard(breeding: _breeding(breedingDate: todayString(), status: 'pending')),
    ));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('confirmAvailableFrom')), findsNothing);
  });

  testWidgets('rebreed picker: from the unsuccessful attempt up to today', (tester) async {
    final failed = _plusDays(-10);
    await tester.pumpWidget(_app(AwaitingConfirmationCard(
      breeding: _breeding(
        breedingDate: failed,
        status: 'unsuccessful',
        attempts: [
          {'date': failed, 'boarId': 'BR-1', 'result': 'unsuccessful'},
        ],
      ),
    )));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Rebreed Sow'));
    await tester.pumpAndSettle();
    final field = tester.widget<DateField>(find.byType(DateField));
    expect(field.minDate, failed);
    expect(field.maxDate, todayString());
  });

  testWidgets('DateField never opens an inverted range (record dated after today)', (tester) async {
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: DateField(
          label: 'Farrowing Date',
          value: todayString(),
          minDate: _plusDays(5),
          maxDate: todayString(),
          onChanged: (_) {},
        ),
      ),
    ));
    await tester.tap(find.byType(InkWell));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.byType(DatePickerDialog), findsOneWidget);
  });

  // ── Rebreed: return-to-heat indicator (informational, never enforced) ──
  // Days elapsed count from the unsuccessful breeding to TODAY (Philippine
  // time) — separate from the selected rebreeding date's own gap line.

  String shift(String date, int n) {
    final d = parseDate(date)!;
    return dateString(DateTime(d.year, d.month, d.day + n));
  }

  for (final (days, phase, progress) in [
    (0, ReturnToHeatPhase.before, 0),
    (17, ReturnToHeatPhase.before, 71),
    (18, ReturnToHeatPhase.window, 75),
    (24, ReturnToHeatPhase.window, 100),
    (25, ReturnToHeatPhase.beyond, 100),
  ]) {
    test('returnToHeatStatus: day $days → ${phase.name} ($progress%)', () {
      final s = returnToHeatStatus('2026-10-01', shift('2026-10-01', days));
      expect(s.daysElapsed, days);
      expect(s.phase, phase);
      expect(s.progress, progress);
      expect(s.windowStart, '2026-10-19');
      expect(s.windowEnd, '2026-10-25');
    });
  }

  test('returnToHeatStatus: month/year boundaries, a leap day, never below 0', () {
    final y = returnToHeatStatus('2026-12-20', '2027-01-07');
    expect((y.daysElapsed, y.phase, y.windowStart, y.windowEnd),
        (18, ReturnToHeatPhase.window, '2027-01-07', '2027-01-13'));
    expect(returnToHeatStatus('2028-02-10', '2028-03-04').daysElapsed, 23);
    expect(returnToHeatStatus('2026-09-30', '2026-10-25').phase, ReturnToHeatPhase.beyond);
    final ahead = returnToHeatStatus('2026-10-12', '2026-10-10');
    expect((ahead.daysElapsed, ahead.phase, ahead.progress), (0, ReturnToHeatPhase.before, 0));
  });

  test('Philippine "today" turns over at midnight PHT (UTC+8), not UTC', () {
    String phtDay(String utc) => dateString(nowInManila(DateTime.parse(utc)));
    // Failed Oct 2: day 17 through 11:59:59 PM PHT Oct 19, day 18 from 12:00 AM PHT Oct 20.
    final before = phtDay('2026-10-19T15:59:59Z');
    final after = phtDay('2026-10-19T16:00:00Z');
    expect(before, '2026-10-19');
    expect(after, '2026-10-20');
    expect(returnToHeatStatus('2026-10-02', before).phase, ReturnToHeatPhase.before);
    expect(returnToHeatStatus('2026-10-02', after).phase, ReturnToHeatPhase.window);
  });

  Future<String> openRebreed(WidgetTester tester, int failedDaysAgo) async {
    final failed = _plusDays(-failedDaysAgo);
    await tester.pumpWidget(_app(AwaitingConfirmationCard(
      breeding: _breeding(
        breedingDate: failed,
        status: 'unsuccessful',
        attempts: [
          {'date': failed, 'boarId': 'BR-1', 'result': 'unsuccessful'},
        ],
      ),
    )));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Rebreed Sow'));
    await tester.pumpAndSettle();
    return failed;
  }

  String textOf(WidgetTester tester, String key) => tester.widget<Text>(find.byKey(Key(key))).data!;
  String richOf(WidgetTester tester, String key) =>
      tester.widget<Text>(find.byKey(Key(key))).textSpan!.toPlainText();

  for (final (days, chipColor, chip, message) in [
    (0, AppColors.blue50, 'Before window', 'Before the usual return-to-heat window. Monitor for signs of heat.'),
    (17, AppColors.blue50, 'Before window', 'Before the usual return-to-heat window. Monitor for signs of heat.'),
    (18, AppColors.emerald50, 'In heat window', 'Usual return-to-heat window. Check for signs of heat.'),
    (24, AppColors.emerald50, 'In heat window', 'Usual return-to-heat window. Check for signs of heat.'),
    (25, AppColors.amber50, 'Past window', "Beyond the usual window. Check the sow's reproductive status."),
  ]) {
    testWidgets('rebreed form, day $days: "Day N of 18–24 days", window dates, status, not blocking',
        (tester) async {
      final failed = await openRebreed(tester, days);
      expect(richOf(tester, 'heatDay'), 'Day $days of 18–24 days');
      expect(textOf(tester, 'heatStatus'), message);
      expect(find.text('Expected return to heat'), findsOneWidget);
      expect(
        textOf(tester, 'heatWindow'),
        '${formatReadableDate(shift(failed, 18), 'en')} – ${formatReadableDate(shift(failed, 24), 'en')}',
      );
      final chipBox = tester.widget<Container>(find.byKey(const Key('heatChip')));
      expect((chipBox.decoration! as BoxDecoration).color, chipColor);
      expect(find.descendant(of: find.byKey(const Key('heatChip')), matching: find.text(chip)), findsOneWidget);
      expect(tester.takeException(), isNull);
      // Informational only: Confirm Rebreed stays available.
      expect(find.text('Confirm Rebreed'), findsOneWidget);
    });
  }

  testWidgets('selected-date gap and days elapsed are separate values; same day is labelled', (tester) async {
    await openRebreed(tester, 0);
    expect(richOf(tester, 'rebreedGap'),
        'Selected rebreeding date: The selected date is the same day as the unsuccessful attempt.');
    expect(richOf(tester, 'heatDay'), 'Day 0 of 18–24 days');

    await tester.pumpWidget(const SizedBox()); // fresh card state
    await openRebreed(tester, 10);
    expect(richOf(tester, 'rebreedGap'),
        'Selected rebreeding date: The selected date is 10 days after the unsuccessful attempt.');
    final gap = tester.widget<Text>(find.byKey(const Key('rebreedGap')));
    expect(gap.style!.color, AppColors.amber700); // earlier than day 18
  });

  testWidgets('Tagalog: same indicator, translated wording', (tester) async {
    await tester.pumpWidget(const SizedBox());
    final auth = fakeAuthController();
    await auth.setLanguage('tl');
    addTearDown(() => auth.setLanguage('en')); // language is persisted between tests
    final failed = _plusDays(-20);
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: auth),
        ChangeNotifierProvider(
          create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: _FakeBreedingApi()),
        ),
        ChangeNotifierProvider(
          create: (_) => BoarController(boarApi: _FakeBoarApi(), breedingApi: _FakeBreedingApi()),
        ),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: AwaitingConfirmationCard(
              breeding: _breeding(
                breedingDate: failed,
                status: 'unsuccessful',
                attempts: [
                  {'date': failed, 'boarId': 'BR-1', 'result': 'unsuccessful'},
                ],
              ),
            ),
          ),
        ),
      ),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text(kTranslations['tl']!['rebreedSow']!));
    await tester.pumpAndSettle();
    expect(richOf(tester, 'heatDay'), 'Araw 20 ng 18–24 na araw');
    expect(textOf(tester, 'heatStatus'), kTranslations['tl']!['heatPhaseWindow']);
    expect(find.text('Inaasahang pagbalik sa init'), findsOneWidget);
    expect(find.text('Nasa panahon ng init'), findsOneWidget);
  });

  testWidgets('"Same as before" names the previous boar', (tester) async {
    await openRebreed(tester, 5);
    // The fake boar list is empty, so the label falls back to the stored boar id.
    expect(find.byKey(const Key('sameAsBeforeOption')), findsWidgets);
    expect(find.text('Same as before (BR-1)'), findsWidgets);
  });

  testWidgets('heat guide fits a narrow phone (360 dp) without overflow', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3; // 360 dp wide
    addTearDown(tester.view.reset);
    for (final days in [0, 18, 25]) {
      await tester.pumpWidget(const SizedBox());
      await openRebreed(tester, days);
      expect(tester.takeException(), isNull, reason: 'day $days');
    }
  });
}

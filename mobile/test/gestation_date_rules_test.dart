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

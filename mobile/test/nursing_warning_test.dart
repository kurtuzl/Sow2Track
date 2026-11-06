// New Breeding — one cycle at a time: a sow is bred only after her litter is
// weaned (or 37 days after farrowing). Still nursing: record the weaning
// first, right on the form. No live piglets: nothing to wean. Same rule as
// the server and Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/breeding/sheets/create_breeding_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/gestation.dart';
import 'package:mobile/core/litter_care.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';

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

Breeding _farrowed(
  String sowId,
  String farrowingDate, {
  int bornAlive = 10,
  String? weanedOn,
}) => Breeding.fromJson({
      'id': 'f-$farrowingDate',
      'bornAlive': bornAlive,
      'weanedOn': ?weanedOn,
      'sowId': sowId,
      'sowNumber': 'AUG 31',
      'breed': 'Landrace',
      'breedingDate': '2026-01-01',
      'gestationDays': 114,
      'expectedFarrowingDate': farrowingDate,
      'farrowingDate': farrowingDate,
      'boarId': 'bo1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': true,
      'ownerId': 'owner-1',
    });

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => [
        Sow.fromJson({
          'id': 's1',
          'tagId': 'AUG 31',
          'breed': 'Landrace',
          'weight': '',
          'status': 'Open',
          'notes': '',
          'archived': false,
          'ownerId': 'owner-1',
        }),
      ];
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.existing) : super(ApiClient(tokenProvider: _noToken));
  List<Breeding> existing;
  int creates = 0;
  final weaned = <(String, String)>[];
  @override
  Future<List<Breeding>> list() async => existing;
  @override
  Future<Breeding> wean(
    String id,
    String weanedOn, {
    String reason = 'weaned',
    int? weanedCount,
    String? takenTo,
    String? takenSowId,
    String? why,
    String? note,
    String? backPen,
  }) async {
    weaned.add((id, weanedOn));
    final b = existing.firstWhere((x) => x.id == id);
    final updated = _farrowed(b.sowId, b.farrowingDate!, weanedOn: weanedOn);
    existing = [for (final x in existing) x.id == id ? updated : x];
    return updated;
  }
  @override
  Future<Breeding> create({
    required String sowId,
    required String sowNumber,
    required String breedingDate,
    required String boarId,
    int? gestationDays,
    String? breed,
    String? notes,
  }) async {
    creates++;
    return existing.first;
  }
}

class _FakeBoarApi extends BoarApi {
  _FakeBoarApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Boar>> list() async => [
        Boar.fromJson({'id': 'bo1', 'boarNumber': 'BR-1', 'breed': 'Duroc', 'ownerId': 'owner-1'}),
      ];
}

Future<_FakeBreedingApi> _openAndSubmit(WidgetTester tester, List<Breeding> existing) async {
  final api = _FakeBreedingApi(existing);
  final breedings = BreedingController(sowApi: _FakeSowApi(), breedingApi: api);
  await breedings.load();
  final boars = BoarController(boarApi: _FakeBoarApi(), breedingApi: api);
  await boars.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider.value(value: breedings),
        ChangeNotifierProvider.value(value: boars),
      ],
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () => openCreateBreedingSheet(context),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  await tester.tap(find.text(_en('chooseSow')));
  await tester.pumpAndSettle();
  await tester.tap(find.textContaining('AUG 31 · Landrace').last);
  await tester.pumpAndSettle();
  // The boar picker is hidden while her piglets nurse (she can't be bred).
  await _pickBoar(tester);
  final submit = find.widgetWithText(ElevatedButton, _en('createBreeding')).last;
  await tester.ensureVisible(submit);
  await tester.tap(submit);
  await tester.pumpAndSettle();
  return api;
}

Future<void> _pickBoar(WidgetTester tester) async {
  final choose = find.text(_en('chooseBoar'));
  if (choose.evaluate().isEmpty) return;
  await tester.ensureVisible(choose);
  await tester.tap(choose);
  await tester.pumpAndSettle();
  await tester.tap(find.text('BR-1 — Duroc').last);
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('nursingDayOf: Day N after her latest farrowing, under 21 days; else null', () {
    final list = [_farrowed('s1', '2026-01-01'), _farrowed('s1', '2026-10-01'), _farrowed('s2', '2026-10-10')];
    expect(nursingDayOf(list, 's1', '2026-10-01'), 0);
    expect(nursingDayOf(list, 's1', '2026-10-21'), 20);
    expect(nursingDayOf(list, 's1', '2026-10-22'), isNull);
    expect(nursingDayOf(list, 's3', '2026-10-05'), isNull);
    expect(nursingDayOf([_farrowed('s1', '2026-10-10')], 's1', '2026-10-05'), isNull);
  });

  testWidgets('farrowed 5 days ago: record the weaning first; Create waits and saves nothing', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', _plusDays(-5))]);
    expect(find.byKey(const Key('breedStillNursing')), findsOneWidget);
    expect(
      find.text(
        _en('breedBlockedNursing', {'sow': 'AUG 31', 'n': 5}),
      ),
      findsOneWidget,
    );
    expect(find.text(_en('breedOnlyAfterWeaning')), findsOneWidget);
    expect(find.text(_en('breedRecordWeaningIfDone')), findsOneWidget);
    // The rest of the form is hidden while she can't be bred.
    expect(find.text(_en('gestationDaysLabel')), findsNothing);
    expect(find.byKey(const Key('stillNeeded')), findsNothing);
    expect(api.creates, 0);
  });

  testWidgets('born today: the form says so; her litter can still be recorded (all died / gone early)', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', todayString())]);
    expect(
      find.text(_en('breedBlockedBornToday', {'sow': 'AUG 31', 'date': formatDate(todayString())})),
      findsOneWidget,
    );
    expect(find.byKey(const Key('breedRecordWeaning')), findsOneWidget);
    expect(api.creates, 0);
  });

  testWidgets('"Record weaning" → Weaned → Save saves her weaning (today); then she can be bred', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', _plusDays(-25))]);
    final record = find.byKey(const Key('breedRecordWeaning'));
    await tester.ensureVisible(record);
    await tester.tap(record);
    await tester.pumpAndSettle();
    // The litter window: what happened to all her piglets?
    await tester.tap(find.byKey(const Key('afterFarrowingReason-weaned')));
    await tester.pumpAndSettle();
    // How many weaned is needed to save.
    final count = find.byKey(const Key('afterFarrowingCount'));
    await tester.ensureVisible(count);
    await tester.enterText(count, '9');
    await tester.pumpAndSettle();
    final save = find.byKey(const Key('afterFarrowingWeanSave'));
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(api.weaned, [('f-${_plusDays(-25)}', todayString())]);
    expect(find.byKey(const Key('breedStillNursing')), findsNothing);
    await _pickBoar(tester);
    final submit = find.widgetWithText(ElevatedButton, _en('createBreeding')).last;
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(api.creates, 1);
  });

  testWidgets('37 days after farrowing, or no live piglets: nothing to wean', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', _plusDays(-40))]);
    expect(find.byKey(const Key('breedStillNursing')), findsNothing);
    expect(api.creates, 1);
  });

  testWidgets('no live piglets: bred right away', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', _plusDays(-5), bornAlive: 0)]);
    expect(find.byKey(const Key('breedStillNursing')), findsNothing);
    expect(api.creates, 1);
  });

  test('breedBlockOf: bred only after weaning (or 37 days); no live piglets: nothing to wean', () {
    final f = _plusDays(-20);
    expect(breedBlockOf([_farrowed('s1', f)], 's1', todayString())?.reason, 'STILL_NURSING');
    expect(breedBlockOf([_farrowed('s1', f, weanedOn: _plusDays(-2))], 's1', todayString()), isNull);
    expect(
      breedBlockOf([_farrowed('s1', f, weanedOn: _plusDays(-2))], 's1', _plusDays(-3))?.reason,
      'BEFORE_WEANING',
    );
    expect(breedBlockOf([_farrowed('s1', _plusDays(-40))], 's1', todayString()), isNull);
    expect(breedBlockOf([_farrowed('s1', f, bornAlive: 0)], 's1', todayString()), isNull);
  });
}

// New Breeding for a sow still nursing her last litter (bred within 21 days
// of farrowing): warn first — breeding her ends her nursing care. Same rule
// as Web's nursingDayOf.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/breeding/sheets/create_breeding_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/gestation.dart';
import 'package:mobile/core/litter_care.dart';
import 'package:mobile/models/vaccination_record.dart';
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

Breeding _farrowed(String sowId, String farrowingDate) => Breeding.fromJson({
      'id': 'f-$farrowingDate',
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
  final List<Breeding> existing;
  int creates = 0;
  @override
  Future<List<Breeding>> list() async => existing;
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
  await tester.tap(find.text('AUG 31 - Landrace').last);
  await tester.pumpAndSettle();
  await tester.ensureVisible(find.text(_en('chooseBoar')));
  await tester.tap(find.text(_en('chooseBoar')));
  await tester.pumpAndSettle();
  await tester.tap(find.text('BR-1 — Duroc').last);
  await tester.pumpAndSettle();
  final submit = find.widgetWithText(ElevatedButton, _en('createBreeding')).last;
  await tester.ensureVisible(submit);
  await tester.tap(submit);
  await tester.pumpAndSettle();
  return api;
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

  testWidgets('farrowed 5 days ago: warns first; Cancel saves nothing', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', _plusDays(-5))]);
    expect(find.text(_en('nursingWarnTitle', {'sow': 'AUG 31'})), findsOneWidget);
    // Said on the form already (early), and again in the last check.
    expect(find.byKey(const Key('nursingNote')), findsOneWidget);
    expect(find.textContaining('This breeding date is Day 5 after she farrowed.'), findsNWidgets(2));
    expect(find.textContaining('around Day 25–35 ('), findsNWidgets(2));
    await tester.tap(find.text(_en('cancel')));
    await tester.pumpAndSettle();
    expect(api.creates, 0);
  });

  testWidgets('"Breed anyway" records the breeding', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', _plusDays(-5))]);
    await tester.tap(find.text(_en('breedAnyway')));
    await tester.pumpAndSettle();
    expect(api.creates, 1);
  });

  testWidgets('weaned (farrowed 30 days ago): no warning', (tester) async {
    final api = await _openAndSubmit(tester, [_farrowed('s1', _plusDays(-30))]);
    expect(find.text(_en('nursingWarnTitle', {'sow': 'AUG 31'})), findsNothing);
    expect(api.creates, 1);
  });

  test('litterCareOnBreeding: piglet care stays open until weaning; her own after-farrowing care closes', () {
    final litter = _farrowed('s1', _plusDays(-25));
    VaccinationRecord rec(String id, String type, String? key) => VaccinationRecord.fromJson({
          'id': id,
          'sowId': 's1',
          'breedingId': litter.id,
          'type': type,
          'name': id,
          'category': VaccinationRecord.categoryVaccine,
          'timingKey': key,
          'scheduledDate': todayString(),
          'completed': false,
        });
    final records = [
      rec('p1', VaccinationRecord.typePiglet, 'd21'),
      rec('p2', VaccinationRecord.typePiglet, 'd24'),
      rec('s1', VaccinationRecord.typeSow, '4w-af'),
    ];
    final care = litterCareOnBreeding([litter], records, 's1', todayString())!;
    expect(care.pigletOpen, 2);
    expect(care.sowOpen, 1);
    expect(care.weaning, _plusDays(12));
    // Past weaning: nothing to say.
    expect(litterCareOnBreeding([_farrowed('s1', _plusDays(-40))], records, 's1', todayString()), isNull);
  });
}

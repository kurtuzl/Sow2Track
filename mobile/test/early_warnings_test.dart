// Early warnings (same as Web): shown on the form as soon as something is
// picked or typed, so no button fails with a surprise after the tap.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/breeding/sheets/create_breeding_sheet.dart';
import 'package:mobile/breeding/sheets/edit_breeding_sheet.dart';
import 'package:mobile/breeding/sheets/farrowing_result_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/home/widgets/delete_breeding_flow.dart';
import 'package:mobile/home/widgets/gestation_card.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow/sheets/add_sow_sheet.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/sow_controller.dart';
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

Breeding _breeding({String id = 'b1', int bredDaysAgo = 114, String? farrowingDate}) => Breeding.fromJson({
      'id': id,
      'sowId': 's1',
      'sowNumber': 'AYUNS',
      'breed': 'Landrace',
      'breedingDate': _plusDays(-bredDaysAgo),
      'gestationDays': 114,
      'expectedFarrowingDate': _plusDays(114 - bredDaysAgo),
      'boarId': 'bo1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': farrowingDate != null,
      'farrowingDate': ?farrowingDate,
      'ownerId': 'owner-1',
    });

final _sow = Sow.fromJson({
  'id': 's1',
  'tagId': 'AYUNS',
  'breed': 'Landrace',
  'weight': '',
  'status': 'Open',
  'notes': '',
  'archived': false,
  'ownerId': 'owner-1',
});

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => [_sow];
}

class _FakeBoarApi extends BoarApi {
  _FakeBoarApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Boar>> list() async => [
        Boar.fromJson({'id': 'bo1', 'boarNumber': 'BR-1', 'breed': 'Duroc', 'ownerId': 'owner-1'}),
      ];
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.breedings) : super(ApiClient(tokenProvider: _noToken));
  final List<Breeding> breedings;
  @override
  Future<List<Breeding>> list() async => breedings;
}

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi(this.records) : super(ApiClient(tokenProvider: _noToken));
  final List<VaccinationRecord> records;
  @override
  Future<List<VaccinationRecord>> list() async => records;
}

Future<void> _pump(
  WidgetTester tester,
  List<Breeding> breedings,
  Widget Function(BuildContext) child, {
  List<VaccinationRecord> records = const [],
}) async {
  final api = _FakeBreedingApi(breedings);
  final bc = BreedingController(sowApi: _FakeSowApi(), breedingApi: api);
  await bc.load();
  final boars = BoarController(boarApi: _FakeBoarApi(), breedingApi: api);
  await boars.load();
  final sows = SowController(sowApi: _FakeSowApi(), breedingApi: api);
  await sows.load();
  final vax = VaccinationController(api: _FakeVaxApi(records));
  await vax.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider.value(value: bc),
        ChangeNotifierProvider.value(value: boars),
        ChangeNotifierProvider.value(value: sows),
        ChangeNotifierProvider<VaccinationController>.value(value: vax),
      ],
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(body: SingleChildScrollView(child: Builder(builder: child))),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Widget Function(BuildContext) _opener(void Function(BuildContext) open) =>
    (context) => TextButton(onPressed: () => open(context), child: const Text('open'));

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('New Breeding: she farrowed today — the date starts empty, the form says from when; Create waits',
      (tester) async {
    await _pump(tester, [_breeding(farrowingDate: todayString())], _opener(openCreateBreedingSheet));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('stillNeeded')), findsOneWidget);
    await tester.tap(find.text(_en('chooseSow')));
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('AYUNS · Landrace').last);
    await tester.pumpAndSettle();
    // No live piglets recorded: the note says from when she can be bred.
    expect(
      find.text(_en('canBreedFrom', {
        'sow': 'AYUNS',
        'date': formatDate(todayString()),
        'from': formatDate(_plusDays(1)),
      })),
      findsOneWidget,
    );
    // No date can be right yet: the field says from when instead of an empty picker.
    expect(find.text(_en('breedDateAvailableFrom', {'date': formatDate(_plusDays(1))})), findsOneWidget);
    final create = find.widgetWithText(ElevatedButton, _en('createBreeding')).last;
    expect(tester.widget<ElevatedButton>(create).onPressed, isNull);
  });

  testWidgets('Farrowed: Save with nothing typed turns the four numbers red; 27 piglets shows the amber note while typing', (tester) async {
    final b = _breeding();
    await _pump(tester, [b], _opener((c) => openFarrowingResultSheet(c, b)));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    final save = find.widgetWithText(ElevatedButton, _en('saveFarrowingResult'));
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(find.text(_en('enterNumberOrZero')), findsNWidgets(4));
    Finder field(String label) => find.descendant(
          of: find.ancestor(of: find.text(_en(label)), matching: find.byType(Column)).first,
          matching: find.byType(TextFormField),
        );
    await tester.enterText(field('totalBorn'), '27');
    await tester.enterText(field('bornAlive'), '27');
    await tester.enterText(field('stillborn'), '0');
    await tester.enterText(field('mummified'), '0');
    await tester.pumpAndSettle();
    expect(find.text(_en('bigLitterNote', {'n': 27})), findsOneWidget);
    expect(find.text(_en('enterNumberOrZero')), findsNothing);
  });

  testWidgets('Add Sow: a used ID is said while typing (any case); Add saves nothing', (tester) async {
    await _pump(tester, const [], _opener(openAddSowSheet));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    // Choose how she is identified first, then type her tag number.
    await tester.tap(find.byKey(const Key('idType-ear_tag')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('idValue')), 'ayuns');
    await tester.pumpAndSettle();
    expect(find.text(_en('idAlreadyUsed', {'id': 'ayuns'})), findsOneWidget);
    final add = find.widgetWithText(ElevatedButton, _en('addSow'));
    await tester.ensureVisible(add);
    await tester.tap(add);
    await tester.pumpAndSettle();
    // Still open, still red — nothing saved.
    expect(find.text(_en('idAlreadyUsed', {'id': 'ayuns'})), findsOneWidget);
    expect(find.byKey(const Key('idValue')), findsOneWidget);
  });

  testWidgets('Delete breeding with care marked done: same warning + code as a sow, Pregnancy lost instead', (tester) async {
    final b = _breeding(bredDaysAgo: 90);
    final done = VaccinationRecord.fromJson({
      'id': 'pen',
      'sowId': 's1',
      'breedingId': 'b1',
      'type': 'sow',
      'name': 'Transfer to Farrowing Pen',
      'category': 'practice',
      'timingKey': '7d-bf',
      'completed': true,
      'completedDate': todayString(),
    });
    await _pump(tester, [b], (_) => GestationCard(breeding: b, showDelete: true), records: [done]);
    await tester.tap(find.byTooltip(_en('delete')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('deleteWithCode')), findsOneWidget);
    // What goes (the care done on it) — Delete waits for the code.
    expect(find.textContaining(_en('deleteLineCareRecords').replaceAll('{n}', '1')), findsOneWidget);
    expect(tester.widget<ElevatedButton>(find.byKey(const Key('deleteWithCodeConfirm'))).onPressed, isNull);
    expect(find.text(_en('pregnancyLostInstead')), findsOneWidget);
  });

  testWidgets('Delete, waiting for her check, nothing recorded: quick Delete with which one and what else goes (360 dp)',
      (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 740 * 3);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final pending = Breeding.fromJson({
      'id': 'b9',
      'sowId': 's1',
      'sowNumber': 'FOR TEST',
      'breed': 'Landrace',
      'breedingDate': _plusDays(-3),
      'gestationDays': 114,
      'expectedFarrowingDate': _plusDays(111),
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'pending',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
    });
    await _pump(tester, [pending], _opener((context) => deleteBreedingFromCard(context, pending)));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('deleteBreedingQuick')), findsOneWidget);
    expect(find.byKey(const Key('deleteWithCode')), findsNothing);
    expect(find.text('FOR TEST · Landrace'), findsOneWidget);
    expect(find.text(_en('deleteSummaryWaiting').replaceAll('{n}', '3')), findsOneWidget);
    expect(find.textContaining(_en('deleteAlsoHeatMine')), findsOneWidget);
    expect(find.text(_en('deleteBackToOpen')), findsOneWidget);
  });

  testWidgets('Delete, confirmed pregnant with nothing recorded: still the warning + code', (tester) async {
    final b = _breeding(bredDaysAgo: 13);
    await _pump(tester, [b], _opener((context) => deleteBreedingFromCard(context, b)));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('deleteWithCode')), findsOneWidget);
    expect(find.byKey(const Key('deleteSummary')), findsOneWidget);
    expect(find.text(_en('pregnancyLostInstead')), findsOneWidget);
  });

  testWidgets('Edit Breeding: says from when she can be bred (her last farrowing), up front', (tester) async {
    final last = _plusDays(-20);
    final active = Breeding.fromJson({
      'id': 'b2',
      'sowId': 's1',
      'sowNumber': 'AYUNS',
      'breed': 'Landrace',
      'breedingDate': _plusDays(-2),
      'gestationDays': 114,
      'expectedFarrowingDate': _plusDays(112),
      'boarId': 'bo1',
      'notes': '',
      'pregnancyStatus': 'pending',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
    });
    await _pump(tester, [active, _breeding(farrowingDate: last)], _opener((c) => openEditBreedingSheet(c, active)));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(
      find.text(_en('canBreedFrom', {'sow': 'AYUNS', 'date': formatDate(last), 'from': formatDate(_plusDays(-19))})),
      findsOneWidget,
    );
  });
}

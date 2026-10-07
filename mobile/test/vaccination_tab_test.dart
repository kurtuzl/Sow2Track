import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow_condition/vaccination/vaccination_tab.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi([this.records = const []])
      : super(ApiClient(tokenProvider: _noToken));

  final List<VaccinationRecord> records;
  int listCalls = 0;

  @override
  Future<List<VaccinationRecord>> list() async {
    listCalls++;
    return List.of(records);
  }
}

VaccinationRecord _record({
  required String id,
  required String name,
  String breedingId = 'b1',
  String type = VaccinationRecord.typeSow,
  String timingKey = 'farrowing',
}) =>
    VaccinationRecord.fromJson({
      'id': id,
      'sowId': 's1',
      'breedingId': breedingId,
      'type': type,
      'name': name,
      'category': VaccinationRecord.categoryVaccine,
      'timingKey': timingKey,
      'scheduledDate': '2026-09-23',
      'completed': false,
    });

Sow _sow(String id, {String tagId = 'SW-001', String breed = 'Landrace'}) =>
    Sow.fromJson({
      'id': id,
      'tagId': tagId,
      'breed': breed,
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'uid-1',
    });

Breeding _breeding({
  bool completed = false,
  String? farrowingDate,
  String pregnancyStatus = 'confirmed',
}) =>
    Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'SW-001',
      'breed': 'Landrace',
      'breedingDate': '2026-06-01',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-09-23',
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': pregnancyStatus,
      'breedingAttempts': const [],
      'completed': completed,
      'farrowingDate': ?farrowingDate,
      'ownerId': 'uid-1',
    });

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key]!;
  return values == null ? template : formatTranslation(template, values);
}

Widget _host({
  required AuthController auth,
  required VaccinationController vax,
  required ValueNotifier<List<Breeding>> breedings,
  List<Sow>? sows,
}) =>
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: auth),
        ChangeNotifierProvider<VaccinationController>.value(value: vax),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: ValueListenableBuilder<List<Breeding>>(
              valueListenable: breedings,
              builder: (_, list, _) =>
                  VaccinationTab(sows: sows ?? [_sow('s1')], breedings: list),
            ),
          ),
        ),
      ),
    );

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('re-fetches records every time the tab opens, like Web',
      (tester) async {
    final api = _FakeVaxApi();
    final vax = VaccinationController(api: api);
    await vax.load(); // already loaded once (e.g. an earlier visit)
    expect(api.listCalls, 1);

    await tester.pumpWidget(_host(
      auth: fakeAuthController(),
      vax: vax,
      breedings: ValueNotifier([_breeding()]),
    ));
    await tester.pumpAndSettle();

    expect(api.listCalls, 2);
  });

  testWidgets(
      'a breedings reload re-picks the cycle instead of leaving an empty '
      '"current" view (Web resets on [selectedSowId, breedings])',
      (tester) async {
    final vax = VaccinationController(api: _FakeVaxApi());
    final breedings = ValueNotifier([_breeding()]);

    await tester.pumpWidget(
        _host(auth: fakeAuthController(), vax: vax, breedings: breedings));
    await tester.pumpAndSettle();
    expect(
      find.text('${_en('vaxCycleNumberLabel', {'n': 1})} · '
          '${_en('vaxCurrentCycleOption')}'),
      findsOneWidget,
    );

    // The current cycle is farrowed elsewhere; the screen reloads breedings.
    breedings.value = [
      _breeding(completed: true, farrowingDate: '2026-09-20'),
    ];
    await tester.pumpAndSettle();

    expect(find.text(_en('vaxNoActiveCycleMessage')), findsNothing);
    expect(
      find.text(_en('vaxViewingHistoryCycleLabel', {'n': 1})),
      findsOneWidget,
    );
  });

  String chip(String key, int n) => '${_en(key)} ($n)';

  testWidgets(
      'In Gestation / Not in Gestation chips filter which sows Select Sow '
      'offers', (tester) async {
    await tester.pumpWidget(_host(
      auth: fakeAuthController(),
      vax: VaccinationController(api: _FakeVaxApi()),
      breedings: ValueNotifier([_breeding()]), // s1: confirmed, active
      sows: [
        _sow('s1', tagId: 'SW-001'),
        _sow('s2', tagId: 'SW-002', breed: 'Duroc'), // no breeding
        _sow('s3', tagId: 'SW-003', breed: 'Duroc'), // no breeding
      ],
    ));
    await tester.pumpAndSettle();

    final inChip = find.text(chip('inGestationSectionTitle', 1));
    final outChip = find.text(chip('notInGestationSectionTitle', 2));
    expect(inChip, findsOneWidget);
    expect(outChip, findsOneWidget);
    // Starts on the selected sow's own status: only in-gestation sows offered.
    expect(find.text('SW-001 · Landrace'), findsOneWidget);
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    expect(find.text('SW-002 · Duroc'), findsNothing);
    await tester.tap(find.text('SW-001 · Landrace').last);
    await tester.pumpAndSettle();

    // Switching jumps to that group's first sow; options are tag · breed.
    await tester.tap(outChip);
    await tester.pumpAndSettle();
    expect(find.text('SW-002 · Duroc'), findsOneWidget);
    expect(find.text(_en('vaxAddRequiresGestationNote')), findsOneWidget);

    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    expect(find.text('SW-001 · Landrace'), findsNothing);
    await tester.tap(find.text('SW-003 · Duroc').last);
    await tester.pumpAndSettle();
    expect(find.text('SW-003 · Duroc'), findsOneWidget);

    // And back again.
    await tester.tap(inChip);
    await tester.pumpAndSettle();
    expect(find.text('SW-001 · Landrace'), findsOneWidget);
    expect(find.text(_en('vaxAddRequiresGestationNote')), findsNothing);
  });

  testWidgets('a chip with no sows does nothing', (tester) async {
    await tester.pumpWidget(_host(
      auth: fakeAuthController(),
      vax: VaccinationController(api: _FakeVaxApi()),
      breedings: ValueNotifier(const []),
      sows: [_sow('s2', tagId: 'SW-002', breed: 'Duroc')],
    ));
    await tester.pumpAndSettle();

    await tester.tap(find.text(chip('inGestationSectionTitle', 0)));
    await tester.pumpAndSettle();
    expect(find.text('SW-002 · Duroc'), findsOneWidget);
    expect(find.text(_en('vaxAddRequiresGestationNote')), findsOneWidget);
  });

  group('In Gestation restriction (same rule as Web)', () {
    Future<void> pump(
      WidgetTester tester, {
      required List<Breeding> breedings,
      List<VaccinationRecord> records = const [],
    }) async {
      final vax = VaccinationController(api: _FakeVaxApi(records));
      await tester.pumpWidget(_host(
        auth: fakeAuthController(),
        vax: vax,
        breedings: ValueNotifier(breedings),
      ));
      await tester.pumpAndSettle();
    }

    final addChip = find.text(_en('vaxAddShort'));
    final note = find.text(_en('vaxAddRequiresGestationNote'));
    final banner = find.text(_en('vaxRecommendedScheduleTitle'));

    testWidgets('in gestation: status chip, slot adds and Recommended stay',
        (tester) async {
      await pump(tester, breedings: [_breeding()]);

      expect(find.text(chip('inGestationSectionTitle', 1)), findsOneWidget);
      expect(addChip, findsWidgets);
      expect(banner, findsOneWidget);
      expect(note, findsNothing);
    });

    testWidgets(
        'bred but unconfirmed: timeline and records stay, nothing can be added',
        (tester) async {
      await pump(
        tester,
        breedings: [_breeding(pregnancyStatus: 'pending')],
        records: [_record(id: 'v1', name: 'PRRS Vaccine')],
      );

      expect(find.text(chip('notInGestationSectionTitle', 1)), findsOneWidget);
      expect(note, findsOneWidget);
      expect(addChip, findsNothing);
      expect(banner, findsNothing);
      expect(find.text(_en('vaxTimelineTitle')), findsOneWidget);

      // The existing record is still actionable.
      await tester.ensureVisible(find.text('PRRS Vaccine'));
      await tester.tap(find.text('PRRS Vaccine'));
      await tester.pumpAndSettle();
      expect(find.text(_en('markDone')), findsOneWidget);
      expect(find.byTooltip(_en('edit')), findsOneWidget);
      expect(find.byTooltip(_en('delete')), findsOneWidget);
    });

    testWidgets('no breeding cycle: notice and list stay, no "Add Record"',
        (tester) async {
      await pump(tester, breedings: const []);

      expect(find.text(_en('vaxNoBreedingCycleNotice')), findsOneWidget);
      expect(find.text(_en('vaxScheduledRecordsSectionLabel').toUpperCase()),
          findsOneWidget);
      expect(note, findsOneWidget);
      expect(find.text(_en('vaxAddRecordButton')), findsNothing);
    });

    testWidgets('farrowed (not in gestation): Piglets view keeps its adds',
        (tester) async {
      await pump(tester, breedings: [
        _breeding(completed: true, farrowingDate: '2026-09-20'),
      ]);

      // Sows view: read-only.
      expect(note, findsOneWidget);
      expect(addChip, findsNothing);

      await tester.tap(find.text(_en('vaxPigletViewLabel')));
      await tester.pumpAndSettle();

      expect(note, findsNothing);
      expect(addChip, findsWidgets);
      expect(banner, findsOneWidget);
    });
  });
}

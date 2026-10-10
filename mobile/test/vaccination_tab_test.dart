import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow_condition/vaccination/vaccination_tab.dart';
import 'package:mobile/sow_condition/vaccination/vax_record_card.dart';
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
  final created = <VaccinationRecord>[];

  @override
  Future<List<VaccinationRecord>> list() async {
    listCalls++;
    return List.of(records);
  }

  @override
  Future<VaccinationRecord> create({
    String? sowId,
    String? breedingId,
    required String type,
    required String category,
    required String name,
    String? notes,
    String? timingKey,
    String? scheduledDate,
    bool isAdHoc = false,
    String? completedDate,
    String? completedBy,
    String? completionNotes,
  }) async {
    final r = VaccinationRecord.fromJson({
      'id': 'new-${created.length}',
      'sowId': sowId,
      'breedingId': breedingId,
      'type': type,
      'name': name,
      'category': category,
      'timingKey': timingKey,
      'scheduledDate': scheduledDate,
      'completed': isAdHoc,
    });
    created.add(r);
    return r;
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
  String expectedFarrowingDate = '2026-09-23',
}) =>
    Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'SW-001',
      'breed': 'Landrace',
      'breedingDate': '2026-06-01',
      'gestationDays': 114,
      'expectedFarrowingDate': expectedFarrowingDate,
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': pregnancyStatus,
      'breedingAttempts': const [],
      'completed': completed,
      'farrowingDate': ?farrowingDate,
      'ownerId': 'uid-1',
    });

/// Farrowed [n] days ago — relative to today so lactating (≤ 37 days) vs
/// past-weaning stays true whenever the suite runs.
String _farrowedDaysAgo(int n) => vaxAddDays(todayString(), -n);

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
    // In Gestation: one stage header (no cycle chips for a single cycle).
    expect(find.byKey(const Key('vaxStageGestation')), findsOneWidget);

    // The current cycle is farrowed elsewhere; the screen reloads breedings.
    breedings.value = [
      _breeding(completed: true, farrowingDate: _farrowedDaysAgo(20)),
    ];
    await tester.pumpAndSettle();

    expect(find.text(_en('vaxNoActiveCycleMessage')), findsNothing);
    // Farrowed 20 days ago = lactating: still editable, so no
    // "Completed · Read-only" banner — the lactating note instead.
    final readOnlyBanner =
        find.text(_en('vaxViewingHistoryCycleLabel', {'n': 1}));
    expect(readOnlyBanner, findsNothing);
    expect(find.byKey(const Key('vaxLactatingNote')), findsOneWidget);

    // Past weaning: the cycle really is read-only now.
    breedings.value = [
      _breeding(completed: true, farrowingDate: _farrowedDaysAgo(60)),
    ];
    await tester.pumpAndSettle();
    expect(readOnlyBanner, findsOneWidget);
  });

  String chip(String key, int n) => '${_en(key)} ($n)';

  testWidgets(
      'In Gestation / Lactating / Not in Gestation chips filter which sows '
      'Select Sow offers', (tester) async {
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
    expect(find.text(chip('lactatingSectionTitle', 0)), findsOneWidget);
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
    expect(find.text(_en('vaxViewOnlyNote')), findsOneWidget);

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
    expect(find.text(_en('vaxViewOnlyNote')), findsNothing);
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
    expect(find.text(_en('vaxViewOnlyNote')), findsOneWidget);
  });

  group('Lifecycle rules: In Gestation / Lactating / view-only (same as Web)', () {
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
    final note = find.text(_en('vaxViewOnlyNote'));
    final awaitingNote = find.text(_en('vaxAwaitingConfirmationNote'));
    final viewToggle = find.byKey(const Key('vaxViewToggle'));
    final banner = find.text(_en('vaxRecommendedScheduleTitle'));

    testWidgets('in gestation: status chip, slot adds and Recommended stay',
        (tester) async {
      // Farrowing 40 days ahead: every before-farrowing window is still open.
      await pump(tester, breedings: [
        _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
      ]);
      expect(find.byKey(const Key('vaxStageGestation')), findsOneWidget);
      expect(find.byKey(const Key('vaxGestationNote')), findsOneWidget);
      // After Farrowing is there too, planned without dates (they're set
      // from the actual farrowing day).
      expect(find.byKey(const Key('vaxAfterFarrowingPending')), findsOneWidget);
      expect(find.text(_en('vaxAfterFarrowingPendingHint')), findsOneWidget);
      expect(find.text(_en('vaxDateAfterFarrowing')), findsNWidgets(5));

      expect(find.text(chip('inGestationSectionTitle', 1)), findsOneWidget);
      expect(addChip, findsWidgets);
      expect(banner, findsOneWidget);
      expect(note, findsNothing);
      // No piglets yet: no Sows/Piglets switch at all.
      expect(viewToggle, findsNothing);
    });

    testWidgets(
        'bred but unconfirmed: records stay visible but view-only, awaiting note',
        (tester) async {
      await pump(
        tester,
        breedings: [_breeding(pregnancyStatus: 'pending')],
        records: [_record(id: 'v1', name: 'PRRS Vaccine')],
      );

      expect(find.text(chip('notInGestationSectionTitle', 1)), findsOneWidget);
      expect(awaitingNote, findsOneWidget);
      expect(addChip, findsNothing);
      expect(banner, findsNothing);
      // View-only cycle: shown by stage, each a collapsible section.
      expect(find.byKey(const Key('vaxHistory-gestation-b1')), findsOneWidget);
      expect(find.byKey(const Key('vaxHistory-after-b1')), findsOneWidget);

      // The existing record is shown, but nothing can be done to it.
      await tester.ensureVisible(find.text('PRRS Vaccine'));
      await tester.tap(find.text('PRRS Vaccine'));
      await tester.pumpAndSettle();
      expect(find.text(_en('markDone')), findsNothing);
      expect(find.byTooltip(_en('edit')), findsNothing);
      expect(find.byTooltip(_en('delete')), findsNothing);
    });

    testWidgets(
        'Apply Recommended only plans windows that are still open, never a '
        'past date', (tester) async {
      // Farrowing in 12 days: "4/3 Wks Before" windows have passed;
      // "2 Wks Before" (day -14..-11) is still open, so it plans today.
      final efd = vaxAddDays(todayString(), 12);
      final api = _FakeVaxApi();
      final vax = VaccinationController(api: api);
      await tester.pumpWidget(_host(
        auth: fakeAuthController(),
        vax: vax,
        breedings: ValueNotifier([_breeding(expectedFarrowingDate: efd)]),
      ));
      await tester.pumpAndSettle();

      final apply = find.text(_en('vaxApplyRecommendedScheduleButton'));
      await tester.ensureVisible(apply);
      await tester.tap(apply);
      await tester.pumpAndSettle();
      await tester.tap(find.text(_en('vaxApplyScheduleButton')).last);
      await tester.pumpAndSettle();

      expect(api.created, isNotEmpty);
      final today = todayString();
      for (final c in api.created) {
        expect(c.timingKey, isNot(isIn(['4w-bf', '3w-bf'])));
        if (isAfterFarrowingKey(c.type, c.timingKey)) {
          // After Farrowing: no date until she farrows.
          expect(c.scheduledDate, isNull, reason: '${c.timingKey}');
        } else {
          expect(c.scheduledDate!.compareTo(today) >= 0, isTrue,
              reason: '${c.timingKey} planned for ${c.scheduledDate}');
        }
      }
      expect(api.created.any((c) => isAfterFarrowingKey(c.type, c.timingKey)),
          isTrue);
    });

    testWidgets(
        'After Farrowing planned during gestation: the card says "Set after '
        'farrowing" and Mark Done waits for the farrowing', (tester) async {
      await pump(
        tester,
        breedings: [
          _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
        ],
        records: [
          VaccinationRecord.fromJson({
            'id': 'af',
            'sowId': 's1',
            'breedingId': 'b1',
            'type': VaccinationRecord.typeSow,
            'name': 'Iron Shot',
            'category': VaccinationRecord.categoryVaccine,
            'timingKey': '1w-af',
            'scheduledDate': null,
            'completed': false,
          }),
        ],
      );
      final card = find.ancestor(
        of: find.text('Iron Shot'),
        matching: find.byType(VaxRecordCard),
      );
      expect(
        find.descendant(
          of: card,
          matching: find.textContaining(_en('vaxDateAfterFarrowing')),
        ),
        findsOneWidget,
      );
      await tester.ensureVisible(find.text('Iron Shot'));
      await tester.tap(find.text('Iron Shot'));
      await tester.pumpAndSettle();
      final markDone =
          tester.widget<ButtonStyleButton>(find.byKey(const Key('vaxMarkDone')));
      expect(markDone.onPressed, isNull);
      expect(find.text(_en('vaxDoneAfterFarrowingLabel')), findsOneWidget);
    });

    testWidgets(
        'adding an After Farrowing record in gestation: no date picker, Planned '
        'only, saved without a date', (tester) async {
      final api = _FakeVaxApi();
      await tester.pumpWidget(_host(
        auth: fakeAuthController(),
        vax: VaccinationController(api: api),
        breedings: ValueNotifier([
          _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
        ]),
      ));
      await tester.pumpAndSettle();

      final pending = find.byKey(const Key('vaxAfterFarrowingPending'));
      final add = find.descendant(of: pending, matching: find.text(_en('vaxAddShort'))).first;
      await tester.ensureVisible(add);
      await tester.tap(add);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('vaxDateAfterFarrowing')), findsOneWidget);
      expect(find.text(_en('vaxDateAfterFarrowingNote', {'day': 7})), findsOneWidget);
      expect(find.text(_en('vaxDoneAfterFarrowingLabel')), findsOneWidget);

      await tester.enterText(find.byType(TextField).first, 'Iron Shot');
      final save = find.text(_en('save')).last;
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(api.created, hasLength(1));
      expect(api.created.single.timingKey, '1w-af');
      expect(api.created.single.scheduledDate, isNull);
      expect(api.created.single.completed, isFalse);
    });

    testWidgets('bred but unconfirmed with no records: a notice, not an empty timeline',
        (tester) async {
      await pump(tester, breedings: [_breeding(pregnancyStatus: 'pending')]);
      expect(find.byKey(const Key('vaxAwaitingConfirmation')), findsOneWidget);
      expect(find.text(_en('vaxTimelineTitle')), findsNothing);
      expect(addChip, findsNothing);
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

    testWidgets('lactating (farrowed 20 days ago): Sows and Piglets can both add',
        (tester) async {
      await pump(tester, breedings: [
        _breeding(completed: true, farrowingDate: _farrowedDaysAgo(20)),
      ]);

      expect(find.text(chip('lactatingSectionTitle', 1)), findsOneWidget);
      expect(find.byKey(const Key('vaxLactatingNote')), findsOneWidget);
      expect(note, findsNothing);
      // Sows view: after-farrowing columns are writable.
      expect(addChip, findsWidgets);

      await tester.tap(find.text(_en('vaxPigletViewLabel')));
      await tester.pumpAndSettle();
      expect(addChip, findsWidgets);
      expect(banner, findsOneWidget);
    });

    testWidgets(
        'lactating layout: one header, After Farrowing only, before-farrowing '
        'records folded into a view-only summary', (tester) async {
      VaccinationRecord rec(String id, String name, String key,
              {bool done = false}) =>
          VaccinationRecord.fromJson({
            'id': id,
            'sowId': 's1',
            'breedingId': 'b1',
            'type': VaccinationRecord.typeSow,
            'name': name,
            'category': VaccinationRecord.categoryVaccine,
            'timingKey': key,
            'scheduledDate': '2026-09-01',
            'completed': done,
          });
      await pump(
        tester,
        breedings: [
          _breeding(completed: true, farrowingDate: _farrowedDaysAgo(20)),
        ],
        records: [
          rec('bf1', 'E. coli Vaccine', '2w-bf', done: true),
          rec('bf2', 'Dewormer', '7d-bf'),
          rec('af1', 'Vitamin Shot', '1w-af'),
        ],
      );

      expect(find.byKey(const Key('vaxStageLactating')), findsOneWidget);
      expect(
        find.text(_en('vaxLactationValueLabel', {'day': 20, 'total': 37})),
        findsOneWidget,
      );
      expect(find.text(_en('vaxSowAfterFarrowingTab')), findsOneWidget);
      // No cycle chips / read-only banner for her own (current) cycle.
      expect(
        find.text(_en('vaxViewingHistoryCycleLabel', {'n': 1})),
        findsNothing,
      );

      expect(find.text('Vitamin Shot'), findsOneWidget);
      expect(find.text('E. coli Vaccine'), findsNothing);
      final summary = find.byKey(const Key('vaxBeforeFarrowingSummary'));
      expect(summary, findsOneWidget);
      expect(
        find.descendant(
          of: summary,
          matching: find.text(_en('vaxDoneSummary', {'done': 1, 'open': 1})),
        ),
        findsOneWidget,
      );

      await tester.ensureVisible(find.text(_en('beforeFarrowingPhase')).last);
      await tester.tap(find.text(_en('beforeFarrowingPhase')).last);
      await tester.pumpAndSettle();
      expect(find.text('E. coli Vaccine'), findsOneWidget);
      // View-only inside: no adds in that section.
      expect(
        find.descendant(of: summary, matching: find.text(_en('vaxAddShort'))),
        findsNothing,
      );
    });

    testWidgets(
        'a gestating sow with a past cycle: "Past cycles" opens it view-only',
        (tester) async {
      final past = Breeding.fromJson({
        'id': 'b0',
        'sowId': 's1',
        'sowNumber': 'SW-001',
        'breed': 'Landrace',
        'breedingDate': '2025-12-01',
        'gestationDays': 114,
        'expectedFarrowingDate': '2026-03-25',
        'boarId': 'BR-1',
        'notes': '',
        'pregnancyStatus': 'confirmed',
        'breedingAttempts': const [],
        'completed': true,
        'farrowingDate': '2026-03-24',
        'ownerId': 'uid-1',
      });
      await pump(tester, breedings: [
        past,
        _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
      ]);
      expect(find.byKey(const Key('vaxStageGestation')), findsOneWidget);

      await tester.tap(find.byKey(const Key('vaxPastCycles')));
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining(_en('vaxCycleNumberLabel', {'n': 1})).last);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('vaxStageGestation')), findsNothing);
      expect(find.text(_en('vaxPastCycleViewOnlyNote')), findsOneWidget);
      expect(find.byKey(const Key('vaxHistory-gestation-b0')), findsOneWidget);
      expect(addChip, findsNothing);
    });

    testWidgets('past weaning (farrowed 60 days ago): Sows and Piglets are view-only',
        (tester) async {
      await pump(
        tester,
        breedings: [_breeding(completed: true, farrowingDate: _farrowedDaysAgo(60))],
        records: [
          _record(id: 'p1', name: 'Iron Injection', type: VaccinationRecord.typePiglet, timingKey: 'birth'),
        ],
      );

      expect(find.text(chip('notInGestationSectionTitle', 1)), findsOneWidget);
      expect(note, findsOneWidget);
      expect(addChip, findsNothing);

      await tester.tap(find.text(_en('vaxPigletViewLabel')));
      await tester.pumpAndSettle();
      expect(addChip, findsNothing);
      expect(banner, findsNothing);
      await tester.ensureVisible(find.text('Iron Injection'));
      await tester.tap(find.text('Iron Injection'));
      await tester.pumpAndSettle();
      expect(find.text(_en('markDone')), findsNothing);
    });
  });
}

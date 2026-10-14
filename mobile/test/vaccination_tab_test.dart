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
}) => VaccinationRecord.fromJson({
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
}) => Breeding.fromJson({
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
}) => MultiProvider(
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

  testWidgets('re-fetches records every time the tab opens, like Web', (
    tester,
  ) async {
    final api = _FakeVaxApi();
    final vax = VaccinationController(api: api);
    await vax.load(); // already loaded once (e.g. an earlier visit)
    expect(api.listCalls, 1);

    await tester.pumpWidget(
      _host(
        auth: fakeAuthController(),
        vax: vax,
        breedings: ValueNotifier([_breeding()]),
      ),
    );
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
        _host(auth: fakeAuthController(), vax: vax, breedings: breedings),
      );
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
      final readOnlyBanner = find.text(
        _en('vaxViewingHistoryCycleLabel', {'n': 1}),
      );
      expect(readOnlyBanner, findsNothing);
      expect(find.byKey(const Key('vaxLactatingNote')), findsOneWidget);

      // Past weaning: the cycle really is read-only now.
      breedings.value = [
        _breeding(completed: true, farrowingDate: _farrowedDaysAgo(60)),
      ];
      await tester.pumpAndSettle();
      expect(readOnlyBanner, findsOneWidget);
    },
  );

  String chip(String key, int n) => '${_en(key)} ($n)';

  testWidgets(
    'In Gestation & Lactating / Not in Gestation chips filter which sows '
    'Select Sow offers',
    (tester) async {
      await tester.pumpWidget(
        _host(
          auth: fakeAuthController(),
          vax: VaccinationController(api: _FakeVaxApi()),
          breedings: ValueNotifier([_breeding()]), // s1: confirmed, active
          sows: [
            _sow('s1', tagId: 'SW-001'),
            _sow('s2', tagId: 'SW-002', breed: 'Duroc'), // no breeding
            _sow('s3', tagId: 'SW-003', breed: 'Duroc'), // no breeding
          ],
        ),
      );
      await tester.pumpAndSettle();

      final inChip = find.text(chip('vaxActiveSowsChip', 1));
      final outChip = find.text(chip('notInGestationSectionTitle', 2));
      expect(inChip, findsOneWidget);
      expect(outChip, findsOneWidget);
      // Two groups only: no separate Lactating chip.
      expect(find.byKey(const Key('vaxStatus-lactating')), findsNothing);
      // Starts on the selected sow's own group; each option says its stage.
      final s1 = 'SW-001 · Landrace — ${_en('inGestationSectionTitle')}';
      expect(find.text(s1), findsOneWidget);
      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      expect(find.text('SW-002 · Duroc'), findsNothing);
      await tester.tap(find.text(s1).last);
      await tester.pumpAndSettle();

      // Switching jumps to that group's first sow; options are tag · breed.
      await tester.tap(outChip);
      await tester.pumpAndSettle();
      expect(find.text('SW-002 · Duroc'), findsOneWidget);
      expect(find.text(_en('vaxViewOnlyNote')), findsOneWidget);

      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      expect(find.text(s1), findsNothing);
      await tester.tap(find.text('SW-003 · Duroc').last);
      await tester.pumpAndSettle();
      expect(find.text('SW-003 · Duroc'), findsOneWidget);

      // And back again.
      await tester.tap(inChip);
      await tester.pumpAndSettle();
      expect(find.text(s1), findsOneWidget);
      expect(find.text(_en('vaxViewOnlyNote')), findsNothing);
    },
  );

  testWidgets(
    'gestating and lactating sows share one group; each option says which '
    'stage',
    (tester) async {
      final lactating = Breeding.fromJson({
        'id': 'b2',
        'sowId': 's2',
        'sowNumber': 'SW-002',
        'breed': 'Duroc',
        'breedingDate': vaxAddDays(todayString(), -134),
        'gestationDays': 114,
        'expectedFarrowingDate': _farrowedDaysAgo(20),
        'boarId': 'BR-1',
        'notes': '',
        'pregnancyStatus': 'confirmed',
        'breedingAttempts': const [],
        'completed': true,
        'farrowingDate': _farrowedDaysAgo(20),
        'ownerId': 'uid-1',
      });
      await tester.pumpWidget(
        _host(
          auth: fakeAuthController(),
          vax: VaccinationController(api: _FakeVaxApi()),
          breedings: ValueNotifier([_breeding(), lactating]),
          sows: [
            _sow('s1', tagId: 'SW-001'),
            _sow('s2', tagId: 'SW-002', breed: 'Duroc'),
            _sow('s3', tagId: 'SW-003', breed: 'Duroc'), // no breeding
          ],
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(chip('vaxActiveSowsChip', 2)), findsOneWidget);
      expect(find.text(chip('notInGestationSectionTitle', 1)), findsOneWidget);
      await tester.tap(find.byType(DropdownButtonFormField<String>));
      await tester.pumpAndSettle();
      final s2 = 'SW-002 · Duroc — ${_en('lactatingSectionTitle')}';
      expect(find.text(s2), findsWidgets);
      expect(find.text('SW-003 · Duroc'), findsNothing);
      await tester.tap(find.text(s2).last);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('vaxStageLactating')), findsOneWidget);
      expect(find.text(chip('vaxActiveSowsChip', 2)), findsOneWidget);
    },
  );

  testWidgets('a chip with no sows does nothing', (tester) async {
    await tester.pumpWidget(
      _host(
        auth: fakeAuthController(),
        vax: VaccinationController(api: _FakeVaxApi()),
        breedings: ValueNotifier(const []),
        sows: [_sow('s2', tagId: 'SW-002', breed: 'Duroc')],
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text(chip('vaxActiveSowsChip', 0)));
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
      await tester.pumpWidget(
        _host(
          auth: fakeAuthController(),
          vax: vax,
          breedings: ValueNotifier(breedings),
        ),
      );
      await tester.pumpAndSettle();
    }

    final addChip = find.text(_en('vaxAddShort'));
    final note = find.text(_en('vaxViewOnlyNote'));
    final awaitingNote = find.text(_en('vaxAwaitingConfirmationNote'));
    Finder section(String key) => find.byKey(Key('vaxSection-$key'));
    Finder inSection(String key, Finder f) =>
        find.descendant(of: section(key), matching: f);
    String badgeOf(WidgetTester tester, String key) => tester
        .widget<Text>(
          find.descendant(
            of: find.byKey(Key('vaxSectionBadge-$key')),
            matching: find.byType(Text),
          ),
        )
        .data!;
    // One section is shown at a time: pick it on the filter if needed.
    Future<void> pick(WidgetTester tester, String key) async {
      if (section(key).evaluate().isNotEmpty) return;
      final option = find.byKey(Key('vaxFilter-$key'));
      await tester.ensureVisible(option);
      await tester.tap(option);
      await tester.pumpAndSettle();
    }

    final filter = find.byKey(const Key('vaxSectionFilter'));
    List<String> filterKeys(WidgetTester tester) => [
      for (final e
          in find
              .descendant(
                of: filter,
                matching: find.byWidgetPredicate(
                  (w) =>
                      w is InkWell &&
                      w.key is ValueKey<String> &&
                      (w.key as ValueKey<String>).value.startsWith(
                        'vaxFilter-',
                      ),
                ),
              )
              .evaluate())
        (e.widget.key as ValueKey<String>).value,
    ];

    testWidgets(
      'in gestation: a Before / After / Piglets filter, opens on Before '
      'Farrowing (Now); the others wait for farrowing, all plannable',
      (tester) async {
        // Farrowing 40 days ahead: every before-farrowing window is still open.
        await pump(
          tester,
          breedings: [
            _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
          ],
        );
        expect(find.byKey(const Key('vaxStageGestation')), findsOneWidget);
        expect(find.byKey(const Key('vaxGestationNote')), findsOneWidget);
        expect(find.text(chip('vaxActiveSowsChip', 1)), findsOneWidget);
        expect(note, findsNothing);

        // Same three options, always in this order; one section at a time,
        // starting with the one that matters now.
        expect(filterKeys(tester), [
          'vaxFilter-before',
          'vaxFilter-after',
          'vaxFilter-piglets',
        ]);
        expect(section('before'), findsOneWidget);
        expect(section('after'), findsNothing);
        expect(
          find.descendant(
            of: find.byKey(const Key('vaxFilter-before')),
            matching: find.text(_en('vaxSectionNow')),
          ),
          findsOneWidget,
        );
        expect(badgeOf(tester, 'before'), _en('vaxSectionNow'));
        expect(inSection('before', addChip), findsWidgets);

        // Every section can add and has its own Recommended.
        for (final (k, badge) in [
          ('before', 'vaxSectionNow'),
          ('after', 'vaxDateAfterFarrowing'),
          ('piglets', 'vaxDateAfterFarrowing'),
        ]) {
          await pick(tester, k);
          expect(badgeOf(tester, k), _en(badge));
          expect(inSection(k, addChip), findsWidgets);
          expect(find.byKey(Key('vaxSectionRecommended-$k')), findsOneWidget);
          expect(find.byKey(Key('vaxSectionApplyAll-$k')), findsOneWidget);
        }
        // No Sows/Piglets switch any more.
        expect(find.byKey(const Key('vaxViewToggle')), findsNothing);
      },
    );

    testWidgets(
      'bred but unconfirmed: records stay visible but view-only, awaiting note',
      (tester) async {
        await pump(
          tester,
          breedings: [_breeding(pregnancyStatus: 'pending')],
          records: [_record(id: 'v1', name: 'PRRS Vaccine')],
        );

        expect(
          find.text(chip('notInGestationSectionTitle', 1)),
          findsOneWidget,
        );
        expect(awaitingNote, findsOneWidget);
        expect(addChip, findsNothing);
        // View-only: the same three sections, opening on the one with records.
        expect(section('before'), findsOneWidget);
        expect(filter, findsOneWidget);
        expect(badgeOf(tester, 'before'), _en('vaxViewOnlyTag'));
        expect(
          find.byKey(const Key('vaxSectionRecommended-before')),
          findsNothing,
        );

        // The existing record is shown, but nothing can be done to it.
        await pick(tester, 'before');
        await tester.ensureVisible(find.text('PRRS Vaccine'));
        await tester.tap(find.text('PRRS Vaccine'));
        await tester.pumpAndSettle();
        expect(find.text(_en('markDone')), findsNothing);
        expect(find.byTooltip(_en('edit')), findsNothing);
        expect(find.byTooltip(_en('delete')), findsNothing);
      },
    );

    testWidgets(
      'Apply all (Before Farrowing) only plans windows that are still open, '
      'never a past date',
      (tester) async {
        // Farrowing in 12 days: "4/3 Wks Before" windows have passed;
        // "2 Wks Before" (day -14..-11) is still open, so it plans today.
        final api = _FakeVaxApi();
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: api),
            breedings: ValueNotifier([
              _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 12)),
            ]),
          ),
        );
        await tester.pumpAndSettle();

        final apply = find.byKey(const Key('vaxSectionApplyAll-before'));
        await tester.ensureVisible(apply);
        await tester.tap(apply);
        await tester.pumpAndSettle();
        await tester.tap(find.text(_en('vaxApplyScheduleButton')).last);
        await tester.pumpAndSettle();

        expect(api.created, isNotEmpty);
        final today = todayString();
        for (final c in api.created) {
          expect(c.type, VaccinationRecord.typeSow);
          expect(c.timingKey, isNot(isIn(['4w-bf', '3w-bf'])));
          expect(isAfterFarrowingKey(c.type, c.timingKey), isFalse);
          if (isDatedAtFarrowingKey(c.type, c.timingKey)) {
            // Farrowing Day: no date until she farrows.
            expect(c.scheduledDate, isNull, reason: '${c.timingKey}');
          } else {
            expect(
              c.scheduledDate!.compareTo(today) >= 0,
              isTrue,
              reason: '${c.timingKey} planned for ${c.scheduledDate}',
            );
          }
        }
      },
    );

    testWidgets(
      'Apply all for After Farrowing / Piglets in gestation: only that '
      'section, saved without dates',
      (tester) async {
        final api = _FakeVaxApi();
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: api),
            breedings: ValueNotifier([
              _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
            ]),
          ),
        );
        await tester.pumpAndSettle();

        Future<void> applyAll(String key) async {
          await pick(tester, key);
          final apply = find.byKey(Key('vaxSectionApplyAll-$key'));
          await tester.ensureVisible(apply);
          await tester.tap(apply);
          await tester.pumpAndSettle();
          await tester.tap(find.text(_en('vaxApplyScheduleButton')).last);
          await tester.pumpAndSettle();
        }

        await applyAll('after');
        expect(api.created, isNotEmpty);
        for (final c in api.created) {
          expect(c.type, VaccinationRecord.typeSow);
          expect(isAfterFarrowingKey(c.type, c.timingKey), isTrue);
          expect(c.scheduledDate, isNull, reason: '${c.timingKey}');
        }
        final afterCount = api.created.length;

        await applyAll('piglets');
        final piglets = api.created.skip(afterCount).toList();
        expect(piglets, isNotEmpty);
        for (final c in piglets) {
          expect(c.type, VaccinationRecord.typePiglet);
          expect(c.scheduledDate, isNull, reason: '${c.timingKey}');
        }
      },
    );

    testWidgets(
      'After Farrowing planned during gestation: the card says "Waits for '
      'farrowing" and Mark Done waits for the farrowing',
      (tester) async {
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
        await pick(tester, 'after');
        expect(inSection('after', find.text('Iron Shot')), findsOneWidget);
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
        final markDone = tester.widget<ButtonStyleButton>(
          find.byKey(const Key('vaxMarkDone')),
        );
        expect(markDone.onPressed, isNull);
        expect(find.text(_en('vaxDoneAfterFarrowingLabel')), findsOneWidget);
      },
    );

    testWidgets(
      'adding an After Farrowing record in gestation: no date picker, Planned '
      'only, saved without a date',
      (tester) async {
        final api = _FakeVaxApi();
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: api),
            breedings: ValueNotifier([
              _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
            ]),
          ),
        );
        await tester.pumpAndSettle();

        await pick(tester, 'after');
        final add = inSection('after', addChip).first;
        await tester.ensureVisible(add);
        await tester.tap(add);
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('vaxDateAfterFarrowing')), findsOneWidget);
        expect(
          find.text(_en('vaxDateAfterFarrowingNote', {'day': 7})),
          findsOneWidget,
        );
        expect(find.text(_en('vaxDoneAfterFarrowingLabel')), findsOneWidget);

        await tester.enterText(find.byType(TextField).first, 'Iron Shot');

        await tester.pump();
        final save = find.text(_en('save')).last;
        await tester.ensureVisible(save);
        await tester.tap(save);
        await tester.pumpAndSettle();

        expect(api.created, hasLength(1));
        expect(api.created.single.timingKey, '1w-af');
        expect(api.created.single.scheduledDate, isNull);
        expect(api.created.single.completed, isFalse);
      },
    );

    testWidgets('adding a piglet plan in gestation: saved without a date', (
      tester,
    ) async {
      final api = _FakeVaxApi();
      await tester.pumpWidget(
        _host(
          auth: fakeAuthController(),
          vax: VaccinationController(api: api),
          breedings: ValueNotifier([
            _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
          ]),
        ),
      );
      await tester.pumpAndSettle();

      await pick(tester, 'piglets');
      final add = inSection('piglets', addChip).first;
      await tester.ensureVisible(add);
      await tester.tap(add);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('vaxDateAfterFarrowing')), findsOneWidget);

      await tester.enterText(find.byType(TextField).first, 'Iron Injection');

      await tester.pump();
      final save = find.text(_en('save')).last;
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(api.created, hasLength(1));
      expect(api.created.single.type, VaccinationRecord.typePiglet);
      expect(api.created.single.breedingId, 'b1');
      expect(api.created.single.scheduledDate, isNull);
    });

    testWidgets('adding in a slot offers the recommendations for that slot; tapping one fills the name', (
      tester,
    ) async {
      final api = _FakeVaxApi();
      await tester.pumpWidget(
        _host(
          auth: fakeAuthController(),
          vax: VaccinationController(api: api),
          breedings: ValueNotifier([
            _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
          ]),
        ),
      );
      await tester.pumpAndSettle();

      await pick(tester, 'piglets');
      final add = inSection('piglets', addChip).first; // the Birth slot
      await tester.ensureVisible(add);
      await tester.tap(add);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('slotRecommendations')), findsOneWidget);
      await tester.tap(find.byKey(const Key('slotRec-Teeth Cutting')));
      await tester.pumpAndSettle();
      final save = find.text(_en('save')).last;
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();
      expect(api.created.single.name, 'Teeth Cutting');
      expect(api.created.single.category, VaccinationRecord.categoryPractice);
    });

    testWidgets('Farrowing Day waits for the actual day: "When she farrows · Expected …", '
        'its plan "Waits for farrowing"', (tester) async {
      final efd = vaxAddDays(todayString(), 40);
      await pump(
        tester,
        breedings: [_breeding(expectedFarrowingDate: efd)],
        records: [
          VaccinationRecord.fromJson({
            'id': 'ab',
            'sowId': 's1',
            'breedingId': 'b1',
            'type': VaccinationRecord.typeSow,
            'name': 'Antibiotic Injection',
            'category': VaccinationRecord.categoryMedication,
            'timingKey': 'farrowing',
            'scheduledDate': null,
            'completed': false,
          }),
        ],
      );
      // Farrowing Day sits in Before Farrowing.
      expect(
        inSection('before', find.text(_en('vaxWhenSheFarrows'))),
        findsOneWidget,
      );
      expect(
        inSection('before', find.byKey(const Key('vaxExpectedFarrowing'))),
        findsOneWidget,
      );
      expect(
        inSection('before', find.text('Antibiotic Injection')),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.ancestor(
            of: find.text('Antibiotic Injection'),
            matching: find.byType(VaxRecordCard),
          ),
          matching: find.textContaining(_en('vaxDateAfterFarrowing')),
        ),
        findsOneWidget,
      );

      await tester.ensureVisible(find.text('Antibiotic Injection'));
      await tester.tap(find.text('Antibiotic Injection'));
      await tester.pumpAndSettle();
      final markDone = tester.widget<ButtonStyleButton>(
        find.byKey(const Key('vaxMarkDone')),
      );
      expect(markDone.onPressed, isNull);
    });

    testWidgets('after farrowing, an open before-farrowing plan is "Missed"', (
      tester,
    ) async {
      await pump(
        tester,
        breedings: [
          _breeding(completed: true, farrowingDate: _farrowedDaysAgo(20)),
        ],
        records: [_record(id: 'm1', name: 'Dewormer', timingKey: '7d-bf')],
      );
      await pick(tester, 'before');
      expect(
        inSection('before', find.textContaining(_en('vaxMissedStatus'))),
        findsOneWidget,
      );
    });

    testWidgets(
      'care not on the schedule shows under its section\'s "Other care", with "Record care given"',
      (tester) async {
        await pump(
          tester,
          breedings: [
            _breeding(completed: true, farrowingDate: _farrowedDaysAgo(20)),
          ],
          records: [
            VaccinationRecord.fromJson({
              'id': 'x1',
              'sowId': 's1',
              'breedingId': 'b1',
              'type': VaccinationRecord.typeSow,
              'name': 'Antibiotic',
              'category': VaccinationRecord.categoryMedication,
              'timingKey': null,
              'scheduledDate': null,
              'completed': true,
              'completedDate': vaxAddDays(todayString(), -2),
              'isAdHoc': true,
            }),
          ],
        );
        // Lactating: opens on After Farrowing — given after she farrowed.
        final other = find.byKey(const Key('vaxOtherCare-after'));
        expect(other, findsOneWidget);
        expect(
          find.descendant(of: other, matching: find.text('Antibiotic')),
          findsOneWidget,
        );
        expect(find.byKey(const Key('vaxRecordGiven-after')), findsOneWidget);
      },
    );

    testWidgets(
      'bred but unconfirmed with no records: a notice, not an empty timeline',
      (tester) async {
        await pump(tester, breedings: [_breeding(pregnancyStatus: 'pending')]);
        expect(
          find.byKey(const Key('vaxAwaitingConfirmation')),
          findsOneWidget,
        );
        expect(section('before'), findsNothing);
        expect(addChip, findsNothing);
      },
    );

    testWidgets('no breeding cycle: notice and list stay, no "Add Record"', (
      tester,
    ) async {
      await pump(tester, breedings: const []);

      expect(find.text(_en('vaxNoBreedingCycleNotice')), findsOneWidget);
      expect(
        find.text(_en('vaxScheduledRecordsSectionLabel').toUpperCase()),
        findsOneWidget,
      );
      expect(note, findsOneWidget);
      expect(find.text(_en('vaxAddRecordButton')), findsNothing);
    });

    testWidgets(
      'lactating (farrowed 20 days ago): After Farrowing and Piglets are '
      'Now and can add; Before Farrowing is Done',
      (tester) async {
        await pump(
          tester,
          breedings: [
            _breeding(completed: true, farrowingDate: _farrowedDaysAgo(20)),
          ],
        );

        expect(find.text(chip('vaxActiveSowsChip', 1)), findsOneWidget);
        expect(find.byKey(const Key('vaxLactatingNote')), findsOneWidget);
        expect(note, findsNothing);
        // Opens on After Farrowing.
        expect(section('after'), findsOneWidget);
        expect(badgeOf(tester, 'after'), _en('vaxSectionNow'));
        expect(inSection('after', addChip), findsWidgets);
        await pick(tester, 'piglets');
        expect(badgeOf(tester, 'piglets'), _en('vaxSectionNow'));
        expect(inSection('piglets', addChip), findsWidgets);
        expect(
          find.byKey(const Key('vaxSectionRecommended-piglets')),
          findsOneWidget,
        );
        await pick(tester, 'before');
        expect(badgeOf(tester, 'before'), _en('vaxSectionDone'));
        expect(
          find.byKey(const Key('vaxSectionRecommended-before')),
          findsNothing,
        );
      },
    );

    testWidgets(
      'lactating layout: opens on After Farrowing; Before Farrowing is a '
      'view-only summary',
      (tester) async {
        VaccinationRecord rec(
          String id,
          String name,
          String key, {
          bool done = false,
        }) => VaccinationRecord.fromJson({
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
        // No cycle chips / read-only banner for her own (current) cycle.
        expect(
          find.text(_en('vaxViewingHistoryCycleLabel', {'n': 1})),
          findsNothing,
        );

        expect(inSection('after', find.text('Vitamin Shot')), findsOneWidget);
        expect(find.text('E. coli Vaccine'), findsNothing);
        // The filter shows Before Farrowing's 1 open plan.
        expect(
          find.descendant(
            of: find.byKey(const Key('vaxFilter-before')),
            matching: find.text('1'),
          ),
          findsOneWidget,
        );
        await pick(tester, 'before');
        expect(
          inSection(
            'before',
            find.text(_en('vaxDoneMissedSummary', {'done': 1, 'open': 1})),
          ),
          findsOneWidget,
        );

        await pick(tester, 'before');
        expect(find.text('E. coli Vaccine'), findsOneWidget);
        // View-only inside: no adds in that section.
        expect(inSection('before', addChip), findsNothing);
      },
    );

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
        await pump(
          tester,
          breedings: [
            past,
            _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
          ],
        );
        expect(find.byKey(const Key('vaxStageGestation')), findsOneWidget);

        await tester.tap(find.byKey(const Key('vaxPastCycles')));
        await tester.pumpAndSettle();
        await tester.tap(
          find.textContaining(_en('vaxCycleNumberLabel', {'n': 1})).last,
        );
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('vaxStageGestation')), findsNothing);
        expect(find.text(_en('vaxPastCycleViewOnlyNote')), findsOneWidget);
        // Nothing was recorded on that cycle: one message, no empty sections.
        expect(find.byKey(const Key('vaxHistoryEmpty')), findsOneWidget);
        expect(section('before'), findsNothing);
        expect(addChip, findsNothing);
      },
    );

    Future<void> saveSheet(WidgetTester tester) async {
      final save = find.text(_en('save')).last;
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();
    }

    testWidgets(
      'Recommended "Add" for After Farrowing in gestation saves it without '
      'a date (no server refusal)',
      (tester) async {
        final api = _FakeVaxApi();
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: api),
            breedings: ValueNotifier([
              _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 40)),
            ]),
          ),
        );
        await tester.pumpAndSettle();

        await pick(tester, 'after');
        final view = find.byKey(const Key('vaxSectionRecommended-after'));
        await tester.ensureVisible(view);
        await tester.tap(view);
        await tester.pumpAndSettle();
        expect(find.text(_en('vaxRecommendedScheduleTitle')), findsOneWidget);
        final rowAdd = find
            .widgetWithText(OutlinedButton, _en('vaxAddShort'))
            .first;
        await tester.ensureVisible(rowAdd);
        await tester.tap(rowAdd);
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('vaxDateAfterFarrowing')), findsOneWidget);
        await saveSheet(tester);

        expect(api.created, hasLength(1));
        expect(
          isAfterFarrowingKey(
            VaccinationRecord.typeSow,
            api.created.single.timingKey,
          ),
          isTrue,
        );
        expect(api.created.single.scheduledDate, isNull);
      },
    );

    testWidgets(
      'passed recommendations stay listed, only to "Record done"; Apply all '
      'skips them',
      (tester) async {
        // 9 days before farrowing: 4 / 3 / 2 weeks before have passed.
        final api = _FakeVaxApi();
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: api),
            breedings: ValueNotifier([
              _breeding(expectedFarrowingDate: vaxAddDays(todayString(), 9)),
            ]),
          ),
        );
        await tester.pumpAndSettle();
        const passedKeys = ['4w-bf', '3w-bf', '2w-bf'];

        final view = find.byKey(const Key('vaxSectionRecommended-before'));
        await tester.ensureVisible(view);
        await tester.tap(view);
        await tester.pumpAndSettle();
        final passed = find.byKey(const Key('vaxRecommendedPassed'));
        expect(passed, findsOneWidget);
        final recordDone = find.descendant(
          of: passed,
          matching: find.text(_en('vaxRecordDoneShort')),
        );
        expect(recordDone, findsNWidgets(3));
        expect(
          find.descendant(of: passed, matching: find.text(_en('vaxAddShort'))),
          findsNothing,
        );

        // "Record done" opens the Add sheet already set to Completed.
        await tester.ensureVisible(recordDone.first);
        await tester.tap(recordDone.first);
        await tester.pumpAndSettle();
        expect(find.text(_en('vaxPlanningClosedNote')), findsOneWidget);
        await saveSheet(tester);
        expect(api.created, hasLength(1));
        expect(api.created.single.timingKey, isIn(passedKeys));
        expect(api.created.single.completed, isTrue);

        // Apply all only plans what's still open.
        final apply = find.byKey(const Key('vaxSectionApplyAll-before'));
        await tester.ensureVisible(apply);
        await tester.tap(apply);
        await tester.pumpAndSettle();
        await tester.tap(find.text(_en('vaxApplyScheduleButton')).last);
        await tester.pumpAndSettle();
        final applied = api.created.skip(1).toList();
        expect(applied, isNotEmpty);
        for (final c in applied) {
          expect(c.timingKey, isNot(isIn(passedKeys)));
        }
      },
    );

    testWidgets(
      'past weaning (farrowed 60 days ago): every section is view-only',
      (tester) async {
        await pump(
          tester,
          breedings: [
            _breeding(completed: true, farrowingDate: _farrowedDaysAgo(60)),
          ],
          records: [
            _record(
              id: 'p1',
              name: 'Iron Injection',
              type: VaccinationRecord.typePiglet,
              timingKey: 'birth',
            ),
          ],
        );

        expect(
          find.text(chip('notInGestationSectionTitle', 1)),
          findsOneWidget,
        );
        expect(note, findsOneWidget);
        expect(addChip, findsNothing);
        // The same three sections; opens on Piglets (the one with records).
        expect(filterKeys(tester), [
          'vaxFilter-before',
          'vaxFilter-after',
          'vaxFilter-piglets',
        ]);
        expect(section('piglets'), findsOneWidget);
        // An empty section says so instead of showing an empty grid.
        await tester.tap(find.byKey(const Key('vaxFilter-after')));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('vaxSectionEmpty-after')), findsOneWidget);
        await pick(tester, 'piglets');
        expect(badgeOf(tester, 'piglets'), _en('vaxViewOnlyTag'));
        expect(
          find.byKey(const Key('vaxSectionRecommended-piglets')),
          findsNothing,
        );

        await pick(tester, 'piglets');
        expect(addChip, findsNothing);
        await tester.ensureVisible(find.text('Iron Injection'));
        await tester.tap(find.text('Iron Injection'));
        await tester.pumpAndSettle();
        expect(find.text(_en('markDone')), findsNothing);
      },
    );
  });
}

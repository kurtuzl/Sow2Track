import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/notification.dart' show HealthVaccinationLaunch;
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow_condition/vaccination/vaccination_tab.dart';
import 'package:mobile/sow_condition/vaccination/vax_sow_picker.dart';
import 'package:mobile/sow_condition/vaccination/vax_record_card.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

/// Her litter's end from the Weaning Mark done (the same call as her card).
class _WeanBreedingApi extends BreedingApi {
  _WeanBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  final weaned = <(String, String, String, int?)>[];
  @override
  Future<List<Breeding>> list() async => const [];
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
    weaned.add((id, weanedOn, reason, weanedCount));
    return Breeding.fromJson({'id': id});
  }
}

class _NoSowApi extends SowApi {
  _NoSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => const [];
}

Future<String?> _noToken() async => null;

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi([this.records = const []])
    : super(ApiClient(tokenProvider: _noToken));

  final List<VaccinationRecord> records;
  int listCalls = 0;
  final created = <VaccinationRecord>[];
  final recordedDone = <(String, String)>[];
  final completed = <String>[];

  @override
  Future<VaccinationRecord> complete(String id, {String? pen}) async {
    completed.add(id);
    final r = records.firstWhere((x) => x.id == id);
    return VaccinationRecord.fromJson({
      'id': r.id,
      'sowId': r.sowId,
      'breedingId': r.breedingId,
      'type': r.type,
      'name': r.name,
      'category': r.category,
      'timingKey': r.timingKey,
      'scheduledDate': r.scheduledDate,
      'completed': true,
      'completedDate': todayString(),
    });
  }

  @override
  Future<VaccinationRecord> recordDone(String id, String completedDate) async {
    recordedDone.add((id, completedDate));
    final r = records.firstWhere((x) => x.id == id);
    return VaccinationRecord.fromJson({
      'id': r.id,
      'sowId': r.sowId,
      'breedingId': r.breedingId,
      'type': r.type,
      'name': r.name,
      'category': r.category,
      'timingKey': r.timingKey,
      'scheduledDate': r.scheduledDate,
      'completed': true,
      'completedDate': completedDate,
    });
  }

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

/// The sow picked in Select Sow.
String _picked(WidgetTester tester) =>
    tester.widget<VaxSowPicker>(find.byType(VaxSowPicker)).value;

/// Opens Select Sow's list.
Future<void> _openPicker(WidgetTester tester) async {
  await tester.tap(find.byKey(const Key('vaxSowPicker')));
  await tester.pumpAndSettle();
}

void main() {
  // Each test starts without a remembered sow.
  setUp(resetVaxSowMemory);

  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets(
    'compact phone layout: one grey status bar, legend behind ⓘ, empty slots on one thin line',
    (tester) async {
      await tester.pumpWidget(
        _host(
          auth: fakeAuthController(),
          vax: VaccinationController(api: _FakeVaxApi()),
          breedings: ValueNotifier([_breeding()]),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('vaxStatusBar')), findsOneWidget);
      // Her care plan in one block, titled with its cycle.
      expect(find.byKey(const Key('vaxBlockPlan')), findsOneWidget);
      expect(
        find.textContaining(
          _en('vaxCarePlanTitle').split(' ·').first.toUpperCase(),
        ),
        findsOneWidget,
      );
      // The colour key only when asked.
      expect(find.byKey(const Key('vaxLegend')), findsNothing);
      await tester.ensureVisible(
        find.byKey(const Key('vaxLegendToggle')).first,
      );
      await tester.tap(find.byKey(const Key('vaxLegendToggle')).first);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('vaxLegend')), findsOneWidget);
      // Nothing planned 4 weeks before: one thin line.
      expect(find.byKey(const Key('vaxSlotThin-4w-bf')), findsOneWidget);
    },
  );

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
      // Starts on the selected sow's own group; the picker lists only it.
      expect(_picked(tester), 's1');
      await _openPicker(tester);
      expect(find.byKey(const Key('vaxSowOption-s1')), findsOneWidget);
      expect(find.byKey(const Key('vaxSowOption-s2')), findsNothing);
      await tester.tap(find.byKey(const Key('vaxSowOption-s1')));
      await tester.pumpAndSettle();

      // Switching jumps to that group's first sow.
      await tester.tap(outChip);
      await tester.pumpAndSettle();
      expect(_picked(tester), 's2');
      expect(find.text(_en('vaxViewOnlyNote')), findsOneWidget);

      await _openPicker(tester);
      expect(find.byKey(const Key('vaxSowOption-s1')), findsNothing);
      await tester.tap(find.byKey(const Key('vaxSowOption-s3')));
      await tester.pumpAndSettle();
      expect(_picked(tester), 's3');

      // And back again.
      await tester.tap(inChip);
      await tester.pumpAndSettle();
      expect(_picked(tester), 's1');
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
      // Grouped by stage: the lactating sow under After Farrowing.
      await _openPicker(tester);
      expect(
        find.text(_en('lactatingSectionTitle').toUpperCase()),
        findsOneWidget,
      );
      expect(find.byKey(const Key('vaxSowOption-s2')), findsOneWidget);
      expect(find.byKey(const Key('vaxSowOption-s3')), findsNothing);
      await tester.tap(find.byKey(const Key('vaxSowOption-s2')));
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
    expect(_picked(tester), 's2');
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

    // The small round "+" on each timeline row.
    final addChip = find.byKey(const Key('vaxAddChip'));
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
        // "Now" is said once, on the tab — no badge on the section.
        expect(find.byKey(const Key('vaxSectionBadge-before')), findsNothing);
        expect(inSection('before', addChip), findsWidgets);

        // Every section can add and has its own Recommended.
        for (final (k, badge) in [
          ('before', 'vaxSectionNow'),
          ('after', 'vaxDateAfterFarrowing'),
          ('piglets', 'vaxDateAfterFarrowing'),
        ]) {
          await pick(tester, k);
          if (badge == 'vaxSectionNow') {
            expect(find.byKey(Key('vaxSectionBadge-$k')), findsNothing);
          } else {
            expect(badgeOf(tester, k), _en(badge));
          }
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

    testWidgets(
      'adding in a slot offers the recommendations for that slot; tapping one fills the name',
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
      },
    );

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
        inSection('before', find.textContaining(_en('vaxWhenSheFarrows'))),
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
        // Her cycle says what she is: waiting for her pregnancy check —
        // and the plan says where to check her.
        expect(find.byKey(const Key('vaxWaitingCheck')), findsOneWidget);
        expect(find.byKey(const Key('vaxGoCheckHer')), findsOneWidget);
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
        // "Now" is said once, on the tab — no badge on the section.
        expect(find.byKey(const Key('vaxSectionBadge-after')), findsNothing);
        expect(inSection('after', addChip), findsWidgets);
        await pick(tester, 'piglets');
        // "Now" is said once, on the tab — no badge on the section.
        expect(find.byKey(const Key('vaxSectionBadge-piglets')), findsNothing);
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
          find.text(_en('vaxLactationValueLabel', {'day': 20, 'total': 30})),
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
      'a gestating sow with a past cycle: the cycle row opens it view-only, with the way back',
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

        expect(find.byKey(const Key('vaxCycleRow')), findsOneWidget);
        await tester.tap(find.byKey(const Key('vaxCycle-b0')));
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('vaxStageGestation')), findsNothing);
        expect(find.byKey(const Key('vaxPastCycleStrip')), findsOneWidget);
        expect(find.text(_en('vaxViewingPastCycle', {'n': 1})), findsOneWidget);
        // Nothing was recorded on that cycle: one message, no empty sections.
        expect(find.byKey(const Key('vaxHistoryEmpty')), findsOneWidget);
        expect(section('before'), findsNothing);
        expect(addChip, findsNothing);

        // The way back.
        await tester.tap(find.byKey(const Key('vaxBackToCurrent')));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('vaxStageGestation')), findsOneWidget);
        expect(find.byKey(const Key('vaxPastCycleStrip')), findsNothing);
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

  group('Select Sow order: the sow that needs you soonest first', () {
    Breeding bred(String id, String tag, int daysAgo) => Breeding.fromJson({
      'id': 'b-$id',
      'sowId': id,
      'sowNumber': tag,
      'breed': 'Landrace',
      'breedingDate': vaxAddDays(todayString(), -daysAgo),
      'gestationDays': 114,
      'expectedFarrowingDate': vaxAddDays(todayString(), 114 - daysAgo),
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'uid-1',
    });

    test('overdue first, then due soon, then stage, then the nearest day', () {
      VaxSowOption o(
        String id, {
        int overdue = 0,
        int soon = 0,
        VaxSowStage stage = VaxSowStage.gestation,
        int? day,
      }) => VaxSowOption(
        id: id,
        tagId: id,
        breed: '',
        stage: stage,
        day: day,
        overdue: overdue,
        dueSoon: soon,
      );
      final list = [
        o('open', stage: VaxSowStage.none),
        o('day10', day: 10),
        o('day60', day: 60),
        o('soon', soon: 1, day: 5),
        o('late', overdue: 1, day: 3),
        o('nursing', stage: VaxSowStage.lactating, day: 20),
      ]..sort(compareVaxSows);
      expect(list.map((e) => e.id), [
        'late',
        'soon',
        'day60',
        'day10',
        'nursing',
        'open',
      ]);
    });

    testWidgets(
      'the page opens on the top sow; the list follows the same order',
      (tester) async {
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: _FakeVaxApi()),
            breedings: ValueNotifier([
              bred('sa', 'A-AAA', 10),
              bred('sb', 'B-BBB', 60),
            ]),
            sows: [
              _sow('sa', tagId: 'A-AAA'),
              _sow('sb', tagId: 'B-BBB'),
            ],
          ),
        );
        await tester.pumpAndSettle();
        // B-BBB is nearest to farrowing (Day 60).
        expect(_picked(tester), 'sb');
        await _openPicker(tester);
        final b = tester
            .getTopLeft(find.byKey(const Key('vaxSowOption-sb')))
            .dy;
        final a = tester
            .getTopLeft(find.byKey(const Key('vaxSowOption-sa')))
            .dy;
        expect(b, lessThan(a));
      },
    );

    // Care for one sow, due in [inDays] (negative = overdue).
    VaccinationRecord care(String sowId, int inDays) =>
        VaccinationRecord.fromJson({
          'id': 'r-$sowId',
          'sowId': sowId,
          'breedingId': 'b-$sowId',
          'type': VaccinationRecord.typeSow,
          'name': 'E. coli vaccine',
          'category': VaccinationRecord.categoryVaccine,
          'timingKey': 'farrowing',
          'scheduledDate': vaxAddDays(todayString(), inDays),
          'completed': false,
        });
    // A: overdue, C: due this week, B: nothing due.
    Widget farm() => _host(
      auth: fakeAuthController(),
      vax: VaccinationController(
        api: _FakeVaxApi([care('sa', -3), care('sc', 2)]),
      ),
      breedings: ValueNotifier([
        bred('sa', 'A-AAA', 10),
        bred('sb', 'B-BBB', 60),
        bred('sc', 'C-CCC', 30),
      ]),
      sows: [
        _sow('sa', tagId: 'A-AAA'),
        _sow('sb', tagId: 'B-BBB'),
        _sow('sc', tagId: 'C-CCC'),
      ],
    );
    Future<void> pick(WidgetTester tester, String id) async {
      await _openPicker(tester);
      await tester.tap(find.byKey(Key('vaxSowOption-$id')));
      await tester.pumpAndSettle();
    }

    testWidgets(
      'red / amber counts on the tab (no separate care box — Select Sow already says who)',
      (tester) async {
        await tester.pumpWidget(farm());
        await tester.pumpAndSettle();
        expect(_picked(tester), 'sa');
        final active = find.byKey(const Key('vaxStatus-active'));
        for (final kind in ['overdue', 'due']) {
          expect(
            find.descendant(
              of: active,
              matching: find.byKey(Key('vaxStatusCount-$kind')),
            ),
            findsOneWidget,
          );
        }
        expect(find.byKey(const Key('vaxCareDue')), findsNothing);
      },
    );

    testWidgets('nothing due on the farm: no red / amber counts', (
      tester,
    ) async {
      await tester.pumpWidget(
        _host(
          auth: fakeAuthController(),
          vax: VaccinationController(api: _FakeVaxApi()),
          breedings: ValueNotifier([bred('sa', 'A-AAA', 10)]),
          sows: [_sow('sa', tagId: 'A-AAA')],
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('vaxStatusCount-overdue')), findsNothing);
      expect(find.byKey(const Key('vaxStatusCount-due')), findsNothing);
    });

    testWidgets('nothing due for her: one tap to the next sow that needs you', (
      tester,
    ) async {
      await tester.pumpWidget(farm());
      await tester.pumpAndSettle();
      // The top sow has care due: no hint.
      expect(find.byKey(const Key('vaxNextSow')), findsNothing);
      await pick(tester, 'sb');
      expect(find.byKey(const Key('vaxNextSow')), findsOneWidget);
      expect(find.textContaining('A-AAA'), findsWidgets);
      await tester.tap(find.byKey(const Key('vaxNextSowButton')));
      await tester.pumpAndSettle();
      expect(_picked(tester), 'sa');
    });

    testWidgets('opens again on the sow you were on (not the top one)', (
      tester,
    ) async {
      await tester.pumpWidget(farm());
      await tester.pumpAndSettle();
      await pick(tester, 'sb');
      // Leave the page and come back.
      await tester.pumpWidget(const SizedBox());
      await tester.pumpWidget(farm());
      await tester.pumpAndSettle();
      expect(_picked(tester), 'sb');
    });
  });

  group('An ended cycle and her last litter', () {
    Breeding litter(
      String id,
      int farrowedDaysAgo, {
      bool completed = true,
      int? bornAlive,
    }) => Breeding.fromJson({
          'id': id,
          'bornAlive': ?bornAlive,
          'sowId': 's1',
          'sowNumber': 'SW-001',
          'breed': 'Landrace',
          'breedingDate': vaxAddDays(todayString(), -114 - farrowedDaysAgo),
          'gestationDays': 114,
          'expectedFarrowingDate': vaxAddDays(todayString(), -farrowedDaysAgo),
          'farrowingDate': vaxAddDays(todayString(), -farrowedDaysAgo),
          'boarId': 'BR-1',
          'notes': '',
          'pregnancyStatus': 'confirmed',
          'breedingAttempts': const [],
          'completed': completed,
          'ownerId': 'uid-1',
        });
    VaccinationRecord piglet(
      String id,
      String breedingId,
      String key,
      int inDays,
    ) => VaccinationRecord.fromJson({
      'id': id,
      'sowId': 's1',
      'breedingId': breedingId,
      'type': VaccinationRecord.typePiglet,
      'name': 'Iron Injection',
      'category': VaccinationRecord.categoryMedication,
      'timingKey': key,
      'scheduledDate': vaxAddDays(todayString(), inDays),
      'completed': false,
    });

    testWidgets(
      'Weaning: Mark done opens her litter window (Weaned picked) — how many is asked, and it saves her litter',
      (tester) async {
        final weaning = VaccinationRecord.fromJson({
          'id': 'wean',
          'sowId': 's1',
          'breedingId': 'bL',
          'type': VaccinationRecord.typeSow,
          'name': 'Weaning',
          'category': VaccinationRecord.categoryPractice,
          'timingKey': '30d-af',
          'scheduledDate': vaxAddDays(todayString(), 6),
          'completed': false,
        });
        final api = _FakeVaxApi([weaning]);
        final breedingApi = _WeanBreedingApi();
        var weaned = 0;
        await tester.pumpWidget(
          MultiProvider(
            providers: [
              ChangeNotifierProvider<AuthController>.value(
                value: fakeAuthController(),
              ),
              ChangeNotifierProvider<VaccinationController>.value(
                value: VaccinationController(api: api),
              ),
              ChangeNotifierProvider<BreedingController>.value(
                value: BreedingController(
                  sowApi: _NoSowApi(),
                  breedingApi: breedingApi,
                ),
              ),
            ],
            child: MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: VaccinationTab(
                    sows: [_sow('s1')],
                    breedings: [litter('bL', 24, completed: true, bornAlive: 9)],
                    onWeaned: () async => weaned++,
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text('Weaning').last);
        await tester.tap(find.text('Weaning').last);
        await tester.pumpAndSettle();
        // Planned automatically, and locked like the pen plans.
        expect(find.text(_en('careAddedAuto')), findsOneWidget);
        expect(find.text(_en('weaningLocked')), findsOneWidget);
        expect(find.text(_en('delete')), findsNothing);
        await tester.ensureVisible(find.byKey(const Key('vaxMarkDone')));
        await tester.tap(find.byKey(const Key('vaxMarkDone')));
        await tester.pumpAndSettle();
        // The same window as her After Farrowing card, Weaned picked: how
        // many is needed to save.
        expect(find.text("SW-001's piglets"), findsOneWidget);
        final count = find.byKey(const Key('afterFarrowingCount'));
        await tester.ensureVisible(count);
        await tester.enterText(count, '8');
        await tester.pumpAndSettle();
        final save = find.byKey(const Key('afterFarrowingWeanSave'));
        await tester.ensureVisible(save);
        await tester.tap(save);
        await tester.pumpAndSettle();
        expect(breedingApi.weaned, [('bL', todayString(), 'weaned', 8)]);
        expect(api.recordedDone, isEmpty);
        expect(weaned, 1);
      },
    );

    testWidgets(
      'focused (from her Sows in Gestation card): just her — back, View all sows',
      (tester) async {
        await tester.pumpWidget(
          MultiProvider(
            providers: [
              ChangeNotifierProvider<AuthController>.value(
                value: fakeAuthController(),
              ),
              ChangeNotifierProvider<VaccinationController>.value(
                value: VaccinationController(api: _FakeVaxApi()),
              ),
            ],
            // "View all sows" goes to the Vaccination & Care page itself.
            child: MaterialApp.router(
              routerConfig: GoRouter(
                routes: [
                  GoRoute(
                    path: '/',
                    builder: (_, _) => Scaffold(
                      body: SingleChildScrollView(
                        child: VaccinationTab(
                          sows: [
                            _sow('s1', tagId: 'AYUNS'),
                            _sow('s2', tagId: 'OTHER'),
                          ],
                          breedings: [litter('bL', 5, completed: true)],
                          initialSowId: 's1',
                          focused: true,
                        ),
                      ),
                    ),
                  ),
                  GoRoute(
                    path: '/care',
                    builder: (_, state) => Scaffold(
                      body: Text(
                        'care:${(state.extra as HealthVaccinationLaunch).sowId}',
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('vaxFocusedSow')), findsOneWidget);
        expect(find.byKey(const Key('vaxSowPicker')), findsNothing);
        // The app bar ← is the way back — no second back link.
        expect(find.byKey(const Key('vaxBackToGestation')), findsNothing);
        // View all sows: the Vaccination & Care page itself, her selected.
        await tester.tap(find.byKey(const Key('vaxViewAllSows')));
        await tester.pumpAndSettle();
        expect(find.text('care:s1'), findsOneWidget);
      },
    );

    testWidgets(
      "an ended cycle's open plan: Not done · cycle ended, Record as done asks the day",
      (tester) async {
        final api = _FakeVaxApi([piglet('left', 'bL', 'd3', -57)]);
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: api),
            breedings: ValueNotifier([litter('bL', 60)]),
          ),
        );
        await tester.pumpAndSettle();
        // No badge for leftovers that can't be done any more.
        expect(
          find.descendant(
            of: find.byType(VaxSowPicker),
            matching: find.textContaining('overdue'),
          ),
          findsNothing,
        );
        // The piglets section holds it.
        final tab = find.byKey(const Key('vaxFilter-piglets'));
        if (tab.evaluate().isNotEmpty) await tester.tap(tab);
        await tester.pumpAndSettle();
        expect(
          find.textContaining(_en('vaxNotDoneCycleEnded')),
          findsOneWidget,
        );
        await tester.ensureVisible(find.text('Iron Injection'));
        await tester.tap(find.text('Iron Injection'));
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.byKey(const Key('vaxRecordDone')));
        await tester.tap(find.byKey(const Key('vaxRecordDone')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('vaxRecordDoneSave')));
        await tester.pumpAndSettle();
        expect(api.recordedDone, [('left', vaxAddDays(todayString(), -57))]);
      },
    );

    testWidgets(
      'bred again while her piglets still nurse: their care stays open',
      (tester) async {
        final rebred = Breeding.fromJson({
          'id': 'bN',
          'sowId': 's1',
          'sowNumber': 'SW-001',
          'breed': 'Landrace',
          'breedingDate': vaxAddDays(todayString(), -2),
          'gestationDays': 114,
          'expectedFarrowingDate': vaxAddDays(todayString(), 112),
          'boarId': 'BR-1',
          'notes': '',
          'pregnancyStatus': 'pending',
          'breedingAttempts': const [],
          'completed': false,
          'ownerId': 'uid-1',
        });
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(
              api: _FakeVaxApi([piglet('pig', 'bL', 'd21', 1)]),
            ),
            breedings: ValueNotifier([litter('bL', 20), rebred]),
          ),
        );
        await tester.pumpAndSettle();
        // Her litter still nurses: she's with In Gestation & After
        // Farrowing (its due care counted on that tab).
        expect(
          find.descendant(
            of: find.byKey(const Key('vaxStatus-active')),
            matching: find.byKey(const Key('vaxStatusCount-due')),
          ),
          findsOneWidget,
        );
        // Not "Open": her piglets still nurse.
        expect(
          find.descendant(
            of: find.byType(VaxSowPicker),
            matching: find.textContaining(_en('vaxPigletsNursing')),
          ),
          findsOneWidget,
        );
        // Counts on the picker (due this week), and a hint on her current cycle.
        expect(
          find.descendant(
            of: find.byType(VaxSowPicker),
            matching: find.text(_en('vaxDueWeekCount', {'n': 1})),
          ),
          findsOneWidget,
        );
        // Her last litter is its own cycle card: tap it to open that cycle.
        await tester.ensureVisible(find.byKey(const Key('vaxCycle-bL')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('vaxCycle-bL')));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('vaxPastCycleStrip')), findsOneWidget);
        expect(find.textContaining('weaning'), findsWidgets);
      },
    );

    testWidgets(
      "bred again while nursing: her litter's care (hers and the piglets') is listed on her current cycle, Flushing not needed",
      (tester) async {
        final rebred = Breeding.fromJson({
          'id': 'bN',
          'sowId': 's1',
          'sowNumber': 'SW-001',
          'breed': 'Landrace',
          'breedingDate': vaxAddDays(todayString(), -2),
          'gestationDays': 114,
          'expectedFarrowingDate': vaxAddDays(todayString(), 112),
          'boarId': 'BR-1',
          'notes': '',
          'pregnancyStatus': 'pending',
          'breedingAttempts': const [],
          'completed': false,
          'ownerId': 'uid-1',
        });
        VaccinationRecord own(
          String id,
          String key,
          String name,
          int inDays,
          String category,
        ) => VaccinationRecord.fromJson({
          'id': id,
          'sowId': 's1',
          'breedingId': 'bL',
          'type': VaccinationRecord.typeSow,
          'name': name,
          'category': category,
          'timingKey': key,
          'scheduledDate': vaxAddDays(todayString(), inDays),
          'completed': false,
        });
        final api = _FakeVaxApi([
          own(
            'own',
            '2w-af',
            'Deworming',
            -6,
            VaccinationRecord.categoryMedication,
          ),
          piglet('pig', 'bL', 'd21', 1),
          own(
            'wean',
            '30d-af',
            'Weaning',
            10,
            VaccinationRecord.categoryPractice,
          ),
          own(
            'flush',
            '35d-af',
            'Flushing',
            13,
            VaccinationRecord.categoryPractice,
          ),
        ]);
        await tester.pumpWidget(
          _host(
            auth: fakeAuthController(),
            vax: VaccinationController(api: api),
            breedings: ValueNotifier([litter('bL', 20), rebred]),
          ),
        );
        await tester.pumpAndSettle();
        // Not mixed into the cycle she's in now: her last litter is its own
        // cycle card, red with what's overdue.
        final tile = find.byKey(const Key('vaxCycle-bL'));
        expect(tile, findsOneWidget);
        expect(
          find.descendant(
            of: tile,
            matching: find.text(_en('vaxCycleLitterOverdueSub', {'n': 1})),
          ),
          findsOneWidget,
        );
        expect(find.text('Deworming'), findsNothing);
        // Tap it: that cycle opens on the section with the overdue care.
        await tester.ensureVisible(tile);
        await tester.pumpAndSettle();
        await tester.tap(tile);
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('vaxPastCycleStrip')), findsOneWidget);
        expect(find.byKey(const Key('vaxSection-after')), findsOneWidget);
        // Flushing: not needed, she's bred again.
        expect(
          find.textContaining(_en('vaxNotNeededAlreadyBred')),
          findsWidgets,
        );
        // Mark done her own after-farrowing care, on its card.
        await tester.ensureVisible(find.text('Deworming'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Deworming'));
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.byKey(const Key('vaxMarkDone')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('vaxMarkDone')));
        await tester.pumpAndSettle();
        expect(api.completed, ['own']);
        // Select Sow says both: nursing and bred again.
        expect(
          find.descendant(
            of: find.byType(VaxSowPicker),
            matching: find.textContaining(
              _en('vaxBredAgainOn', {'date': formatDate(rebred.breedingDate)}),
            ),
          ),
          findsOneWidget,
        );
      },
    );
  });
}

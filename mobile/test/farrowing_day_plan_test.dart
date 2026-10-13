import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/breeding/sheets/farrowing_result_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/home/widgets/gestation_card.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

// Farrowing Day plan (e.g. Antibiotic Injection): shown on the Sow in
// Gestation card and ticked off on Record Farrowing — only when planned.

Future<String?> _noToken() async => null;

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi(this.records) : super(ApiClient(tokenProvider: _noToken));
  final List<VaccinationRecord> records;
  String? completedId;
  @override
  Future<List<VaccinationRecord>> list() async => List.of(records);
  @override
  Future<VaccinationRecord> complete(String id) async {
    completedId = id;
    final r = records.firstWhere((r) => r.id == id);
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

  String? undoneId;
  @override
  Future<VaccinationRecord> undo(String id) async {
    undoneId = id;
    final r = records.firstWhere((r) => r.id == id);
    return VaccinationRecord.fromJson({
      'id': r.id,
      'sowId': r.sowId,
      'breedingId': r.breedingId,
      'type': r.type,
      'name': r.name,
      'category': r.category,
      'timingKey': r.timingKey,
      'scheduledDate': r.scheduledDate,
      'completed': false,
    });
  }
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => const [];
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.breeding) : super(ApiClient(tokenProvider: _noToken));
  final Breeding breeding;
  List<String>? sentIds;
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
  }) async {
    sentIds = completeVaccinationIds;
    return breeding;
  }
}

final _breeding = Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'SW-001',
  'breed': 'Landrace',
  'breedingDate': '2026-09-09',
  'gestationDays': 114,
  'expectedFarrowingDate': '2027-01-01',
  'boarId': 'BR-1',
  'notes': '',
  'pregnancyStatus': 'confirmed',
  'breedingAttempts': const [],
  'completed': false,
  'ownerId': 'uid-1',
});

VaccinationRecord _rec(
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
  'category': VaccinationRecord.categoryMedication,
  'timingKey': key,
  'scheduledDate': null,
  'completed': done,
});

String _en(String key) => kTranslations['en']![key]!;

Breeding _breedingDueIn(int days) => Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'SW-001',
  'breed': 'Landrace',
  'breedingDate': vaxAddDays(todayString(), days - 114),
  'gestationDays': 114,
  'expectedFarrowingDate': vaxAddDays(todayString(), days),
  'boarId': 'BR-1',
  'notes': '',
  'pregnancyStatus': 'confirmed',
  'breedingAttempts': const [],
  'completed': false,
  'ownerId': 'uid-1',
});

late _FakeVaxApi _lastVaxApi;

Future<_FakeBreedingApi> _pump(
  WidgetTester tester,
  List<VaccinationRecord> records, {
  bool openSheet = false,
  Breeding? breeding,
  ThemeData? theme,
}) async {
  final b = breeding ?? _breeding;
  final breedingApi = _FakeBreedingApi(b);
  _lastVaxApi = _FakeVaxApi(records);
  final vax = VaccinationController(api: _lastVaxApi);
  await vax.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        ChangeNotifierProvider<VaccinationController>.value(value: vax),
        ChangeNotifierProvider<BreedingController>.value(
          value: BreedingController(
            sowApi: _FakeSowApi(),
            breedingApi: breedingApi,
          ),
        ),
      ],
      child: MaterialApp(
        theme: theme,
        home: Scaffold(
          body: Builder(
            builder: (context) => openSheet
                ? Center(
                    child: TextButton(
                      // Farrowing today is Day 114 (sows farrow Day 105–125).
                      onPressed: () => openFarrowingResultSheet(context, _breedingDueIn(0)),
                      child: const Text('open'),
                    ),
                  )
                : SingleChildScrollView(child: GestationCard(breeding: b)),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return breedingApi;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('farrowingDayPlanOf: only this cycle\'s open Farrowing Day records', () {
    final plan = farrowingDayPlanOf([
      _rec('ab', 'Antibiotic Injection', 'farrowing'),
      _rec('done', 'Oxytocin', 'farrowing', done: true),
      _rec('bf', 'E. coli', '2w-bf'),
    ], 'b1');
    expect(plan.map((r) => r.id), ['ab']);
  });

  testWidgets('sow card shows the Farrowing Day plan when one is planned', (
    tester,
  ) async {
    await _pump(tester, [_rec('ab', 'Antibiotic Injection', 'farrowing')]);
    expect(find.byKey(const Key('farrowingDayPlanLine')), findsOneWidget);
    expect(find.text(_en('farrowingDayPlanTitle')), findsOneWidget);
    expect(find.textContaining('Antibiotic Injection'), findsOneWidget);
  });

  testWidgets('sow card is unchanged when nothing is planned', (tester) async {
    await _pump(tester, [_rec('bf', 'E. coli', '2w-bf')]);
    expect(find.byKey(const Key('farrowingDayPlanLine')), findsNothing);
    expect(find.text(_en('farrowingDayPlanTitle')), findsNothing);
  });

  testWidgets(
    'Record Farrowing: ticked plan items are sent to be marked done',
    (tester) async {
      final api = await _pump(tester, [
        _rec('ab', 'Antibiotic Injection', 'farrowing'),
      ], openSheet: true);
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('farrowingDayChecklist')), findsOneWidget);
      await tester.tap(find.byKey(const Key('farrowingDayPlan-ab')));
      await tester.pump();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), '10');
      await tester.enterText(fields.at(1), '9');
      await tester.enterText(fields.at(2), '1');
      await tester.enterText(fields.at(3), '0');
      await tester.pump();
      final save = find.text(_en('saveFarrowingResult'));
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(api.sentIds, ['ab']);
    },
  );

  testWidgets('Record Farrowing without a plan: no checklist', (tester) async {
    await _pump(tester, const [], openSheet: true);
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('farrowingDayChecklist')), findsNothing);
  });

  group('Transfer to Farrowing Pen', () {
    VaccinationRecord pen({bool done = false, String? date = '2026-12-25'}) =>
        VaccinationRecord.fromJson({
          'id': 'pen',
          'sowId': 's1',
          'breedingId': 'b1',
          'type': VaccinationRecord.typeSow,
          'name': 'Transfer to Farrowing Pen',
          'category': VaccinationRecord.categoryPractice,
          'timingKey': '7d-bf',
          'scheduledDate': date,
          'completed': done,
          'completedDate': done ? '2026-12-26' : null,
        });

    test('penTransferStatus: one day (7 days before) — markable from it, overdue after', () {
      const efd = '2027-01-01';
      var st = penTransferStatus(pen(), efd, '2026-12-01');
      expect(st.state, PenTransferState.upcoming);
      expect(st.canMarkMoved, isFalse);
      expect((st.target, st.daysBeforeFarrowing), ('2026-12-25', 7));
      // No early move: 3 days before the day it still can't be marked.
      st = penTransferStatus(pen(), efd, '2026-12-22');
      expect(
        (st.state, st.canMarkMoved, st.daysUntil),
        (PenTransferState.upcoming, false, 3),
      );
      st = penTransferStatus(pen(), efd, '2026-12-25');
      expect(
        (st.state, st.canMarkMoved, st.daysUntil),
        (PenTransferState.due, true, 0),
      );
      st = penTransferStatus(pen(), efd, '2026-12-26');
      expect((st.state, st.overdueDays), (PenTransferState.overdue, 1));
      expect(
        penTransferStatus(pen(done: true), efd, '2027-01-03').state,
        PenTransferState.done,
      );
    });

    test('the pen transfer is done from 7 days before, like any record', () {
      expect(
        completableFromOf(
          type: 'sow',
          timingKey: '7d-bf',
          scheduledDate: null,
          refDate: '2027-01-01',
          name: 'Transfer to Farrowing Pen',
        ),
        '2026-12-25',
      );
      expect(
        completableFromOf(
          type: 'sow',
          timingKey: '7d-bf',
          scheduledDate: null,
          refDate: '2027-01-01',
          name: 'Deworming',
        ),
        '2026-12-25',
      );
    });

    String headText(WidgetTester tester) =>
        tester.widget<Text>(find.byKey(const Key('penTransferHead'))).data!;
    String subText(WidgetTester tester) =>
        tester.widget<Text>(find.byKey(const Key('penTransferSub'))).data!;

    testWidgets(
      'on the day: "Move to farrowing pen today", Mark as moved completes it',
      (tester) async {
        // Expected farrowing in 7 days → today is the pen-transfer day.
        final efd = vaxAddDays(todayString(), 7);
        await _pump(tester, [
          pen(date: vaxAddDays(efd, -7)),
        ], breeding: _breedingDueIn(7));
        expect(headText(tester), _en('penHeadToday'));
        expect(
          subText(tester),
          '${formatReadableDate(todayString(), 'en')} · 7 days before farrowing',
        );

        // A tap only asks first — Cancel saves nothing.
        await tester.tap(find.byKey(const Key('penTransferMarkMoved')));
        await tester.pumpAndSettle();
        expect(find.text(_en('penConfirmTitle')), findsOneWidget);
        await tester.tap(find.text(_en('cancel')));
        await tester.pumpAndSettle();
        expect(_lastVaxApi.completedId, isNull);

        await tester.tap(find.byKey(const Key('penTransferMarkMoved')));
        await tester.pumpAndSettle();
        await tester.tap(find.text(_en('penTransferMarkMoved')).last);
        await tester.pumpAndSettle();
        expect(_lastVaxApi.completedId, 'pen');
        expect(find.byKey(const Key('penTransferMarkMoved')), findsNothing);
        expect(headText(tester), _en('penHeadDone'));

        // Undo right on the card.
        await tester.tap(find.byKey(const Key('penTransferUndo')));
        await tester.pumpAndSettle();
        expect(_lastVaxApi.undoneId, 'pen');
        expect(headText(tester), _en('penHeadToday'));
      },
    );

    testWidgets(
      "with the app's real theme (full-width buttons): the pen line still lays out — "
      'its buttons size to their text instead of stopping the whole list',
      (tester) async {
        final efd = vaxAddDays(todayString(), 10);
        // Overdue (Mark as moved) …
        await _pump(
          tester,
          [pen(date: vaxAddDays(efd, -7))],
          breeding: _breedingDueIn(10),
          theme: Sow2TrackTheme.light(),
        );
        expect(tester.takeException(), isNull);
        final button = tester.getSize(
          find.byKey(const Key('penTransferMarkMoved')),
        );
        expect(button.width.isFinite && button.width < 300, isTrue);
        expect(
          tester
              .getSize(find.byKey(const Key('penTransferLine')))
              .height
              .isFinite,
          isTrue,
        );
        // … and once moved (Undo).
        await _pump(
          tester,
          [pen(date: vaxAddDays(efd, -7), done: true)],
          breeding: _breedingDueIn(10),
          theme: Sow2TrackTheme.light(),
        );
        expect(tester.takeException(), isNull);
        expect(
          tester.getSize(find.byKey(const Key('penTransferUndo'))).width < 300,
          isTrue,
        );
      },
    );

    testWidgets('3 days before the day: still greyed out — no early move', (
      tester,
    ) async {
      final efd = vaxAddDays(todayString(), 10);
      final target = vaxAddDays(efd, -7);
      await _pump(tester, [pen(date: target)], breeding: _breedingDueIn(10));
      expect(
        headText(tester),
        'Move to farrowing pen on ${formatReadableDate(target, 'en')}',
      );
      final button = tester.widget<ElevatedButton>(
        find.byKey(const Key('penTransferMarkMoved')),
      );
      expect(button.onPressed, isNull);
    });

    testWidgets('far ahead: one sentence, one date; button greyed out', (
      tester,
    ) async {
      final efd = vaxAddDays(todayString(), 30);
      final target = vaxAddDays(efd, -7);
      await _pump(tester, [pen(date: target)], breeding: _breedingDueIn(30));
      expect(
        headText(tester),
        'Move to farrowing pen on ${formatReadableDate(target, 'en')}',
      );
      expect(subText(tester), 'In 23 days · 7 days before farrowing');
      final button = tester.widget<ElevatedButton>(
        find.byKey(const Key('penTransferMarkMoved')),
      );
      expect(button.onPressed, isNull);
      // The button always says what it does; the headline says which day.
      expect(
        find.descendant(
          of: find.byKey(const Key('penTransferMarkMoved')),
          matching: find.text(_en('penTransferMarkMoved')),
        ),
        findsOneWidget,
      );
    });

    testWidgets('no pen-transfer plan: no line', (tester) async {
      await _pump(tester, const []);
      expect(find.byKey(const Key('penTransferLine')), findsNothing);
    });
  });
}

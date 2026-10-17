import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/sow_condition/vaccination/vax_record_card.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

// Same lifecycle rules as Web (vaccinationTimeline.ts) and the server
// (vaccinationRules.js).

Breeding _b(
  String id, {
  bool completed = false,
  String pregnancyStatus = 'confirmed',
  String? farrowingDate,
}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': 's1',
      'sowNumber': 'SW-001',
      'breed': 'Landrace',
      'breedingDate': '2025-12-22',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-04-15',
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': pregnancyStatus,
      'breedingAttempts': const [],
      'completed': completed,
      'farrowingDate': ?farrowingDate,
      'ownerId': 'uid-1',
    });

VaccinationRecord _rec({bool completed = false}) => VaccinationRecord.fromJson({
      'id': 'v1',
      'sowId': 's1',
      'breedingId': 'b1',
      'type': VaccinationRecord.typeSow,
      'name': 'PRRS Vaccine',
      'category': VaccinationRecord.categoryVaccine,
      'timingKey': '2w-bf',
      'scheduledDate': '2099-01-01',
      'completed': completed,
    });

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key]!;
  return values == null ? template : formatTranslation(template, values);
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('sowLifecycleOf', () {
    test('a confirmed, unfinished breeding is In Gestation', () {
      final r = sowLifecycleOf([_b('b1')], '2026-04-01');
      expect(r.status, SowLifecycle.gestation);
      expect(r.breeding?.id, 'b1');
    });

    test('a pending (or unsuccessful) breeding is view-only', () {
      final r = sowLifecycleOf([_b('b1', pregnancyStatus: 'pending')], '2026-04-01');
      expect(r.status, SowLifecycle.none);
    });

    test('farrowed within 37 days is Lactating, day 38 is not', () {
      final farrowed = [_b('b1', completed: true, farrowingDate: '2026-04-15')];
      expect(sowLifecycleOf(farrowed, '2026-04-15').status, SowLifecycle.lactating);
      expect(sowLifecycleOf(farrowed, '2026-05-22').status, SowLifecycle.lactating);
      expect(sowLifecycleOf(farrowed, '2026-05-23').status, SowLifecycle.none);
    });

    test('rebred after farrowing: the new breeding wins', () {
      final r = sowLifecycleOf([
        _b('b2', pregnancyStatus: 'pending'),
        _b('b1', completed: true, farrowingDate: '2026-04-15'),
      ], '2026-04-30');
      expect(r.status, SowLifecycle.none);
      expect(r.breeding?.id, 'b2');
    });

    test('no breedings: view-only', () {
      expect(sowLifecycleOf(const [], '2026-04-01').status, SowLifecycle.none);
    });
  });

  group('completableFromOf', () {
    // Not planned yet (no date): its column window start.
    String? from(String type, String key) => completableFromOf(
          type: type,
          timingKey: key,
          scheduledDate: null,
          refDate: '2026-04-15',
        );

    test('planned: its planned day — never early', () {
      expect(
        completableFromOf(
          type: VaccinationRecord.typeSow,
          timingKey: '2w-bf',
          scheduledDate: '2026-04-03',
          refDate: '2026-04-15',
        ),
        '2026-04-03',
      );
    });

    test('a before column opens at its own offset', () {
      expect(from(VaccinationRecord.typeSow, '2w-bf'), '2026-04-01');
    });

    test('farrowing is the day itself; an after column opens the day after the previous one', () {
      expect(from(VaccinationRecord.typeSow, 'farrowing'), '2026-04-15');
      expect(from(VaccinationRecord.typeSow, '1w-af'), '2026-04-16');
      expect(from(VaccinationRecord.typePiglet, 'd7'), '2026-04-19');
    });

    test('no timing column or anchor: the scheduled date', () {
      expect(
        completableFromOf(
          type: VaccinationRecord.typeSow,
          timingKey: null,
          scheduledDate: '2026-05-01',
          refDate: '2026-04-15',
        ),
        '2026-05-01',
      );
      expect(
        completableFromOf(
          type: VaccinationRecord.typeSow,
          timingKey: '2w-bf',
          scheduledDate: '2026-05-01',
          refDate: null,
        ),
        '2026-05-01',
      );
    });
  });

  group('planDateOf (planned dates are today or later)', () {
    const ref = '2026-04-15'; // 2w-bf window 04-01..04-04, column date 04-01
    test('column date still ahead: the column date', () {
      expect(planDateOf(sowCols, '2w-bf', ref, '2026-03-20'), '2026-04-01');
    });
    test('window open but column date passed: today', () {
      expect(planDateOf(sowCols, '2w-bf', ref, '2026-04-03'), '2026-04-03');
    });
    test('window fully passed: null (record it as done instead)', () {
      expect(planDateOf(sowCols, '2w-bf', ref, '2026-04-05'), isNull);
      expect(planDateOf(sowCols, 'farrowing', ref, '2026-04-16'), isNull);
    });
  });

  group('VaxRecordCard', () {
    Future<void> pumpCard(
      WidgetTester tester, {
      VaccinationRecord? record,
      bool readOnly = false,
      String? completableFrom,
    }) async {
      await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: VaxRecordCard(
                record: record ?? _rec(),
                busy: false,
                readOnly: readOnly,
                completableFrom: completableFrom,
                onComplete: () {},
                onUndo: () {},
                onEdit: () {},
                onDelete: () {},
              ),
            ),
          ),
        ),
      ));
      await tester.pumpAndSettle();
      await tester.tap(find.text('PRRS Vaccine'));
      await tester.pumpAndSettle();
    }

    testWidgets('before its window: Mark Done disabled with "Can be done from"',
        (tester) async {
      final future = vaxAddDays(todayString(), 5);
      await pumpCard(tester, completableFrom: future);
      final button = tester.widget<ButtonStyleButton>(find.byKey(const Key('vaxMarkDone')));
      expect(button.onPressed, isNull);
      expect(
        find.text(_en('vaxCompletableFromLabel', {'date': formatDate(future)})),
        findsOneWidget,
      );
    });

    testWidgets('window open: Mark Done enabled', (tester) async {
      await pumpCard(tester, completableFrom: todayString());
      final button = tester.widget<ButtonStyleButton>(find.byKey(const Key('vaxMarkDone')));
      expect(button.onPressed, isNotNull);
      expect(find.text(_en('markDone')), findsOneWidget);
    });

    testWidgets('read-only: no Mark Done, Undo, Edit or Delete', (tester) async {
      await pumpCard(tester, readOnly: true);
      expect(find.byKey(const Key('vaxMarkDone')), findsNothing);
      expect(find.byTooltip(_en('edit')), findsNothing);
      expect(find.byTooltip(_en('delete')), findsNothing);

      await pumpCard(tester, readOnly: true, record: _rec(completed: true));
      expect(find.text(_en('undoCompletion')), findsNothing);
    });
  });

  group('VaxRecordCard — one status vocabulary', () {
    VaccinationRecord rec(String? date) => VaccinationRecord.fromJson({
          'id': 'v9',
          'sowId': 's1',
          'breedingId': 'b1',
          'type': VaccinationRecord.typeSow,
          'name': 'Dewormer',
          'category': VaccinationRecord.categoryMedication,
          'timingKey': '2w-bf',
          'scheduledDate': date,
          'completed': false,
        });
    Future<void> pump(WidgetTester tester, VaccinationRecord r,
        {String? completableFrom, bool awaiting = false}) async {
      await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: VaxRecordCard(
              record: r,
              busy: false,
              completableFrom: completableFrom,
              awaitingFarrowing: awaiting,
              onComplete: () {},
              onUndo: () {},
              onEdit: () {},
              onDelete: () {},
            ),
          ),
        ),
      ));
      await tester.pumpAndSettle();
    }

    String day(int n) => vaxAddDays(todayString(), n);
    for (final (n, text) in [
      (10, 'Planned · in 10 days'),
      (3, 'Due in 3 days'),
      (1, 'Due tomorrow'),
      (0, 'Today'),
      (-1, '1 day overdue'),
      (-4, '4 days overdue'),
    ]) {
      testWidgets(' days → ""', (tester) async {
        await pump(tester, rec(day(n)));
        expect(find.textContaining(text), findsOneWidget);
      });
    }

    testWidgets('"Can do early" only when it can be done before its day',
        (tester) async {
      await pump(tester, rec(day(3)), completableFrom: day(-1));
      expect(find.byKey(const Key('vaxCanDoEarly')), findsOneWidget);
      // Says since when.
      expect(
        find.text(_en('vaxCanDoEarlySince', {'date': formatDate(day(-1))})),
        findsOneWidget,
      );
      await pump(tester, rec(day(3)), completableFrom: day(1));
      expect(find.byKey(const Key('vaxCanDoEarly')), findsNothing);
    });

    testWidgets('waiting for the farrowing: "Waits for farrowing"',
        (tester) async {
      await pump(tester, rec(null), awaiting: true);
      expect(find.textContaining(_en('vaxDateAfterFarrowing')), findsOneWidget);
      // Not a farrowing-day plan: no "tick it on the form" line.
      expect(find.byKey(const Key('vaxFarrowingFormHint')), findsNothing);
    });

    testWidgets(
        'farrowing-day plan waiting: says where it gets done (the Farrowing Result form)',
        (tester) async {
      final r = VaccinationRecord.fromJson({
        'id': 'x',
        'sowId': 's1',
        'breedingId': 'b1',
        'type': VaccinationRecord.typeSow,
        'name': 'Antibiotic Injection',
        'category': VaccinationRecord.categoryMedication,
        'timingKey': 'farrowing',
        'scheduledDate': null,
        'completed': false,
      });
      await pump(tester, r, awaiting: true);
      expect(find.text(_en('farrowingDayFormHint')), findsOneWidget);
    });
  });

  group('vaxRecordStatus — the one shared status (same as Web)', () {
    String day(int n) => vaxAddDays(todayString(), n);
    VaccinationRecord r(String? date, {bool done = false}) =>
        VaccinationRecord.fromJson({
          'id': 'x',
          'sowId': 's1',
          'breedingId': 'b1',
          'type': VaccinationRecord.typeSow,
          'name': 'Dewormer',
          'category': VaccinationRecord.categoryMedication,
          'timingKey': '2w-bf',
          'scheduledDate': date,
          'completed': done,
          'completedDate': done ? day(-1) : null,
        });
    final today = todayString();

    test('kind + words for every case', () {
      expect(vaxRecordStatus(r(day(10)), today: today).labelKey, 'vaxStatusPlannedIn');
      expect(vaxRecordStatus(r(day(3)), today: today).kind, VaxStatusKind.dueSoon);
      expect(vaxRecordStatus(r(day(1)), today: today).labelKey, 'vaxStatusDueTomorrow');
      expect(vaxRecordStatus(r(day(0)), today: today).kind, VaxStatusKind.today);
      expect(vaxRecordStatus(r(day(-1)), today: today).labelKey, 'vaxStatusOverdueOne');
      expect(vaxRecordStatus(r(day(-4)), today: today).labelValues, {'n': 4});
      expect(vaxRecordStatus(r(day(5), done: true), today: today).kind, VaxStatusKind.done);
      expect(vaxRecordStatus(r(day(-9)), today: today, missed: true).kind, VaxStatusKind.missed);
      final waiting = vaxRecordStatus(r(null), today: today, awaitingFarrowing: true);
      expect((waiting.kind, waiting.blockedKey), (VaxStatusKind.waiting, 'vaxDoneAfterFarrowingLabel'));
    });

    test('"Can do early" vs blocked', () {
      final early = vaxRecordStatus(r(day(3)), today: today, completableFrom: day(-1));
      expect((early.canDoEarly, early.blockedKey), (true, null));
      final blocked = vaxRecordStatus(r(day(3)), today: today, completableFrom: day(1));
      expect((blocked.canDoEarly, blocked.blockedKey), (false, 'vaxCompletableFromLabel'));
    });
  });

  group('sowStageOf — one stage for a sow everywhere (same as Web)', () {
    test('In Gestation / Lactating / Awaiting Check / Not in Gestation', () {
      final today = todayString();
      String day(int n) => vaxAddDays(today, n);
      expect(sowStageOf([_b('b1')], today), SowStage.gestation);
      expect(sowStageOf([_b('b1', completed: true, farrowingDate: day(-5))], today), SowStage.lactating);
      expect(sowStageOf([_b('b1', pregnancyStatus: 'pending')], today), SowStage.awaiting);
      expect(sowStageOf([_b('b1', pregnancyStatus: 'unsuccessful')], today), SowStage.none);
      expect(sowStageOf([_b('b1', completed: true, farrowingDate: day(-60))], today), SowStage.none);
      expect(sowStageOf(const [], today), SowStage.none);
    });
  });
}

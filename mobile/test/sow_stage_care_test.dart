// Sow Details care — Mobile: the current stage's checklist (Mark done /
// Undo), each history cycle's care records, and the "Next" line on sow cards.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/care_summary.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow/widgets/reproductive_history.dart';
import 'package:mobile/sow/widgets/sow_list_card.dart';
import 'package:mobile/sow/widgets/stage_care_card.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key]!;
  return values == null ? template : formatTranslation(template, values);
}

final _today = todayString();
String _d(int days) => vaxAddDays(_today, days);

// Farrowed 20 days ago: After Farrowing.
Breeding _farrowed() => Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'S-001',
  'breed': 'Landrace',
  'breedingDate': _d(-134),
  'gestationDays': 114,
  'expectedFarrowingDate': _d(-20),
  'farrowingDate': _d(-20),
  'boarId': '',
  'notes': '',
  'pregnancyStatus': 'confirmed',
  'breedingAttempts': const [],
  'completed': true,
  'ownerId': 'owner-1',
  'createdAt': '2026-01-01T00:00:00.000Z',
});

VaccinationRecord _rec(
  String id,
  String name,
  String timingKey,
  int day, {
  String type = 'sow',
  bool completed = false,
}) => VaccinationRecord.fromJson({
  'id': id,
  'sowId': 's1',
  'breedingId': 'b1',
  'type': type,
  'name': name,
  'category': 'vaccine',
  'notes': '',
  'timingKey': timingKey,
  'scheduledDate': _d(day),
  'completed': completed,
  'completedDate': completed ? _d(day) : null,
  'completedBy': completed ? 'Kurtaker • Caretaker' : null,
  'isAdHoc': false,
});

final _records = [
  _rec('bf', 'Deworming', '10d-bf', -30), // missed
  _rec('af1', 'Mycoplasma Vaccine', '1w-af', -13, completed: true),
  _rec('af2', 'Parvo/Lepto Vaccine', '2w-af', -6), // overdue
  _rec('pig', 'PRRS Vaccine', 'd21', 1, type: 'piglet'),
];

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi() : super(ApiClient(tokenProvider: _noToken));
  final List<String> completed = [];

  @override
  Future<List<VaccinationRecord>> list() async => _records;

  @override
  Future<VaccinationRecord> complete(String id, {String? pen}) async {
    completed.add(id);
    final r = _records.firstWhere((r) => r.id == id);
    return VaccinationRecord.fromJson({
      'id': r.id,
      'sowId': r.sowId,
      'breedingId': r.breedingId,
      'type': r.type,
      'name': r.name,
      'category': r.category,
      'notes': '',
      'timingKey': r.timingKey,
      'scheduledDate': r.scheduledDate,
      'completed': true,
      'completedDate': _today,
      'isAdHoc': false,
    });
  }
}

Future<void> _pump(WidgetTester tester, Widget child) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    ),
  );
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('care summary', () {
    test('groups by stage, counts done / missed / overdue, finds what is next', () {
      final items = careItemsOf(_records, _farrowed(), _today);
      expect(
        [for (final i in items) (i.record.id, i.group, i.status.kind)],
        [
          ('bf', CareGroup.before, VaxStatusKind.missed),
          ('af1', CareGroup.after, VaxStatusKind.done),
          ('af2', CareGroup.after, VaxStatusKind.overdue),
          ('pig', CareGroup.piglets, VaxStatusKind.dueSoon),
        ],
      );
      final counts = careCountsOf(items);
      expect((counts.total, counts.done, counts.missed, counts.overdue), (4, 1, 1, 1));
      expect(nextCareItem(items)?.record.id, 'af2');
      // Her current stage only: After Farrowing → sow-after + piglets.
      expect(
        [for (final i in stageCareItems(_records, [_farrowed()], _today)) i.record.id],
        ['af1', 'af2', 'pig'],
      );
    });

    test('a past cycle: anything never done is Missed', () {
      final items = careItemsOf(_records, _farrowed(), _today, past: true);
      expect(items.firstWhere((i) => i.record.id == 'pig').status.kind, VaxStatusKind.missed);
    });
  });

  testWidgets('After Farrowing card: Sow + Piglets care, the count in the title, Mark done, Undo, Open in Health', (tester) async {
    final api = _FakeVaxApi();
    final vax = VaccinationController(api: api);
    await vax.load();
    var openedHealth = false;
    await _pump(
      tester,
      ListenableBuilder(
        listenable: vax,
        builder: (_, _) => SowStageCare(
          sowBreedings: [_farrowed()],
          records: vax.records,
          controller: vax,
          dayOf: (_) => 0,
          onOpenHealth: () => openedHealth = true,
        ),
      ),
    );

    final title = find.byKey(const Key('care-summary'));
    expect(find.textContaining(_en('careTitleAfter'), findRichText: true), findsOneWidget);
    expect(
      tester.widget<Text>(title).textSpan!.toPlainText(),
      '${_en('careDoneCount', {'done': 1, 'total': 3})} · ${_en('careOverdueCount', {'n': 1})}',
    );
    // Only 3: all shown (Sow and Piglets), no "Show all".
    expect(find.byKey(const Key('care-row-pig')), findsOneWidget);
    expect(find.byKey(const Key('care-show-all')), findsNothing);
    // Before-farrowing care isn't part of this stage.
    expect(find.text('Deworming'), findsNothing);

    // A done item can be undone.
    expect(
      find.descendant(of: find.byKey(const Key('care-row-af1')), matching: find.text(_en('undoCompletion'))),
      findsOneWidget,
    );

    await tester.tap(find.descendant(of: find.byKey(const Key('care-row-af2')), matching: find.text(_en('markDone'))));
    await tester.pumpAndSettle();
    expect(api.completed, ['af2']);
    expect(
      find.textContaining(_en('careDoneCount', {'done': 2, 'total': 3}), findRichText: true),
      findsOneWidget,
    );

    await tester.tap(find.text('${_en('careOpenInHealth')} →'));
    expect(openedHealth, isTrue);
  });

  testWidgets('shows the next 3 (still to do first); Show all opens the rest by group, Show less folds it', (tester) async {
    final vax = VaccinationController(api: _FakeVaxApi());
    final many = [
      for (var n = 1; n <= 5; n++) _rec('n$n', 'Plan $n', '2w-af', n),
      _rec('pig', 'PRRS Vaccine', 'd21', 9, type: 'piglet'),
    ];
    await _pump(
      tester,
      SowStageCare(sowBreedings: [_farrowed()], records: many, controller: vax, dayOf: (_) => 0, onOpenHealth: () {}),
    );
    expect(find.byKey(const Key('care-row-n1')), findsOneWidget);
    expect(find.byKey(const Key('care-row-n3')), findsOneWidget);
    expect(find.byKey(const Key('care-row-n4')), findsNothing);
    expect(find.text(_en('careShowAll', {'n': 6})), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('care-show-all')));
    await tester.tap(find.byKey(const Key('care-show-all')));
    await tester.pump();
    expect(find.byKey(const Key('care-row-n5')), findsOneWidget);
    expect(find.byKey(const Key('care-group-after')), findsOneWidget);
    expect(find.byKey(const Key('care-group-piglets')), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('care-show-all')));
    await tester.tap(find.byKey(const Key('care-show-all')));
    await tester.pump();
    expect(find.byKey(const Key('care-row-n5')), findsNothing);
  });

  testWidgets('Open sow: no card; bred and awaiting a check: a note', (tester) async {
    final vax = VaccinationController(api: _FakeVaxApi());
    await _pump(
      tester,
      SowStageCare(sowBreedings: const [], records: _records, controller: vax, dayOf: (_) => 0, onOpenHealth: () {}),
    );
    expect(find.byKey(const Key('stage-care-card')), findsNothing);
    expect(find.byKey(const Key('care-awaiting-note')), findsNothing);

    final pending = Breeding.fromJson({
      'id': 'b2',
      'sowId': 's1',
      'sowNumber': 'S-001',
      'breed': 'Landrace',
      'breedingDate': _d(-10),
      'gestationDays': 114,
      'expectedFarrowingDate': _d(104),
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'pending',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
    });
    await _pump(
      tester,
      SowStageCare(sowBreedings: [pending], records: _records, controller: vax, dayOf: (_) => 0, onOpenHealth: () {}),
    );
    expect(find.byKey(const Key('care-awaiting-note')), findsOneWidget);
  });

  testWidgets('history: cycle care summary + View Care Records sheet (view only)', (tester) async {
    await _pump(
      tester,
      Builder(
        builder: (context) => ReproductiveHistory(
          breedings: [_farrowed()],
          dayOf: (_) => 0,
          progressOf: (_) => 0,
          onViewAssessments: (_, _) {},
          careOf: (b) => careItemsOf(_records, b, _today, past: true),
          onViewCare: (b, n) => openCareRecordsSheet(
            context,
            cycleNumber: n,
            items: careItemsOf(_records, b, _today, past: true),
          ),
        ),
      ),
    );
    expect(
      // The count is on the button now: View care records · 1 of 4 · 3 missed.
      find.text('${_en('viewCareCount', {'done': 1, 'total': 4})} · ${_en('careMissedCount', {'n': 3})}'),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('view-care-b1')));
    await tester.pumpAndSettle();
    final sheet = find.byKey(const Key('care-records-sheet'));
    expect(find.descendant(of: sheet, matching: find.text(_en('careRecordsTitle', {'n': 1}))), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.text(_en('beforeFarrowingPhase'))), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.text(_en('afterFarrowingPhase'))), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.text(_en('markDone'))), findsNothing);
    expect(find.descendant(of: sheet, matching: find.text(_en('undoCompletion'))), findsNothing);
  });

  group('sow card Next line', () {
    final sow = Sow.fromJson({
      'id': 's1',
      'tagId': 'S-001',
      'breed': 'Landrace',
      'weight': '',
      'status': 'Open',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
    });

    testWidgets('After Farrowing: shows the next thing to do', (tester) async {
      await _pump(tester, SowListCard(sow: sow, breedings: [_farrowed()], careRecords: _records, onTap: () {}));
      expect(find.byKey(const Key('sow-card-next-care')), findsOneWidget);
      // Its name, with its status in a coloured chip.
      expect(find.textContaining('Parvo/Lepto Vaccine', findRichText: true), findsOneWidget);
    });

    testWidgets('tap the care row: her whole plan, the next one marked, Mark done on what can be done now', (tester) async {
      final api = _FakeVaxApi();
      final vax = VaccinationController(api: api);
      await vax.load();
      await _pump(
        tester,
        SowListCard(sow: sow, breedings: [_farrowed()], careRecords: _records, careController: vax, onTap: () {}),
      );
      expect(find.byKey(const Key('sowCardCareDot-af1')), findsOneWidget);
      await tester.tap(find.byKey(const Key('sow-card-next-care')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('careOverview')), findsOneWidget);
      // Already done: no Mark done; overdue: Mark done.
      expect(find.byKey(const Key('careOverviewDone-af1')), findsNothing);
      await tester.ensureVisible(find.byKey(const Key('careOverviewDone-af2')));
      await tester.tap(find.byKey(const Key('careOverviewDone-af2')));
      await tester.pumpAndSettle();
      expect(api.completed, ['af2']);
      expect(find.byKey(const Key('careOverviewDone-af2')), findsNothing);
    });

    testWidgets('Open: no Next line', (tester) async {
      await _pump(tester, SowListCard(sow: sow, breedings: const [], careRecords: _records, onTap: () {}));
      expect(find.byKey(const Key('sow-card-next-care')), findsNothing);
    });
  });
}

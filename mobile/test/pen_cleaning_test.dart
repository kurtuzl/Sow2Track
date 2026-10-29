import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/home/widgets/gestation_card.dart';
import 'package:mobile/home/widgets/pen_cleaning_line.dart';
import 'package:mobile/core/owner_work.dart';
import 'package:mobile/sow_condition/vaccination/farrowing_day_plan.dart';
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

// "Clean Farrowing Pen" — planned automatically with the pen move (10 days
// before farrowing). One row on her gestation card, above the pen move.

Future<String?> _noToken() async => null;

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi(this.records) : super(ApiClient(tokenProvider: _noToken));
  final List<VaccinationRecord> records;
  Map<String, Object?>? created;
  @override
  Future<List<VaccinationRecord>> list() async => List.of(records);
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
    created = {
      'name': name,
      'timingKey': timingKey,
      'scheduledDate': scheduledDate,
      'category': category,
    };
    return VaccinationRecord.fromJson({
      'id': 'new',
      'sowId': sowId,
      'breedingId': breedingId,
      'type': type,
      'name': name,
      'category': category,
      'timingKey': timingKey,
      'scheduledDate': scheduledDate,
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
  @override
  Future<List<Breeding>> list() async => [breeding];
}

final today = todayString();
String plus(int n) => vaxAddDays(today, n);

/// Farrowing in [days] days.
Breeding dueIn(int days) => Breeding.fromJson(_dueInJson(days));

Map<String, dynamic> _dueInJson(int days) => ({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'SW-001',
  'breedingDate': plus(days - 114),
  'gestationDays': 114,
  'expectedFarrowingDate': plus(days),
  'pregnancyStatus': 'confirmed',
  'completed': false,
  'ownerId': 'uid-1',
});

VaccinationRecord plan(
  Breeding b,
  String name,
  String key,
  int before, {
  bool done = false,
}) => VaccinationRecord.fromJson({
  'id': name,
  'sowId': 's1',
  'breedingId': b.id,
  'type': 'sow',
  'name': name,
  'category': 'practice',
  'timingKey': key,
  'scheduledDate': vaxAddDays(b.expectedFarrowingDate, -before),
  'completed': done,
  if (done) 'completedDate': today,
});
VaccinationRecord pen(Breeding b, {bool done = false}) =>
    plan(b, 'Transfer to Farrowing Pen', '7d-bf', 7, done: done);
VaccinationRecord cleaning(Breeding b, {bool done = false}) =>
    plan(b, 'Clean Farrowing Pen', '10d-bf', 10, done: done);

late _FakeVaxApi _vaxApi;

Future<void> pumpCard(
  WidgetTester tester,
  Breeding b,
  List<VaccinationRecord> records,
) async {
  _vaxApi = _FakeVaxApi(records);
  final vax = VaccinationController(api: _vaxApi);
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
            breedingApi: _FakeBreedingApi(b),
          ),
        ),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(child: GestationCard(breeding: b)),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('Pen cleaning on the gestation card', () {
    testWidgets('planned: its date, above the pen move', (tester) async {
      final b = dueIn(40);
      await pumpCard(tester, b, [pen(b), cleaning(b)]);
      expect(find.byKey(const Key('penCleaningLine')), findsOneWidget);
      expect(find.textContaining('in 30 days'), findsOneWidget);
      final cleanY = tester
          .getTopLeft(find.byKey(const Key('penCleaningLine')))
          .dy;
      final penY = tester
          .getTopLeft(find.byKey(const Key('penTransferLine')))
          .dy;
      expect(cleanY < penY, isTrue);
    });

    testWidgets('done: "Cleaned" with Undo', (tester) async {
      final b = dueIn(10);
      await pumpCard(tester, b, [pen(b), cleaning(b, done: true)]);
      expect(find.byKey(const Key('penCleaningUndo')), findsOneWidget);
    });

    testWidgets(
      'confirmed before it was automatic: "Not planned" — Add plans it 10 days before',
      (tester) async {
        final b = dueIn(40);
        await pumpCard(tester, b, [pen(b)]);
        expect(find.byKey(const Key('penCleaningNone')), findsOneWidget);
        await tester.tap(find.byKey(const Key('penCleaningAdd')));
        await tester.pumpAndSettle();
        expect(_vaxApi.created, {
          'name': 'Clean Farrowing Pen',
          'timingKey': '10d-bf',
          'scheduledDate': plus(30),
          'category': 'practice',
        });
        expect(find.byKey(const Key('penCleaningLine')), findsOneWidget);
      },
    );

    testWidgets('she was moved without it: no row', (tester) async {
      final b = dueIn(5);
      await pumpCard(tester, b, [pen(b, done: true), cleaning(b)]);
      expect(find.byKey(const Key('penCleaningLine')), findsNothing);
      expect(find.byKey(const Key('penCleaningNone')), findsNothing);
    });
  });

  testWidgets(
    'caretaker card: the plan shows; never "Add" (the Owner plans care)',
    (tester) async {
      final b = dueIn(40);
      for (final records in [
        [pen(b), cleaning(b)],
        [pen(b)],
      ]) {
        final vax = VaccinationController(api: _FakeVaxApi(records));
        await vax.load();
        await tester.pumpWidget(
          ChangeNotifierProvider<AuthController>.value(
            value: fakeAuthController(),
            child: MaterialApp(
              home: Scaffold(
                body: PenCleaningLine(vax: vax, breeding: b, canAdd: false),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.byKey(const Key('penCleaningLine')),
          records.length == 2 ? findsOneWidget : findsNothing,
        );
        expect(find.byKey(const Key('penCleaningAdd')), findsNothing);
      }
    },
  );

  group('Who does the pen cleaning / pen move', () {
    Future<void> pumpLines(
      WidgetTester tester,
      Breeding b,
      List<VaccinationRecord> records, {
      bool canMark = true,
      bool canAdd = false,
    }) async {
      final vax = VaccinationController(api: _FakeVaxApi(records));
      await vax.load();
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
          child: MaterialApp(
            home: Scaffold(
              body: Column(
                children: [
                  PenCleaningLine(
                    vax: vax,
                    breeding: b,
                    canAdd: canAdd,
                    canMark: canMark,
                  ),
                  PenTransferLine(
                    vax: vax,
                    breeding: b,
                    canMark: canMark,
                    canAdd: canAdd,
                  ),
                ],
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets(
      'caretaker card, the Owner farrows her: dates only — "The Owner does this", no buttons',
      (tester) async {
        final b = dueIn(9);
        await pumpLines(tester, b, [pen(b), cleaning(b)], canMark: false);
        expect(find.byKey(const Key('penCleaningOwnerDoes')), findsOneWidget);
        expect(find.byKey(const Key('penTransferOwnerDoes')), findsOneWidget);
        expect(find.byKey(const Key('penCleaningMark')), findsNothing);
        expect(find.byKey(const Key('penTransferMarkMoved')), findsNothing);
      },
    );

    testWidgets(
      'caretaker card, another caretaker farrows her: "Kurt does this" (their name)',
      (tester) async {
        final b = Breeding.fromJson({
          ..._dueInJson(9),
          'farrowingCaretakerId': 'kurt',
          'farrowingCaretakerName': 'Kurt',
        });
        await pumpLines(tester, b, [pen(b), cleaning(b)], canMark: false);
        expect(find.text('Kurt does this'), findsNWidgets(2));
        expect(find.text('Another caretaker does this'), findsNothing);
      },
    );

    testWidgets('Mark as cleaned from 14 days before farrowing', (
      tester,
    ) async {
      final b = dueIn(13);
      await pumpLines(tester, b, [pen(b), cleaning(b)]);
      await tester.tap(find.byKey(const Key('penCleaningMark')));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('penCleaningUndo')),
        findsNothing,
      ); // fake api: nothing saved, but no "too early" note
      expect(find.textContaining('You can mark it from'), findsNothing);
    });

    testWidgets("Owner's card, no pen move planned: Not planned · Add", (
      tester,
    ) async {
      final b = dueIn(30);
      await pumpLines(tester, b, [], canAdd: true);
      expect(find.byKey(const Key('penTransferAdd')), findsOneWidget);
      expect(find.byKey(const Key('penCleaningAdd')), findsOneWidget);
    });

    test('Tasks: a caretaker farrows her — theirs, not the Owner', () {
      final b = Breeding.fromJson({
        ..._dueInJson(10),
        'farrowingCaretakerId': 'c1',
      });
      final sow = Sow.fromJson({'id': 's1', 'tagId': 'SW-001'});
      final records = [cleaning(b), plan(b, 'Deworming', '10d-bf', 10)];
      expect(
        ownerPlanWork(records, [sow], [b], today).map((w) => w.record.name),
        ['Deworming'],
      );
      expect(
        ownerPlanWork(
          records,
          [sow],
          [b],
          today,
          caretakerId: 'c1',
        ).map((w) => w.record.name),
        ['Clean Farrowing Pen'],
      );
      expect(
        ownerPlanWork(records, [sow], [b], today, caretakerId: 'c2'),
        isEmpty,
      );
    });

    test(
      'completableFromOf — the pen cleaning from 14 days before farrowing',
      () {
        expect(
          completableFromOf(
            type: 'sow',
            timingKey: '10d-bf',
            scheduledDate: plus(5),
            refDate: plus(15),
            name: 'Clean Farrowing Pen',
          ),
          plus(1),
        );
        expect(
          isPenPrep(
            type: 'sow',
            timingKey: '7d-bf',
            name: 'Transfer to Farrowing Pen',
          ),
          isTrue,
        );
      },
    );
  });

  test('isPenCleaning — by name + the 10 Days Before column', () {
    expect(
      isPenCleaning(
        type: 'sow',
        timingKey: '10d-bf',
        name: ' clean farrowing pen ',
      ),
      isTrue,
    );
    expect(
      isPenCleaning(
        type: 'sow',
        timingKey: '7d-bf',
        name: 'Clean Farrowing Pen',
      ),
      isFalse,
    );
  });
}

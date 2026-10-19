// Caretaker Care Planning — Mobile. What a caretaker can do with a sow's
// vaccination / medication / practice care, with the Owner's switch off and
// on: mark done (always), undo only their own completion, change or remove
// only what they added (everything, with the switch on — except a plan the
// Owner gave as a task), and "Record care given".

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow_condition/vaccination/add_edit_vax_record_sheet.dart';
import 'package:mobile/sow_condition/vaccination/vax_record_card.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Future<String?> _noToken() async => null;

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key]!;
  return values == null ? template : formatTranslation(template, values);
}

const _me = 'care-uid';

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi(this.canManageCare) : super(ApiClient(tokenProvider: _noToken));
  final bool canManageCare;

  @override
  Future<Caretaker> fetchMine() async => Caretaker.fromJson({
    'id': 'c1',
    'ownerId': 'owner-1',
    'email': 'kurt@farm.com',
    'name': 'Kurtaker',
    'status': 'active',
    'farmId': 'farm-1',
    'canManageCare': canManageCare,
  });
}

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi() : super(ApiClient(tokenProvider: _noToken));
  final List<Map<String, Object?>> creates = [];

  @override
  Future<List<VaccinationRecord>> list() async => const [];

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
    creates.add({'name': name, 'isAdHoc': isAdHoc, 'scheduledDate': scheduledDate, 'completedDate': completedDate});
    return _record(name: name, completed: true);
  }
}

VaccinationRecord _record({
  String name = 'Deworming',
  bool completed = false,
  String? createdByUid,
  String? completedByUid,
  String? createdByCaretakerName,
  Map<String, Object?>? task,
}) => VaccinationRecord.fromJson({
  'id': 'v1',
  'sowId': 's1',
  'breedingId': 'b1',
  'type': 'sow',
  'name': name,
  'category': 'medication',
  'notes': '',
  'timingKey': null,
  'scheduledDate': '2026-10-01',
  'completed': completed,
  'completedDate': completed ? '2026-10-01' : null,
  'isAdHoc': false,
  'createdByUid': createdByUid,
  'completedByUid': completedByUid,
  'createdByCaretakerName': createdByCaretakerName,
  'task': task,
});

Future<void> _pumpCard(
  WidgetTester tester,
  VaccinationRecord record, {
  bool canManageCare = false,
  bool asOwner = false,
}) async {
  final me = MyCaretakerController(api: _FakeMyCaretakerApi(canManageCare));
  await me.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: asOwner ? fakeAuthController() : fakeCaretakerAuthController(uid: _me),
        ),
        ChangeNotifierProvider<MyCaretakerController>.value(value: me),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: VaxRecordCard(
            record: record,
            busy: false,
            onComplete: () {},
            onUndo: () {},
            onEdit: () {},
            onDelete: () {},
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text(record.name));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('Care Planning off', () {
    testWidgets("the Owner's plan (not given to them): no Mark done — the Owner does it", (tester) async {
      await _pumpCard(tester, _record());
      expect(find.byKey(const Key('vaxMarkDone')), findsNothing);
      expect(findLucide(Lucide.pencil), findsNothing);
      expect(findLucide(Lucide.trash2), findsNothing);
      expect(find.text(_en('vaxOwnerDoesPlan')), findsOneWidget);
      // Says who planned it.
      expect(find.text(_en('careAddedByOwner')), findsOneWidget);
    });

    testWidgets('what they added themselves: change and remove it; says "Added by you"', (tester) async {
      await _pumpCard(tester, _record(createdByUid: _me, createdByCaretakerName: 'Kurtaker'));
      expect(findLucide(Lucide.pencil), findsOneWidget);
      expect(findLucide(Lucide.trash2), findsOneWidget);
      expect(find.text(_en('careAddedByYou')), findsOneWidget);
    });

    testWidgets("someone else's completion can't be undone", (tester) async {
      await _pumpCard(tester, _record(completed: true, completedByUid: 'owner-1'));
      expect(find.text(_en('undoCompletion')), findsNothing);
      expect(find.text(_en('vaxUndoNotYoursNote')), findsOneWidget);
    });

    testWidgets('their own completion can be undone', (tester) async {
      await _pumpCard(tester, _record(completed: true, completedByUid: _me));
      expect(find.text(_en('undoCompletion')), findsOneWidget);
      expect(find.text(_en('vaxUndoNotYoursNote')), findsNothing);
    });
  });

  group('Care Planning on', () {
    testWidgets("the Owner's plan can be changed and removed", (tester) async {
      await _pumpCard(tester, _record(), canManageCare: true);
      expect(findLucide(Lucide.pencil), findsOneWidget);
      expect(findLucide(Lucide.trash2), findsOneWidget);
      expect(find.byKey(const Key('vaxOwnerTaskLockedNote')), findsNothing);
    });

    testWidgets('a plan the Owner gave as a task still stays locked', (tester) async {
      await _pumpCard(
        tester,
        _record(task: {'id': 't1', 'assignedTo': 'c1', 'assigneeName': 'Kurtaker', 'completed': false, 'dueDate': '2026-10-01'}),
        canManageCare: true,
      );
      expect(findLucide(Lucide.pencil), findsNothing);
      expect(find.text(_en('vaxOwnerTaskLockedNote')), findsOneWidget);
    });
  });

  group('Who planned it', () {
    testWidgets('a plan the Owner gave as a task: no extra line (it already says so)', (tester) async {
      await _pumpCard(
        tester,
        _record(task: {'id': 't1', 'assignedTo': 'c1', 'assigneeName': 'Kurtaker', 'completed': false, 'dueDate': '2026-10-01'}),
      );
      expect(find.text(_en('careAddedByOwner')), findsNothing);
    });

    testWidgets('the Owner sees "Added by you" on their plans and a caretaker name on theirs', (tester) async {
      await _pumpCard(tester, _record(), asOwner: true);
      expect(find.text(_en('careAddedByYou')), findsOneWidget);
      await _pumpCard(
        tester,
        _record(name: 'Vitamins', createdByUid: _me, createdByCaretakerName: 'Kurtaker'),
        asOwner: true,
      );
      expect(find.text(_en('careAddedBy', {'name': 'Kurtaker'})), findsOneWidget);
    });
  });

  testWidgets('"Record care given": saved as already done, no planning fields', (tester) async {
    tester.view.physicalSize = const Size(900, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final api = _FakeVaxApi();
    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthController>.value(value: fakeCaretakerAuthController(uid: _me)),
          ChangeNotifierProvider<VaccinationController>.value(value: VaccinationController(api: api)),
        ],
        child: MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => openAddVaxRecordSheet(
                  context,
                  sowId: 's1',
                  breedingId: 'b1',
                  type: VaccinationRecord.typeSow,
                  sowLabel: 'AYUN',
                  recordGiven: true,
                  givenMinDate: '2026-06-01',
                ),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    expect(find.text(_en('careRecordGivenTitle')), findsOneWidget);
    expect(find.byKey(const Key('vaxStatusPlanned')), findsNothing);
    // Dated within her current stage: from her breeding date to today.
    expect(find.byKey(const Key('vaxCompletedRange')), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, 'Antibiotic');
    await tester.pump();
    final save = find.byType(ElevatedButton).last;
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.pumpAndSettle();

    expect(api.creates, hasLength(1));
    expect(api.creates.single['isAdHoc'], isTrue);
    expect(api.creates.single['scheduledDate'], isNull);
    expect(api.creates.single['completedDate'], isNotNull);
  });
}

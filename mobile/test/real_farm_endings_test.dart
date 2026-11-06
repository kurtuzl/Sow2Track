// Real-farm endings (same as Web + the server): a confirmed pregnancy lost
// before farrowing is marked lost (kept as a failed breeding, shown under
// Needs Rebreeding with the reason), an archived sow's breeding isn't
// listed, and Farrowed with no live piglets says her piglet plans go.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/breeding/sheets/farrowing_result_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/home/widgets/awaiting_confirmation_card.dart';
import 'package:mobile/home/widgets/gestation_card.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';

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

Breeding _breeding(String id, String sowId, {String status = 'confirmed', Map<String, dynamic>? attempt}) {
  final bred = _plusDays(-50);
  return Breeding.fromJson({
    'id': id,
    'sowId': sowId,
    'sowNumber': 'SOW-$id',
    'breed': 'Landrace',
    'breedingDate': bred,
    'gestationDays': 114,
    'expectedFarrowingDate': addCheckDays(bred, 114),
    'boarId': '',
    'notes': '',
    'pregnancyStatus': status,
    'breedingAttempts': [attempt ?? {'date': bred, 'boarId': '', 'result': status}],
    'completed': false,
    'ownerId': 'owner-1',
  });
}

Sow _sow(String id, {bool archived = false}) => Sow.fromJson({
      'id': id,
      'tagId': 'SOW-$id',
      'breed': 'Landrace',
      'weight': '',
      'status': 'Open',
      'notes': '',
      'archived': archived,
      'ownerId': 'owner-1',
    });

class _FakeSowApi extends SowApi {
  _FakeSowApi(this.sows) : super(ApiClient(tokenProvider: _noToken));
  final List<Sow> sows;
  @override
  Future<List<Sow>> list() async => sows;
}

class _FakeBoarApi extends BoarApi {
  _FakeBoarApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Boar>> list() async => const [];
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi(this.breedings) : super(ApiClient(tokenProvider: _noToken));
  List<Breeding> breedings;
  ({String id, String lostDate, String reason, String? note})? lost;
  @override
  Future<List<Breeding>> list() async => breedings;
  @override
  Future<Breeding> markLost(String id, {required String lostDate, required String reason, String? note, String? backPen}) async {
    lost = (id: id, lostDate: lostDate, reason: reason, note: note);
    return breedings.first;
  }
}

class _FakeCheckApi extends PregnancyCheckApi {
  _FakeCheckApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<PregnancyCheck>> list() async => const [];
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: const <PregnancyCheck>[], openTasks: const <OpenHeatTask>[]);
}

Future<_FakeBreedingApi> _pump(WidgetTester tester, Widget Function(BuildContext) child, List<Breeding> breedings) async {
  final api = _FakeBreedingApi(breedings);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider(create: (_) => BreedingController(sowApi: _FakeSowApi([_sow('s1')]), breedingApi: api)),
        ChangeNotifierProvider(create: (_) => BoarController(boarApi: _FakeBoarApi(), breedingApi: api)),
        ChangeNotifierProvider(create: (_) => PregnancyCheckController(api: _FakeCheckApi())),
      ],
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(body: SingleChildScrollView(child: Builder(builder: child))),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('"Pregnancy lost?" asks when and what happened, then marks it lost', (tester) async {
    final b = _breeding('b1', 's1');
    final api = await _pump(tester, (_) => GestationCard(breeding: b), [b]);
    await tester.ensureVisible(find.byKey(const Key('pregnancyLost')));
    await tester.tap(find.byKey(const Key('pregnancyLost')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text(_en('pregnancyLostTitle', {'sow': 'SOW-b1'})), findsOneWidget);
    // A reason is required: saving without one says so, in red.
    await tester.ensureVisible(find.byKey(const Key('pregnancyLostSave')));
    await tester.tap(find.byKey(const Key('pregnancyLostSave')));
    await tester.pumpAndSettle();
    expect(find.text(_en('pickWhatHappened')), findsOneWidget);
    expect(api.lost, isNull);
    await tester.ensureVisible(find.byKey(const Key('lostReason-aborted')));
    await tester.tap(find.byKey(const Key('lostReason-aborted')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('pregnancyLostSave')));
    await tester.tap(find.byKey(const Key('pregnancyLostSave')));
    await tester.pumpAndSettle();
    expect(api.lost, (id: 'b1', lostDate: todayString(), reason: 'aborted', note: null));
    expect(find.byKey(const Key('pregnancyLostSheet')), findsNothing);
  });

  testWidgets('"Other" needs a note of what happened; "didn\'t farrow" waits for her due date', (tester) async {
    final b = _breeding('b1', 's1');
    final api = await _pump(tester, (_) => GestationCard(breeding: b), [b]);
    await tester.ensureVisible(find.byKey(const Key('pregnancyLost')));
    await tester.tap(find.byKey(const Key('pregnancyLost')));
    await tester.pumpAndSettle();

    // Her due date hasn't come: that choice is greyed out.
    expect(tester.widget<RadioListTile<String>>(find.byKey(const Key('lostReason-not-farrowed'))).enabled, isFalse);
    expect(find.byKey(const Key('lostReason-negative-scan')), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('lostReason-other')));
    await tester.tap(find.byKey(const Key('lostReason-other')));
    await tester.pumpAndSettle();
    // No note yet: red under the box, nothing saved.
    await tester.ensureVisible(find.byKey(const Key('pregnancyLostSave')));
    await tester.tap(find.byKey(const Key('pregnancyLostSave')));
    await tester.pumpAndSettle();
    expect(find.text(_en('writeWhatHappened')), findsOneWidget);
    expect(api.lost, isNull);

    await tester.enterText(find.byKey(const Key('lostNote')), 'Injured in the pen');
    await tester.pump();
    expect(find.text(_en('writeWhatHappened')), findsNothing);
    await tester.ensureVisible(find.byKey(const Key('pregnancyLostSave')));
    await tester.tap(find.byKey(const Key('pregnancyLostSave')));
    await tester.pumpAndSettle();
    expect(api.lost, (id: 'b1', lostDate: todayString(), reason: 'other', note: 'Injured in the pen'));
  });

  testWidgets('Needs Rebreeding: a lost pregnancy shows when and why (not the heat chip)', (tester) async {
    final bred = _plusDays(-50);
    final lostOn = _plusDays(-3);
    final b = _breeding('b1', 's1', status: 'unsuccessful', attempt: {
      'date': bred,
      'boarId': '',
      'result': 'unsuccessful',
      'lostDate': lostOn,
      'lostReason': 'returned-to-heat',
    });
    await _pump(tester, (_) => AwaitingConfirmationCard(breeding: b), [b]);
    expect(find.byKey(const Key('cardLostChip')), findsOneWidget);
    expect(
      find.text(_en('pregnancyLostChip', {'date': formatDate(lostOn), 'reason': _en('lostReasonReturnedToHeat')})),
      findsOneWidget,
    );
  });

  test('an archived sow (died / sold) is not listed', () async {
    final api = _FakeBreedingApi([_breeding('b1', 's1'), _breeding('b2', 's2')]);
    final c = BreedingController(sowApi: _FakeSowApi([_sow('s1'), _sow('s2', archived: true)]), breedingApi: api);
    await c.load();
    expect([for (final b in c.confirmedBreedings) b.id], ['b1']);
  });

  testWidgets('Farrowed with 0 born alive says her piglet plans will be removed', (tester) async {
    final b = _breeding('b1', 's1');
    await _pump(
      tester,
      (context) => TextButton(onPressed: () => openFarrowingResultSheet(context, b), child: const Text('open')),
      [b],
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('noLivePigletsNote')), findsNothing);
    final alive = find.descendant(
      of: find.ancestor(of: find.text(_en('bornAlive')), matching: find.byType(Column)).first,
      matching: find.byType(TextFormField),
    );
    await tester.enterText(alive, '0');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('noLivePigletsNote')), findsOneWidget);
    await tester.enterText(alive, '7');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('noLivePigletsNote')), findsNothing);
  });
}

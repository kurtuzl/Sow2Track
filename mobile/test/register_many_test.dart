// Register Multiple (same as Web): one by one keeps breed and pen and
// suggests the next number; "Numbers in a row" registers many ear tags at
// once — numbers already used are skipped (with why), rows can be changed
// or left out. Register Single is unchanged.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/core/next_id.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/sow/sheets/add_boar_sheet.dart';
import 'package:mobile/sow/sheets/add_sow_sheet.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/sow_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key]!;
  return values == null ? template : formatTranslation(template, values);
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  final sent = <Map<String, Object?>>[];

  /// A tag the server refuses.
  String? refuse;

  // On the farm already: S-043 and 003 (here), 017 (sold — archived).
  @override
  Future<List<Sow>> list() async => [
    Sow.fromJson({'id': 'a', 'tagId': 'S-043', 'archived': false}),
    Sow.fromJson({'id': 'b', 'tagId': '003', 'archived': false}),
    Sow.fromJson({
      'id': 'c',
      'tagId': '017',
      'archived': true,
      'archiveReason': 'sold',
      'leftOn': '2026-03-04',
    }),
  ];

  @override
  Future<Sow> create({
    required String tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    if (tagId == refuse) {
      throw ApiException(
        'This Sow ID already exists. Please use a different ID.',
        statusCode: 409,
      );
    }
    sent.add({
      'tagId': tagId,
      'idType': idType,
      'breed': breed,
      'pen': pen,
      'weight': weight,
    });
    return Sow.fromJson({
      'id': 'id-$tagId',
      'tagId': tagId,
      'idType': idType,
      'breed': breed,
      'pen': pen,
    });
  }
}

class _FakeBoarApi extends BoarApi {
  _FakeBoarApi() : super(ApiClient(tokenProvider: _noToken));
  final sent = <String>[];
  @override
  Future<List<Boar>> list() async => const [];
  @override
  Future<Boar> create({
    required String boarNumber,
    String? breed,
    String? weight,
    String? notes,
    String? registrationDate,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    sent.add(boarNumber);
    return Boar.fromJson({'id': 'b-$boarNumber', 'boarNumber': boarNumber});
  }
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Breeding>> list() async => const [];
}

Future<(_FakeSowApi, _FakeBoarApi)> _pump(
  WidgetTester tester,
  void Function(BuildContext) open,
) async {
  tester.view.physicalSize = const Size(1080, 2600);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  final sowApi = _FakeSowApi();
  final boarApi = _FakeBoarApi();
  final sows = SowController(sowApi: sowApi, breedingApi: _FakeBreedingApi());
  await sows.load();
  final boars = BoarController(
    boarApi: boarApi,
    breedingApi: _FakeBreedingApi(),
  );
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        ChangeNotifierProvider.value(value: sows),
        ChangeNotifierProvider.value(value: boars),
      ],
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () => open(context),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return (sowApi, boarApi);
}

Future<void> _tapIn(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

String _idValue(WidgetTester tester) => tester
    .widget<TextFormField>(find.byKey(const Key('idValue')))
    .controller!
    .text;

String _registerLabel(WidgetTester tester) => tester
    .widgetList<Text>(
      find.descendant(
        of: find.byKey(const Key('rowRegister')),
        matching: find.byType(Text),
      ),
    )
    .map((t) => t.data ?? '')
    .join();

Future<void> _openList(
  WidgetTester tester, {
  String from = '001',
  String to = '020',
}) async {
  await _tapIn(tester, find.text(_en('registerMultiple')));
  await _tapIn(tester, find.byKey(const Key('registerWay-inARow')));
  await tester.enterText(find.byKey(const Key('rowFrom')), from);
  await tester.enterText(find.byKey(const Key('rowTo')), to);
  await tester.pumpAndSettle();
  await _tapIn(tester, find.byKey(const Key('rowSeeList')));
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('next number: keeps zeros, skips used ones; numbers in a row', () {
    expect(plusOne('S-041'), 'S-042');
    expect(plusOne('45-7'), '45-8');
    expect(plusOne('099'), '100');
    expect(plusOne('Bebang'), '');
    final r = nextFreeId('S-041', {'s-042', 's-043'}.contains);
    expect(r.id, 'S-044');
    expect(r.skipped, ['S-042', 'S-043']);
    expect(numbersInRow('001', '100').numbers.length, 100);
    expect(numbersInRow('10', '5').problem, RowProblem.backwards);
    expect(numbersInRow('1', '${maxInARow + 1}').problem, RowProblem.tooMany);
    expect(nextFreeNumbers('100', 2, {'101'}.contains), ['102', '103']);
  });

  testWidgets(
    'one by one: breed and pen stay, the next free number is filled in (used ones skipped)',
    (tester) async {
      final (sowApi, _) = await _pump(tester, openAddSowSheet);
      await _tapIn(tester, find.text(_en('registerMultiple')));
      await _tapIn(tester, find.byKey(const Key('idType-ear_tag')));
      await tester.enterText(find.byKey(const Key('idValue')), 'S-041');
      await tester.enterText(find.byKey(const Key('idPen')), 'Pen 2');
      await tester.pumpAndSettle();
      await _tapIn(tester, find.text(_en('saveAndAddAnother')));
      expect(_idValue(tester), 'S-042');
      expect(
        tester
            .widget<TextFormField>(find.byKey(const Key('idPen')))
            .controller!
            .text,
        'Pen 2',
      );
      expect(find.byKey(const Key('registerKept')), findsOneWidget);
      expect(find.text(_en('regNextHint', {'prev': 'S-041'})), findsOneWidget);
      // S-042 saved: S-043 is already on the farm, so S-044.
      await _tapIn(tester, find.text(_en('saveAndAddAnother')));
      expect(_idValue(tester), 'S-044');
      expect(
        find.text(_en('regNextSkip', {'used': 'S-043', 'id': 'S-044'})),
        findsOneWidget,
      );
      expect(
        [
          for (final s in sowApi.sent) [s['tagId'], s['pen']],
        ],
        [
          ['S-041', 'Pen 2'],
          ['S-042', 'Pen 2'],
        ],
      );
    },
  );

  testWidgets('Register Single: no ways to pick (as before)', (tester) async {
    await _pump(tester, openAddSowSheet);
    expect(find.byKey(const Key('registerWay-inARow')), findsNothing);
  });

  testWidgets(
    'numbers in a row: skipped with why; + Add only for skipped; leaving out the end shortens (Undo)',
    (tester) async {
      await _pump(tester, openAddSowSheet);
      await _openList(tester);
      expect(
        find.textContaining(_en('regInFarm'), findRichText: true),
        findsOneWidget,
      );
      expect(find.textContaining('Sold', findRichText: true), findsOneWidget);
      expect(
        _registerLabel(tester),
        _en('regRegisterNew', {'n': 18, 'many': _en('regManySows')}),
      );
      await _tapIn(tester, find.byKey(const Key('rowAddMore')));
      expect(
        _registerLabel(tester),
        _en('regRegisterNew', {'n': 20, 'many': _en('regManySows')}),
      );
      expect(find.byKey(const Key('rowAddMore')), findsNothing);
      await _tapIn(tester, find.byKey(const Key('rowRemove-022')));
      await _tapIn(tester, find.byKey(const Key('rowRemove-021')));
      expect(find.byKey(const Key('row-021')), findsNothing);
      expect(find.byKey(const Key('rowTrimmed')), findsOneWidget);
      expect(find.byKey(const Key('rowAddMore')), findsNothing);
      expect(
        _registerLabel(tester),
        _en('regRegisterNew', {'n': 18, 'many': _en('regManySows')}),
      );
      await _tapIn(tester, find.byKey(const Key('rowUndoTrim')));
      expect(
        _registerLabel(tester),
        _en('regRegisterNew', {'n': 20, 'many': _en('regManySows')}),
      );
      await _tapIn(tester, find.byKey(const Key('rowRemove-010')));
      expect(find.byKey(const Key('rowUndo-010')), findsOneWidget);
      expect(
        _registerLabel(tester),
        _en('regRegisterNew', {'n': 19, 'many': _en('regManySows')}),
      );
    },
  );

  testWidgets(
    'numbers in a row: each saved with its own weight; one the server refuses stays with why',
    (tester) async {
      final (sowApi, _) = await _pump(tester, openAddSowSheet);
      sowApi.refuse = '002';
      await _openList(tester, from: '001', to: '004');
      await tester.enterText(find.byKey(const Key('rowWeight-004')), '120');
      await tester.pumpAndSettle();
      await _tapIn(tester, find.byKey(const Key('rowRegister')));
      expect(
        [
          for (final s in sowApi.sent) [s['tagId'], s['idType'], s['weight']],
        ],
        [
          ['001', 'ear_tag', null],
          ['004', 'ear_tag', '120'],
        ],
      );
      expect(find.byKey(const Key('row-002')), findsOneWidget);
      expect(find.textContaining('already exists'), findsOneWidget);
      expect(find.byKey(const Key('row-001')), findsNothing);
    },
  );

  testWidgets(
    "each row's pen: + New pen… types one, then the other rows can pick it",
    (tester) async {
      final (sowApi, _) = await _pump(tester, openAddSowSheet);
      await _openList(tester, from: '001', to: '002');
      await _tapIn(tester, find.byKey(const Key('rowPen-002')));
      await _tapIn(tester, find.text(_en('penNewOption')).last);
      await tester.enterText(find.byKey(const Key('rowPenNew-002')), 'Pen 9');
      FocusManager.instance.primaryFocus?.unfocus();
      await tester.pumpAndSettle();
      await _tapIn(tester, find.byKey(const Key('rowPen-001')));
      await _tapIn(tester, find.text('Pen 9').last);
      await _tapIn(tester, find.byKey(const Key('rowRegister')));
      expect(
        [
          for (final s in sowApi.sent) [s['tagId'], s['pen']],
        ],
        [
          ['001', 'Pen 9'],
          ['002', 'Pen 9'],
        ],
      );
    },
  );

  testWidgets('boars too: ear tags in a row save as boars', (tester) async {
    final (_, boarApi) = await _pump(tester, openAddBoarSheet);
    await _openList(tester, from: '1', to: '2');
    expect(
      _registerLabel(tester),
      _en('regRegisterNew', {'n': 2, 'many': _en('regManyBoars')}),
    );
    await _tapIn(tester, find.byKey(const Key('rowRegister')));
    expect(boarApi.sent, ['1', '2']);
  });
}

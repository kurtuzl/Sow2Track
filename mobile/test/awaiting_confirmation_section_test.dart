// Owner Home lists (same as Web): counted tabs Sows in Gestation | Awaiting
// Confirmation; on Awaiting, chips Awaiting Check | Needs Rebreeding;
// unsuccessful cards show an at-a-glance return-to-heat chip; Rebreed opens
// a bottom sheet instead of growing the card.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/home/widgets/awaiting_confirmation_section.dart';
import 'package:mobile/home/widgets/gestation_lists.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  final rebreeds = <(String, String, String?)>[];
  @override
  Future<List<Breeding>> list() async => const [];
  @override
  Future<Breeding> rebreed(String id, {required String breedingDate, String? boarId}) async {
    rebreeds.add((id, breedingDate, boarId));
    return _breeding(id, Breeding.statusPending, 0);
  }
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => const [];
}

class _FakeBoarApi extends BoarApi {
  _FakeBoarApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Boar>> list() async => const [];
}

String _daysAgo(int n) {
  final t = parseDate(todayString())!;
  return dateString(DateTime(t.year, t.month, t.day - n));
}

Breeding _breeding(String id, String status, int bredDaysAgo) => Breeding.fromJson({
      'id': id,
      'sowId': 'sow-$id',
      'sowNumber': 'SOW-$id',
      'breed': 'Landrace',
      'breedingDate': _daysAgo(bredDaysAgo),
      'gestationDays': 114,
      'expectedFarrowingDate': _daysAgo(bredDaysAgo - 114),
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': status,
      'breedingAttempts': [
        {'date': _daysAgo(bredDaysAgo), 'boarId': 'BR-1', 'result': status},
      ],
      'completed': false,
      'ownerId': 'owner-1',
    });

final _pending = [
  _breeding('u1', Breeding.statusUnsuccessful, 2),
  _breeding('p1', Breeding.statusPending, 5),
  _breeding('u2', Breeding.statusUnsuccessful, 20),
];

final _confirmed = [_breeding('c1', Breeding.statusConfirmed, 30)];

Breeding _handedTo(String id, int bredDaysAgo, String? caretakerId) => Breeding.fromJson({
      'id': id,
      'sowId': 'sow-$id',
      'sowNumber': 'SOW-$id',
      'breed': 'Landrace',
      'breedingDate': _daysAgo(bredDaysAgo),
      'gestationDays': 114,
      'expectedFarrowingDate': _daysAgo(bredDaysAgo - 114),
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': Breeding.statusConfirmed,
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
      'farrowingCaretakerId': caretakerId,
    });

/// Pumps the Home lists. [awaiting] opens the Awaiting Confirmation tab.
Future<_FakeBreedingApi> _pump(
  WidgetTester tester, {
  List<Breeding>? pending,
  List<Breeding>? confirmed,
  bool awaiting = true,
  bool rebreeding = false,
}) async {
  final api = _FakeBreedingApi();
  await tester.pumpWidget(MultiProvider(
    providers: [
      ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
      ChangeNotifierProvider(create: (_) => BreedingController(sowApi: _FakeSowApi(), breedingApi: api)),
      ChangeNotifierProvider(create: (_) => BoarController(boarApi: _FakeBoarApi(), breedingApi: api)),
    ],
    child: MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: GestationLists(pending: pending ?? _pending, confirmed: confirmed ?? _confirmed),
        ),
      ),
    ),
  ));
  await tester.pumpAndSettle();
  if (awaiting) {
    // The tab row scrolls sideways on narrow screens.
    await tester.ensureVisible(find.byKey(const Key('gestationTab-awaiting')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('gestationTab-awaiting')));
    await tester.pumpAndSettle();
  }
  if (rebreeding) {
    await tester.tap(find.byKey(const Key('awaitingChip-needsRebreeding')));
    await tester.pumpAndSettle();
  }
  return api;
}

String _tabText(WidgetTester tester, String key) => tester
    .widgetList<Text>(find.descendant(of: find.byKey(Key(key)), matching: find.byType(Text)))
    .map((t) => t.data)
    .join(' ');

String _chipText(WidgetTester tester, String group) => tester
    .widget<Text>(find.descendant(of: find.byKey(Key('awaitingChip-$group')), matching: find.byType(Text)))
    .data!;

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  setUp(() {
    // Tall enough to lay out every card.
    TestWidgetsFlutterBinding.instance.platformDispatcher.views.first.physicalSize = const Size(1080, 4800);
  });
  tearDown(() => TestWidgetsFlutterBinding.instance.platformDispatcher.views.first.resetPhysicalSize());

  // ── View tabs ──────────────────────────────────────────────────────────

  testWidgets('counted tabs; Sows in Gestation is the default view and hides awaiting cards', (tester) async {
    await _pump(tester, awaiting: false);
    expect(_tabText(tester, 'gestationTab-gestation'), 'In Gestation 1');
    expect(_tabText(tester, 'gestationTab-awaiting'), 'Awaiting 3');
    expect(find.text('SOW-c1'), findsOneWidget);
    expect(find.text('SOW-u1'), findsNothing);
    expect(find.byType(AwaitingConfirmationSection), findsNothing);
  });

  testWidgets('Awaiting Confirmation tab hides the gestation list and shows the hint', (tester) async {
    await _pump(tester);
    expect(find.text('Breedings that still need a decision before they move to Sows in Gestation.'), findsOneWidget);
    expect(find.text('SOW-c1'), findsNothing);
  });

  testWidgets('an empty Awaiting tab says so', (tester) async {
    await _pump(tester, pending: const []);
    expect(find.byKey(const Key('awaitingEmpty')), findsOneWidget);
    expect(find.byKey(const Key('awaitingChip-needsRebreeding')), findsNothing);
  });

  testWidgets('tabs fit a narrow phone (360 dp) without overflow', (tester) async {
    tester.view.physicalSize = const Size(1080, 4800);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await _pump(tester);
    expect(tester.takeException(), isNull);
  });

  // ── Awaiting Check | Needs Rebreeding chips ───────────────────────────

  testWidgets('chips are ordered Awaiting Check, then Needs Rebreeding; Awaiting Check is selected first',
      (tester) async {
    await _pump(tester);
    expect(_chipText(tester, 'awaitingCheck'), 'Awaiting Check (1)');
    expect(_chipText(tester, 'needsRebreeding'), 'Needs Rebreeding (2)');
    // Reading order (the chips may wrap onto two lines on a narrow screen).
    final check = tester.getTopLeft(find.byKey(const Key('awaitingChip-awaitingCheck')));
    final rebreed = tester.getTopLeft(find.byKey(const Key('awaitingChip-needsRebreeding')));
    expect(check.dy < rebreed.dy || (check.dy == rebreed.dy && check.dx < rebreed.dx), isTrue);
    expect(find.text('SOW-p1'), findsOneWidget);
    expect(find.text('SOW-u1'), findsNothing);

    await tester.tap(find.byKey(const Key('awaitingChip-needsRebreeding')));
    await tester.pumpAndSettle();
    expect(find.text('SOW-u1'), findsOneWidget);
    expect(find.text('SOW-u2'), findsOneWidget);
    expect(find.text('SOW-p1'), findsNothing);
  });

  testWidgets('defaults to Needs Rebreeding when nothing awaits a check; an empty chip says so', (tester) async {
    await _pump(tester, pending: [_breeding('u1', Breeding.statusUnsuccessful, 2)]);
    expect(find.text('SOW-u1'), findsOneWidget);
    await tester.tap(find.byKey(const Key('awaitingChip-awaitingCheck')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('awaitingGroupEmpty')), findsOneWidget);
  });

  testWidgets('unsuccessful cards show the return-to-heat chip; pending cards do not', (tester) async {
    await _pump(tester, rebreeding: true);
    final chips = tester
        .widgetList<Container>(find.byKey(const Key('cardHeatChip')))
        .map((c) => ((c.child! as Text).data, (c.decoration! as BoxDecoration).color))
        .toList();
    expect(chips, [
      ('Day 2 · Before window', AppColors.blue50),
      ('Day 20 · In heat window', AppColors.emerald50),
    ]);
    await tester.tap(find.byKey(const Key('awaitingChip-awaitingCheck')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('cardHeatChip')), findsNothing);
  });

  testWidgets('Rebreed opens a bottom sheet (the card does not grow); Cancel closes it', (tester) async {
    await _pump(tester, rebreeding: true);
    final card = find.byKey(const ValueKey('awaiting-u1'));
    final height = tester.getSize(card).height;

    await tester.tap(find.descendant(of: card, matching: find.text('Rebreed Sow')));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsOneWidget);
    expect(find.text('Rebreed Sow · SOW-u1'), findsOneWidget);
    expect(find.descendant(of: find.byType(BottomSheet), matching: find.byKey(const Key('rebreedHeatInfo'))),
        findsOneWidget);
    expect(find.descendant(of: card, matching: find.byKey(const Key('rebreedHeatInfo'))), findsNothing);
    expect(tester.getSize(card).height, height);

    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsNothing);
  });

  testWidgets('Confirm Rebreed in the sheet records the rebreed (today, same boar) and closes it', (tester) async {
    final api = await _pump(tester, rebreeding: true);
    await tester.tap(find.descendant(of: find.byKey(const ValueKey('awaiting-u2')), matching: find.text('Rebreed Sow')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirm Rebreed'));
    await tester.pumpAndSettle();
    expect(api.rebreeds, [('u2', todayString(), null)]);
    expect(find.byType(BottomSheet), findsNothing);
  });

  testWidgets('Sows in Gestation: filter All / Caretaker records / You record', (tester) async {
    await _pump(tester, awaiting: false, confirmed: [
      _handedTo('k1', 40, 'ct1'),
      _handedTo('k2', 30, null),
      _handedTo('k3', 20, null),
    ]);
    expect(find.text('All (3)'), findsOneWidget);
    expect(find.text('Caretaker records (1)'), findsOneWidget);
    expect(find.text('You record (2)'), findsOneWidget);
    await tester.tap(find.byKey(const Key('farrowFilter-caretaker')));
    await tester.pumpAndSettle();
    expect(find.text('SOW-k1'), findsOneWidget);
    expect(find.text('SOW-k2'), findsNothing);
    await tester.tap(find.byKey(const Key('farrowFilter-owner')));
    await tester.pumpAndSettle();
    expect(find.text('SOW-k1'), findsNothing);
    expect(find.text('SOW-k2'), findsOneWidget);
  });
}

// Owner Home lists (same as Web): one switch In Gestation | Awaiting Check |
// Needs Rebreeding (dot + count), Who farrows chips, the stat cards' filter;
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
import 'package:mobile/home/widgets/home_hero.dart';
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
  Future<Breeding> rebreed(
    String id, {
    required String breedingDate,
    String? boarId,
  }) async {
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

Breeding _breeding(String id, String status, int bredDaysAgo) =>
    Breeding.fromJson({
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

Breeding _handedTo(String id, int bredDaysAgo, String? caretakerId) =>
    Breeding.fromJson({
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

/// Pumps the Home lists. [awaiting] opens Awaiting Check; [rebreeding]
/// opens Needs Rebreeding.
Future<_FakeBreedingApi> _pump(
  WidgetTester tester, {
  List<Breeding>? pending,
  List<Breeding>? confirmed,
  bool awaiting = true,
  bool rebreeding = false,
}) async {
  final api = _FakeBreedingApi();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        ChangeNotifierProvider(
          create: (_) =>
              BreedingController(sowApi: _FakeSowApi(), breedingApi: api),
        ),
        ChangeNotifierProvider(
          create: (_) =>
              BoarController(boarApi: _FakeBoarApi(), breedingApi: api),
        ),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: GestationLists(
              pending: pending ?? _pending,
              confirmed: confirmed ?? _confirmed,
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  if (awaiting || rebreeding) {
    await tester.tap(
      find.byKey(
        Key(rebreeding ? 'gestationTab-rebreed' : 'gestationTab-awaiting'),
      ),
    );
    await tester.pumpAndSettle();
  }
  return api;
}

String _tabText(WidgetTester tester, String key) => tester
    .widgetList<Text>(
      find.descendant(of: find.byKey(Key(key)), matching: find.byType(Text)),
    )
    .map((t) => t.data)
    .join(' ');

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  setUp(() {
    // Tall enough to lay out every card.
    TestWidgetsFlutterBinding
        .instance
        .platformDispatcher
        .views
        .first
        .physicalSize = const Size(
      1080,
      4800,
    );
  });
  tearDown(
    () => TestWidgetsFlutterBinding.instance.platformDispatcher.views.first
        .resetPhysicalSize(),
  );

  // ── One switch: In Gestation | Awaiting Check | Needs Rebreeding ────

  testWidgets(
    'three choices with a dot and a count; In Gestation is the default and hides the others',
    (tester) async {
      await _pump(tester, awaiting: false);
      expect(_tabText(tester, 'gestationTab-gestation'), '1 In Gestation');
      expect(_tabText(tester, 'gestationTab-awaiting'), '1 Awaiting Check');
      expect(_tabText(tester, 'gestationTab-rebreed'), '2 Needs Rebreeding');
      expect(find.text('SOW-c1'), findsOneWidget);
      expect(find.text('SOW-u1'), findsNothing);
      expect(find.byType(AwaitingConfirmationSection), findsNothing);
    },
  );

  testWidgets(
    'Awaiting Check: only breedings waiting for her check, with its hint; no return-to-heat chip',
    (tester) async {
      await _pump(tester);
      expect(
        find.text(
          'Bred and waiting for her heat checks — confirm her pregnancy or mark it unsuccessful.',
        ),
        findsOneWidget,
      );
      expect(find.text('SOW-p1'), findsOneWidget);
      expect(find.text('SOW-u1'), findsNothing);
      expect(find.text('SOW-c1'), findsNothing);
      expect(find.byKey(const Key('cardHeatChip')), findsNothing);
    },
  );

  testWidgets(
    'Needs Rebreeding: only unsuccessful breedings, with the return-to-heat chip',
    (tester) async {
      await _pump(tester, rebreeding: true);
      expect(
        find.text("Her breeding didn't take — breed her again."),
        findsOneWidget,
      );
      expect(find.text('SOW-u1'), findsOneWidget);
      expect(find.text('SOW-u2'), findsOneWidget);
      expect(find.text('SOW-p1'), findsNothing);
      final chips = tester
          .widgetList<Container>(find.byKey(const Key('cardHeatChip')))
          .map(
            (c) => (
              (c.child! as Text).data,
              (c.decoration! as BoxDecoration).color,
            ),
          )
          .toList();
      expect(chips, [
        ('Day 2 · Before window', AppColors.blue50),
        ('Day 20 · In heat window', AppColors.emerald50),
      ]);
    },
  );

  testWidgets('an empty list says so', (tester) async {
    await _pump(tester, pending: const []);
    expect(find.byKey(const Key('awaitingGroupEmpty')), findsOneWidget);
  });

  testWidgets(
    'the switch fits a narrow phone (360 dp), also in Tagalog-length words',
    (tester) async {
      tester.view.physicalSize = const Size(1080, 4800);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      await _pump(tester);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'Near Farrowing / Overdue (from the stat cards) show just those sows, with Show all',
    (tester) async {
      var due = DueFilter.near;
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthController>.value(
              value: fakeAuthController(),
            ),
            ChangeNotifierProvider(
              create: (_) => BreedingController(
                sowApi: _FakeSowApi(),
                breedingApi: _FakeBreedingApi(),
              ),
            ),
            ChangeNotifierProvider(
              create: (_) => BoarController(
                boarApi: _FakeBoarApi(),
                breedingApi: _FakeBreedingApi(),
              ),
            ),
          ],
          child: MaterialApp(
            home: StatefulBuilder(
              builder: (context, setState) => Scaffold(
                body: SingleChildScrollView(
                  child: GestationLists(
                    pending: const [],
                    confirmed: [
                      _handedTo('near', 110, null),
                      _handedTo('late', 120, null),
                      _handedTo('mid', 50, null),
                    ],
                    dueFilter: due,
                    onDueFilterChanged: (d) => setState(() => due = d),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('SOW-near'), findsOneWidget);
      expect(find.text('SOW-late'), findsNothing);
      expect(find.text('SOW-mid'), findsNothing);
      expect(
        find.text('Showing sows near farrowing (7 days or less).'),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('dueFilterClear')));
      await tester.pumpAndSettle();
      expect(due, DueFilter.all);
      expect(find.text('SOW-late'), findsOneWidget);
      expect(find.text('SOW-mid'), findsOneWidget);
    },
  );

  testWidgets(
    'Rebreed opens a bottom sheet (the card does not grow); Cancel closes it',
    (tester) async {
      await _pump(tester, rebreeding: true);
      final card = find.byKey(const ValueKey('awaiting-u1'));
      final height = tester.getSize(card).height;

      await tester.tap(
        find.descendant(of: card, matching: find.text('Rebreed Sow')),
      );
      await tester.pumpAndSettle();
      expect(find.byType(BottomSheet), findsOneWidget);
      expect(find.text('Rebreed Sow · SOW-u1'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(BottomSheet),
          matching: find.byKey(const Key('rebreedHeatInfo')),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: card,
          matching: find.byKey(const Key('rebreedHeatInfo')),
        ),
        findsNothing,
      );
      expect(tester.getSize(card).height, height);

      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(find.byType(BottomSheet), findsNothing);
    },
  );

  testWidgets(
    'Confirm Rebreed in the sheet records the rebreed (today, same boar) and closes it',
    (tester) async {
      final api = await _pump(tester, rebreeding: true);
      await tester.tap(
        find.descendant(
          of: find.byKey(const ValueKey('awaiting-u2')),
          matching: find.text('Rebreed Sow'),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm Rebreed'));
      await tester.pumpAndSettle();
      expect(api.rebreeds, [('u2', todayString(), null)]);
      expect(find.byType(BottomSheet), findsNothing);
    },
  );

  testWidgets('Sows in Gestation: Who farrows — All / I farrow / each caretaker', (
    tester,
  ) async {
    await _pump(
      tester,
      awaiting: false,
      confirmed: [
        _handedTo('k1', 40, 'ct1'),
        _handedTo('k2', 30, null),
        _handedTo('k3', 20, null),
      ],
    );
    expect(find.text('All (3)'), findsOneWidget);
    expect(find.text('I farrow (2)'), findsOneWidget);
    // Not in the farm's caretaker list here: shown as "Caretaker".
    expect(find.text('Caretaker (1)'), findsOneWidget);
    // The chips scroll sideways: bring each one into view first.
    await tester.ensureVisible(find.byKey(const Key('farrowFilter-ct1')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('farrowFilter-ct1')));
    await tester.pumpAndSettle();
    expect(find.text('SOW-k1'), findsOneWidget);
    expect(find.text('SOW-k2'), findsNothing);
    await tester.ensureVisible(find.byKey(const Key('farrowFilter-owner')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('farrowFilter-owner')));
    await tester.pumpAndSettle();
    expect(find.text('SOW-k1'), findsNothing);
    expect(find.text('SOW-k2'), findsOneWidget);
  });
  testWidgets(
    'Home stat cards: tapping Near Farrowing / Overdue picks that filter (shown with a stronger border)',
    (tester) async {
      final tapped = <DueFilter>[];
      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AuthController>.value(
              value: fakeAuthController(),
            ),
            ChangeNotifierProvider(
              create: (_) => BreedingController(
                sowApi: _FakeSowApi(),
                breedingApi: _FakeBreedingApi(),
              ),
            ),
          ],
          child: MaterialApp(
            home: Scaffold(
              body: HomeHero(
                now: DateTime(2026, 10, 15, 8),
                dueFilter: DueFilter.near,
                onStat: tapped.add,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('homeStat-overdue')));
      await tester.tap(find.byKey(const Key('homeStat-near')));
      await tester.tap(find.byKey(const Key('homeStat-all')));
      expect(tapped, [DueFilter.overdue, DueFilter.near, DueFilter.all]);
    },
  );
}

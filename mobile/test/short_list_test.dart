// Short list (same as Web): the rows wear their cards' own colours (never
// new ones), the switch is remembered on this device, one card opens at a
// time, and the tip shows once.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/home/widgets/breeding_short_rows.dart';
import 'package:mobile/home/widgets/gestation_card.dart' show gestationTone;
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/shared/widgets/pig_icons.dart';
import 'package:mobile/shared/widgets/short_list.dart';
import 'package:mobile/sow/widgets/sow_list_card.dart';
import 'package:mobile/sow/widgets/sow_short_row.dart';
import 'package:mobile/sow_condition/widgets/health_card_parts.dart';
import 'package:mobile/sow_condition/widgets/health_short_row.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Breeding>> list() async => const [];
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => const [];
}

final _today = todayString();
String _d(int days) => vaxAddDays(_today, days);

final _sow = Sow.fromJson({
  'id': 's1',
  'tagId': 'LUNA',
  'breed': 'Duroc',
  'weight': '',
  'status': 'Open',
  'notes': '',
  'archived': false,
  'ownerId': 'owner-1',
});

Breeding _b({
  String status = 'pending',
  int bredAgo = 10,
  int dueIn = 104,
  bool completed = false,
  int? farrowedAgo,
}) => Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'LUNA',
  'breed': 'Duroc',
  'breedingDate': _d(-bredAgo),
  'gestationDays': 114,
  'expectedFarrowingDate': _d(dueIn),
  if (farrowedAgo != null) 'farrowingDate': _d(-farrowedAgo),
  if (farrowedAgo != null) 'bornAlive': 9,
  'boarId': '',
  'notes': '',
  'pregnancyStatus': status,
  'breedingAttempts': const [],
  'completed': completed,
  'ownerId': 'owner-1',
  'createdAt': '2026-01-01T00:00:00.000Z',
});

Future<void> _pump(WidgetTester tester, Widget child) async {
  tester.view.physicalSize = const Size(900, 2600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        ChangeNotifierProvider<BreedingController>(
          create: (_) => BreedingController(
            sowApi: _FakeSowApi(),
            breedingApi: _FakeBreedingApi(),
          ),
        ),
      ],
      child: MaterialApp(
        home: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    ),
  );
}

/// The colour of the box right around the pig.
Color? _badgeOf(WidgetTester tester) {
  final box = tester.widget<Container>(
    find
        .ancestor(of: find.byType(PigIcon), matching: find.byType(Container))
        .first,
  );
  return (box.decoration as BoxDecoration?)?.color;
}

String _plain(WidgetTester tester, Key key) =>
    tester.widget<Text>(find.byKey(key)).textSpan!.toPlainText();

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('Sow & Boar row = her SowListCard', () {
    final cases = <String, List<Breeding>>{
      'in gestation': [_b(status: 'confirmed')],
      'awaiting check': [_b()],
      'after farrowing': [
        _b(
          status: 'confirmed',
          completed: true,
          farrowedAgo: 5,
          bredAgo: 119,
          dueIn: -5,
        ),
      ],
      'open': [],
    };
    for (final e in cases.entries) {
      testWidgets('${e.key}: same badge colour and status line as the card', (
        tester,
      ) async {
        await _pump(
          tester,
          SowListCard(sow: _sow, breedings: e.value, onTap: () {}),
        );
        final cardBadge = _badgeOf(tester);
        final cardStatus = tester
            .widgetList<Text>(
              find.descendant(
                of: find.byKey(const Key('sowCardStatus')),
                matching: find.byType(Text),
              ),
            )
            .map((t) => t.textSpan?.toPlainText() ?? t.data ?? '')
            .join(' ');
        await _pump(
          tester,
          SowShortRow(sow: _sow, breedings: e.value, onOpen: () {}),
        );
        expect(_badgeOf(tester), cardBadge);
        expect(cardStatus, contains(_plain(tester, const Key('sowRowStatus'))));
      });
    }
  });

  group('Breeding & Farrowing rows = their cards', () {
    Color strip(WidgetTester tester) => tester
        .widget<Container>(find.byKey(const Key('breedingRowStrip')))
        .color!;

    for (final (left, name) in [
      (104, 'on track'),
      (5, 'near'),
      (-2, 'overdue'),
    ]) {
      testWidgets('gestation, $name: the card\'s own strip', (tester) async {
        await _pump(
          tester,
          GestationShortRow(
            breeding: _b(status: 'confirmed', dueIn: left),
            onOpen: () {},
          ),
        );
        expect(strip(tester), gestationTone(left).strip);
      });
    }

    for (final (ago, colour, name) in [
      (5, AppColors.pink500, 'on track: pink'),
      (30, AppColors.amber500, 'weaning day: amber'),
      (33, AppColors.red600, 'late: red'),
    ]) {
      testWidgets('after farrowing, $name (as the card)', (tester) async {
        await _pump(
          tester,
          AfterFarrowingShortRow(
            breeding: _b(
              status: 'confirmed',
              completed: true,
              farrowedAgo: ago,
              bredAgo: 114 + ago,
              dueIn: -ago,
            ),
            name: 'LUNA',
            onOpen: () {},
          ),
        );
        expect(strip(tester), colour);
      });
    }

    testWidgets('awaiting check amber, not pregnant red (as the card)', (
      tester,
    ) async {
      await _pump(tester, AwaitingShortRow(breeding: _b(), onOpen: () {}));
      expect(strip(tester), AppColors.amber500);
      await _pump(
        tester,
        AwaitingShortRow(
          breeding: _b(status: 'unsuccessful'),
          onOpen: () {},
        ),
      );
      expect(strip(tester), AppColors.red500);
    });

    testWidgets('tapping the row opens her card', (tester) async {
      var opened = 0;
      await _pump(
        tester,
        GestationShortRow(
          breeding: _b(status: 'confirmed'),
          onOpen: () => opened++,
        ),
      );
      await tester.tap(find.byKey(const Key('breedingRowOpen-b1')));
      expect(opened, 1);
      expect(find.byKey(const Key('breedingRowFarrowed-b1')), findsOneWidget);
    });
  });

  group('Health row = her Health card', () {
    HealthAssessment a(String risk) => HealthAssessment.fromJson({
      'id': 'a1',
      'sowId': 's1',
      'riskLevel': risk,
      'assessmentDate': _d(-3),
      'riskIndicators': const [],
    });

    testWidgets('the card\'s own frame (red / amber edge) and badge', (
      tester,
    ) async {
      await _pump(
        tester,
        HealthShortRow(
          sowId: 's1',
          sowNumber: 'LUNA',
          stage: 'gestation',
          needsRebreeding: false,
          latest: a('high'),
          assessedToday: false,
          onOpen: () {},
        ),
      );
      expect(find.byType(HealthCardFrame), findsOneWidget);
      expect(find.byKey(const Key('healthRowBadge')), findsOneWidget);
    });

    testWidgets('stage dot is the card\'s own', (tester) async {
      for (final stage in ['gestation', 'lactating', 'bred', 'open']) {
        await _pump(
          tester,
          Column(
            children: [
              HealthCardHeader(
                sowId: 's1',
                sowNumber: 'LUNA',
                breed: 'Duroc',
                stage: stage,
                day: 10,
                needsRebreeding: false,
                latest: null,
              ),
              HealthShortRow(
                sowId: 's1',
                sowNumber: 'LUNA',
                stage: stage,
                needsRebreeding: false,
                latest: null,
                assessedToday: false,
                onOpen: () {},
              ),
            ],
          ),
        );
        final rowDot =
            (tester
                        .widget<Container>(
                          find.byKey(const Key('healthRowDot')),
                        )
                        .decoration
                    as BoxDecoration)
                .color;
        final cardDots = tester
            .widgetList<Container>(
              find.descendant(
                of: find.byKey(const Key('healthStageLine-s1')),
                matching: find.byType(Container),
              ),
            )
            .map((c) => (c.decoration as BoxDecoration?)?.color);
        expect(cardDots, contains(rowDot), reason: stage);
      }
    });
  });

  group('Short list switch', () {
    testWidgets(
      'off by default; on is remembered; one card open at a time; Hide closes it',
      (tester) async {
        final m = ShortListModel('sows');
        await m.load();
        expect(m.on, isFalse);
        m.setOn(true);
        await tester.pump();
        final again = ShortListModel('sows');
        await again.load();
        expect(again.on, isTrue);
        m.toggle('a');
        expect(m.openId, 'a');
        m.toggle('b');
        expect(m.openId, 'b');
        m.close();
        expect(m.openId, isNull);
      },
    );

    testWidgets('the tip shows once', (tester) async {
      final m = ShortListModel('health');
      await m.load();
      m.setOn(true);
      expect(m.showTip, isTrue);
      m.dismissTip();
      await tester.pump();
      final again = ShortListModel('gestation');
      await again.load();
      again.setOn(true);
      expect(again.showTip, isFalse);
    });

    testWidgets('her open card has "Hide" above it', (tester) async {
      var hidden = 0;
      await _pump(
        tester,
        OpenCard(
          id: 's1',
          onHide: () => hidden++,
          child: const Text('her card'),
        ),
      );
      expect(find.text('her card'), findsOneWidget);
      await tester.tap(find.byKey(const Key('shortHide-s1')));
      expect(hidden, 1);
    });
  });
}

// Owner Home, same as Web's Sows in Gestation page:
// - a heat check / decide-her-pregnancy reminder opens Awaiting Check (or
//   Needs Rebreeding when only a breeding to redo waits);
// - tapping a stat card filters In Gestation and scrolls the list into view,
//   so the change is seen on a phone.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/home/home_screen.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/farm_api.dart';
import 'package:mobile/services/notification_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/farm_controller.dart';
import 'package:mobile/state/notification_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;
ApiClient _client() => ApiClient(tokenProvider: _noToken);

class _BreedingApi extends BreedingApi {
  _BreedingApi(this.items) : super(_client());
  final List<Breeding> items;
  @override
  Future<List<Breeding>> list() async => items;
}

class _SowApi extends SowApi {
  _SowApi() : super(_client());
  @override
  Future<List<Sow>> list() async => const [];
}

class _BoarApi extends BoarApi {
  _BoarApi() : super(_client());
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
      'boarId': '',
      'notes': '',
      'pregnancyStatus': status,
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
    });

Future<void> _pump(WidgetTester tester, List<Breeding> breedings, {AwaitingNotificationLaunch? launch}) async {
  tester.view.physicalSize = const Size(360 * 3, 640 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final api = _BreedingApi(breedings);
  await tester.pumpWidget(MultiProvider(
    providers: [
      ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
      ChangeNotifierProvider.value(value: FarmController(farmApi: FarmApi(_client()))),
      ChangeNotifierProvider.value(value: NotificationController(notificationApi: NotificationApi(_client()))),
      ChangeNotifierProvider(create: (_) => BreedingController(sowApi: _SowApi(), breedingApi: api)),
      ChangeNotifierProvider(create: (_) => BoarController(boarApi: _BoarApi(), breedingApi: api)),
    ],
    child: MaterialApp(home: HomeScreen(awaitingLaunch: launch)),
  ));
  // The Home clock ticks every second, so pumpAndSettle would never settle.
  for (var i = 0; i < 10; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Color? _tabColor(WidgetTester tester, String key) => (tester
        .widget<Container>(find.descendant(of: find.byKey(Key(key)), matching: find.byType(Container)).first)
        .decoration as BoxDecoration?)
    ?.color;

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('a heat check reminder opens Awaiting Check', (tester) async {
    await _pump(
      tester,
      [_breeding('p1', Breeding.statusPending, 5), _breeding('c1', Breeding.statusConfirmed, 30)],
      launch: AwaitingNotificationLaunch(),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('SOW-p1'), findsOneWidget);
    expect(find.text('SOW-c1'), findsNothing);
    expect(_tabColor(tester, 'gestationTab-awaiting'), Colors.white);
  });

  testWidgets('…or Needs Rebreeding when only a breeding to redo waits', (tester) async {
    await _pump(
      tester,
      [_breeding('u1', Breeding.statusUnsuccessful, 20), _breeding('c1', Breeding.statusConfirmed, 30)],
      launch: AwaitingNotificationLaunch(),
    );
    expect(find.text('SOW-u1'), findsOneWidget);
    expect(_tabColor(tester, 'gestationTab-rebreed'), Colors.white);
  });

  testWidgets('tapping Overdue shows just those sows and scrolls the list into view', (tester) async {
    await _pump(tester, [
      _breeding('late', Breeding.statusConfirmed, 120),
      for (var i = 0; i < 4; i++) _breeding('ok$i', Breeding.statusConfirmed, 20 + i),
    ]);
    final scrollable = tester.state<ScrollableState>(find.byType(Scrollable).first);
    expect(scrollable.position.pixels, 0);

    await tester.tap(find.byKey(const Key('homeStat-overdue')));
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(find.text('SOW-late'), findsOneWidget);
    expect(find.text('SOW-ok0'), findsNothing);
    // Scrolled down so the list (with "Show all") is on screen.
    expect(scrollable.position.pixels, greaterThan(0));
    final note = tester.getRect(find.byKey(const Key('dueFilterNote')));
    expect(note.top >= 0 && note.bottom <= 640, isTrue);
  });
}

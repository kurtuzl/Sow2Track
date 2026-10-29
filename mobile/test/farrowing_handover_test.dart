// Who records a farrowing — same rule as Web and the server:
// - Caretaker: Farrowed works only when the Owner switched it on for them;
//   otherwise it's shown locked ("Only the Owner can farrow this sow.").
// - Owner card: "Assigned: …" + "Kurtaker can farrow this sow [switch]".
// - Caretaker Farrowing page: "You record these" / "The Owner records these".

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/home/widgets/caretaker_farrowing_action.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/home/widgets/farrowing_handler_line.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker(String id, String name) => Caretaker.fromJson({
      'id': id,
      'ownerId': 'owner-1',
      'email': '$name@farm.com',
      'name': name,
      'status': 'active',
      'farmId': 'farm-1',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

/// [dueIn]: days from today to her expected farrowing (30 = not close yet).
Breeding _breeding({String? handler, String? handlerName, int dueIn = 30}) => Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'AUG 31',
      'breed': 'Landrace',
      'breedingDate': '2026-08-31',
      'gestationDays': 114,
      'expectedFarrowingDate': DateTime.now().add(Duration(days: dueIn)).toIso8601String().substring(0, 10),
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
      'farrowingCaretakerId': handler,
      'farrowingCaretakerName': handlerName,
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<Caretaker> fetchMine() async => _caretaker('c1', 'Kurtaker');
}

class _FakeSowApi extends SowApi {
  _FakeSowApi(this.sows) : super(ApiClient(tokenProvider: _noToken));
  final List<Sow> sows;
  @override
  Future<List<Sow>> list() async => sows;
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Breeding>> list() async => const [];
}

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi([List<Caretaker>? list]) : _list = list, super(ApiClient(tokenProvider: _noToken));
  final List<Caretaker>? _list;
  @override
  Future<List<Caretaker>> list() async => _list ?? [_caretaker('c1', 'Kurtaker'), _caretaker('c2', 'Juan')];
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  Future<void> pumpCaretaker(WidgetTester tester, Breeding b) async {
    final me = MyCaretakerController(api: _FakeMyCaretakerApi());
    await me.load();
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: me),
      ],
      child: MaterialApp(home: Scaffold(body: CaretakerFarrowingAction(breeding: b, onFarrowed: () {}))),
    ));
    await tester.pumpAndSettle();
  }

  testWidgets('caretaker: not given to them → Farrowed locked: "The Owner farrows her."', (tester) async {
    await pumpCaretaker(tester, _breeding());
    expect(find.byKey(const Key('caretakerFarrowed')), findsNothing);
    final locked = tester.widget<TextButton>(find.byKey(const Key('caretakerFarrowedLocked')));
    expect(locked.onPressed, isNull);
    expect(find.text('The Owner farrows her.'), findsOneWidget);
  });

  testWidgets('caretaker: given to someone else — even close to her date — stays locked, with their name', (tester) async {
    await pumpCaretaker(tester, _breeding(handler: 'c2', handlerName: 'Juan', dueIn: 3));
    expect(find.byKey(const Key('caretakerFarrowed')), findsNothing);
    expect(find.byKey(const Key('caretakerFarrowedLocked')), findsOneWidget);
    expect(find.text('Juan farrows her.'), findsOneWidget);
  });

  testWidgets('caretaker: handed to them → Farrowed (the card row "Farrows her" says You)', (tester) async {
    await pumpCaretaker(tester, _breeding(handler: 'c1'));
    expect(find.byKey(const Key('caretakerFarrowed')), findsOneWidget);
    expect(find.byKey(const Key('caretakerFarrowedLocked')), findsNothing);
  });

  testWidgets('caretaker: handed to someone else → no Farrowed', (tester) async {
    await pumpCaretaker(tester, _breeding(handler: 'c2'));
    expect(find.byKey(const Key('caretakerFarrowed')), findsNothing);
  });

  testWidgets('owner card: You by default; "Give to caretaker" opens the Who list', (tester) async {
    final sow = Sow.fromJson({'id': 's1', 'tagId': 'AUG 31', 'breed': 'L', 'status': 'In Gestation'});
    final breedings = BreedingController(sowApi: _FakeSowApi([sow]), breedingApi: _FakeBreedingApi());
    await breedings.load();
    final caretakers = CaretakerController(caretakerApi: _FakeCaretakerApi());
    await caretakers.load();
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<BreedingController>.value(value: breedings),
        ChangeNotifierProvider<CaretakerController>.value(value: caretakers),
      ],
      child: MaterialApp(home: Scaffold(body: FarrowingHandlerLine(breeding: _breeding()))),
    ));
    await tester.pumpAndSettle();
    // No separate caretaker badge — the box names her.
    expect(find.text('Caretaker: Kurtaker'), findsNothing);
    // "Farrows her" row — You by default, with "Give to…" (two caretakers).
    expect(find.text('Farrows her'), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const Key('farrowingWhoValue-b1'))).data, 'You');
    expect(find.text('Give to caretaker'), findsOneWidget);
    expect(find.text('You get the farrowing reminders'), findsOneWidget);
    await tester.tap(find.byKey(const Key('farrowingSwitch-b1')));
    await tester.pumpAndSettle();
    // The shared "Who will do it?" list — names only.
    expect(find.byKey(const Key('who-me')), findsOneWidget);
    expect(find.byKey(const Key('who-c1')), findsOneWidget);
    expect(find.byKey(const Key('who-c2')), findsOneWidget);
    expect(find.text('None yet'), findsNothing);
  });

  testWidgets('owner card: no caretakers on the farm → no line, it is yours', (tester) async {
    final sow = Sow.fromJson({'id': 's1', 'tagId': 'AUG 31', 'breed': 'L', 'status': 'In Gestation'});
    final breedings = BreedingController(sowApi: _FakeSowApi([sow]), breedingApi: _FakeBreedingApi());
    await breedings.load();
    final caretakers = CaretakerController(caretakerApi: _FakeCaretakerApi(const []));
    await caretakers.load();
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<BreedingController>.value(value: breedings),
        ChangeNotifierProvider<CaretakerController>.value(value: caretakers),
      ],
      child: MaterialApp(home: Scaffold(body: FarrowingHandlerLine(breeding: _breeding()))),
    ));
    await tester.pumpAndSettle();
    // Nothing to give: the line isn't shown (it's yours).
    expect(find.byKey(const Key('farrowingHandler-b1')), findsNothing);
    expect(find.byKey(const Key('farrowingSwitch-b1')), findsNothing);
  });
}
